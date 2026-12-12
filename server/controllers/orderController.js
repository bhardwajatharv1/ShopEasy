
const db = require('../db');
const { validateShippingFields } = require('../utils/shippingValidation');

// Place a new COD order
const placeOrder = (req, res) => {
    try {
        const userId = req.user.id;
        const shippingValidation = validateShippingFields(req.body);

        if (!shippingValidation.valid) {
            return res.status(400).json({
                success: false,
                message: shippingValidation.message
            });
        }

        const shipping = shippingValidation.data;

        const checkout = db.transaction(() => {
            const cart = db.prepare(`
                SELECT id FROM carts WHERE user_id = ?
            `).get(userId);

            if (!cart) {
                throw new Error('Your cart is empty.');
            }

            const items = db.prepare(`
                SELECT
                    cart_items.product_id,
                    cart_items.quantity,
                    products.name,
                    products.price,
                    products.stock
                FROM cart_items
                JOIN products
                    ON cart_items.product_id = products.id
                WHERE cart_items.cart_id = ?
            `).all(cart.id);

            if (items.length === 0) {
                throw new Error('Your cart is empty.');
            }

            let totalAmount = 0;

            for (const item of items) {
                if (item.quantity > item.stock) {
                    throw new Error(
                        `Insufficient stock for ${item.name}. Available: ${item.stock}.`
                    );
                }

                totalAmount += item.price * item.quantity;
            }

            totalAmount = Number(totalAmount.toFixed(2));

            const orderResult = db.prepare(`
                INSERT INTO orders (
                    user_id,
                    total_amount,
                    status,
                    payment_method,
                    payment_status,
                    payment_provider,
                    shipping_name,
                    shipping_phone,
                    shipping_street,
                    shipping_city,
                    shipping_state,
                    shipping_pincode,
                    shipping_address
                )
                VALUES (?, ?, 'Pending', 'Cash on Delivery', 'Pending', 'cod', ?, ?, ?, ?, ?, ?, ?)
            `).run(
                userId,
                totalAmount,
                shipping.shipping_name,
                shipping.shipping_phone,
                shipping.shipping_street,
                shipping.shipping_city,
                shipping.shipping_state,
                shipping.shipping_pincode,
                shipping.shipping_address
            );

            const orderId = Number(orderResult.lastInsertRowid);

            const insertOrderItem = db.prepare(`
                INSERT INTO order_items (
                    order_id,
                    product_id,
                    product_name,
                    price,
                    quantity
                )
                VALUES (?, ?, ?, ?, ?)
            `);

            const updateStock = db.prepare(`
                UPDATE products
                SET stock = stock - ?
                WHERE id = ? AND stock >= ?
            `);

            for (const item of items) {
                insertOrderItem.run(
                    orderId,
                    item.product_id,
                    item.name,
                    item.price,
                    item.quantity
                );

                const stockResult = updateStock.run(
                    item.quantity,
                    item.product_id,
                    item.quantity
                );

                if (stockResult.changes !== 1) {
                    throw new Error(
                        `Unable to reserve stock for ${item.name}.`
                    );
                }
            }

            db.prepare(`
                DELETE FROM cart_items WHERE cart_id = ?
            `).run(cart.id);

            return {
                orderId,
                totalAmount,
                items
            };
        });

        const result = checkout();

        res.status(201).json({
            success: true,
            message: 'Order placed successfully!',
            order: {
                id: result.orderId,
                totalAmount: result.totalAmount,
                payment_method: 'Cash on Delivery',
                status: 'Pending',
                items: result.items.map(item => ({
                    product_id: item.product_id,
                    product_name: item.name,
                    price: item.price,
                    quantity: item.quantity
                }))
            }
        });

    } catch (error) {
        console.error('Place order error:', error);

        const isClientError = [
            'Your cart is empty.'
        ].includes(error.message) ||
        error.message.startsWith('Insufficient stock') ||
        error.message.startsWith('Unable to reserve stock');

        res.status(isClientError ? 400 : 500).json({
            success: false,
            message: isClientError
                ? error.message
                : 'Unable to place your order.'
        });
    }
};


// Get logged-in customer's order history
const getMyOrders = (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT
                id,
                total_amount,
                status,
                payment_method,
                shipping_address,
                created_at
            FROM orders
            WHERE user_id = ?
            ORDER BY created_at DESC, id DESC
        `).all(req.user.id);

        res.status(200).json({
            success: true,
            count: orders.length,
            orders
        });

    } catch (error) {
        console.error('Get orders error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to fetch orders.'
        });
    }
};


// Get details of one order (customer ownership check)
const getOrderById = (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID.'
            });
        }

        const order = db.prepare(`
            SELECT *
            FROM orders
            WHERE id = ? AND user_id = ?
        `).get(orderId, req.user.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found.'
            });
        }

        const items = db.prepare(`
            SELECT
                id,
                product_id,
                product_name,
                price,
                quantity,
                (price * quantity) AS subtotal
            FROM order_items
            WHERE order_id = ?
        `).all(orderId);

        res.status(200).json({
            success: true,
            order: {
                ...order,
                items
            }
        });

    } catch (error) {
        console.error('Get order details error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to fetch order details.'
        });
    }
};


// Cancel a pending customer order
const cancelOrder = (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID.'
            });
        }

        const cancelTransaction = db.transaction(() => {
            const order = db.prepare(`
                SELECT id, status, payment_status
                FROM orders
                WHERE id = ? AND user_id = ?
            `).get(orderId, req.user.id);

            if (!order) {
                throw new Error('Order not found.');
            }

            if (order.status !== 'Pending' && order.status !== 'Placed') {
                throw new Error(
                    'Only pending or placed orders can be cancelled.'
                );
            }

            const items = db.prepare(`
                SELECT product_id, quantity
                FROM order_items
                WHERE order_id = ?
            `).all(orderId);

            const restoreStock = db.prepare(`
                UPDATE products
                SET stock = stock + ?
                WHERE id = ?
            `);

            for (const item of items) {
                if (item.product_id !== null) {
                    restoreStock.run(
                        item.quantity,
                        item.product_id
                    );
                }
            }

            const nextPaymentStatus = order.payment_status === 'Paid' ? 'Refunded' : 'Cancelled';

            db.prepare(`
                UPDATE orders
                SET status = 'Cancelled',
                    payment_status = ?
                WHERE id = ? AND user_id = ? AND status IN ('Pending', 'Placed')
            `).run(nextPaymentStatus, orderId, req.user.id);
        });

        cancelTransaction();

        res.status(200).json({
            success: true,
            message: 'Order cancelled successfully.'
        });

    } catch (error) {
        console.error('Cancel order error:', error);

        const statusCode = error.message === 'Order not found.'
            ? 404
            : error.message === 'Only pending or placed orders can be cancelled.'
                ? 400
                : 500;

        res.status(statusCode).json({
            success: false,
            message: statusCode < 500
                ? error.message
                : 'Unable to cancel order.'
        });
    }
};


// ADMIN: Get complete details of any customer order
const getAdminOrderById = (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID.'
            });
        }

        const order = db.prepare(`
            SELECT
                orders.*,
                users.name AS customer_name,
                users.email AS customer_email
            FROM orders
            JOIN users
                ON orders.user_id = users.id
            WHERE orders.id = ?
        `).get(orderId);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found.'
            });
        }

        const items = db.prepare(`
            SELECT
                id,
                product_id,
                product_name,
                price,
                quantity,
                (price * quantity) AS subtotal
            FROM order_items
            WHERE order_id = ?
        `).all(orderId);

        res.status(200).json({
            success: true,
            order: {
                ...order,
                items
            }
        });

    } catch (error) {
        console.error('Admin get order details error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to fetch order details.'
        });
    }
};

// ADMIN: Get all customer orders
const getAllOrders = (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT
                orders.id,
                orders.user_id,
                users.name AS customer_name,
                users.email AS customer_email,
                orders.total_amount,
                orders.status,
                orders.payment_method,
                orders.shipping_address,
                orders.created_at
            FROM orders
            JOIN users
                ON orders.user_id = users.id
            ORDER BY orders.created_at DESC, orders.id DESC
        `).all();

        res.status(200).json({
            success: true,
            count: orders.length,
            orders
        });

    } catch (error) {
        console.error('Get all orders error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to fetch all orders.'
        });
    }
};


// ADMIN: Update order status
const updateOrderStatus = (req, res) => {
    try {
        const orderId = Number(req.params.id);
        const { status } = req.body;

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID.'
            });
        }

        const allowedStatuses = [
            'Processing',
            'Shipped',
            'Delivered',
            'Cancelled'
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order status.'
            });
        }

        const updateTransaction = db.transaction(() => {
            const order = db.prepare(`
                SELECT id, status, payment_status
                FROM orders
                WHERE id = ?
            `).get(orderId);

            if (!order) {
                throw new Error('Order not found.');
            }

            const validTransitions = {
                Placed: ['Processing', 'Shipped', 'Cancelled'],
                Pending: ['Processing', 'Shipped', 'Cancelled'],
                Processing: ['Shipped', 'Cancelled'],
                Shipped: ['Delivered'],
                Delivered: [],
                Cancelled: []
            };

            if (!validTransitions[order.status]?.includes(status)) {
                throw new Error(
                    `Cannot change order status from ${order.status} to ${status}.`
                );
            }

            // Restore stock if administrator cancels the order
            if (status === 'Cancelled') {
                const items = db.prepare(`
                    SELECT product_id, quantity
                    FROM order_items
                    WHERE order_id = ?
                `).all(orderId);

                const restoreStock = db.prepare(`
                    UPDATE products
                    SET stock = stock + ?
                    WHERE id = ?
                `);

                for (const item of items) {
                    if (item.product_id !== null) {
                        restoreStock.run(
                            item.quantity,
                            item.product_id
                        );
                    }
                }
            }

            const nextPaymentStatus = status === 'Cancelled'
                ? (order.payment_status === 'Paid' ? 'Refunded' : 'Cancelled')
                : status === 'Delivered' && order.payment_method === 'Cash on Delivery'
                    ? 'Paid'
                    : order.payment_status;

            db.prepare(`
                UPDATE orders
                SET status = ?,
                    payment_status = ?
                WHERE id = ?
            `).run(status, nextPaymentStatus, orderId);

            return status;
        });

        const updatedStatus = updateTransaction();

        res.status(200).json({
            success: true,
            message: 'Order status updated successfully.',
            order: {
                id: orderId,
                status: updatedStatus
            }
        });

    } catch (error) {
        console.error('Update order status error:', error);

        const statusCode = error.message === 'Order not found.'
            ? 404
            : error.message.startsWith('Cannot change order status')
                ? 400
                : 500;

        res.status(statusCode).json({
            success: false,
            message: statusCode < 500
                ? error.message
                : 'Unable to update order status.'
        });
    }
};


module.exports = {
    placeOrder,
    getMyOrders,
    getOrderById,
    cancelOrder,
    getAllOrders,
    getAdminOrderById,
    updateOrderStatus
};