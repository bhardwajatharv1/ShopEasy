const db = require('../db');
const { validateShippingFields } = require('../utils/shippingValidation');
const {
    isRazorpayConfigured,
    getRazorpayCredentials,
    createRazorpayOrder,
    verifyRazorpaySignature
} = require('../services/paymentProvider');

// GET /api/payments/config
const getPaymentConfig = (req, res) => {
    const razorpayEnabled = isRazorpayConfigured();
    const { keyId } = getRazorpayCredentials();

    res.status(200).json({
        success: true,
        codEnabled: true,
        razorpayEnabled,
        razorpayKeyId: razorpayEnabled ? keyId : null
    });
};

// POST /api/payments/razorpay/create-order
const createOnlinePaymentOrder = async (req, res) => {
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

        if (!isRazorpayConfigured()) {
            return res.status(503).json({
                success: false,
                message: 'Online payment (Razorpay test mode) is not configured. Please use Cash on Delivery.'
            });
        }

        const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(userId);
        if (!cart) {
            return res.status(400).json({
                success: false,
                message: 'Your cart is empty.'
            });
        }

        const items = db.prepare(`
            SELECT
                cart_items.product_id,
                cart_items.quantity,
                products.name,
                products.price,
                products.stock
            FROM cart_items
            JOIN products ON cart_items.product_id = products.id
            WHERE cart_items.cart_id = ?
        `).all(cart.id);

        if (items.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Your cart is empty.'
            });
        }

        let totalAmount = 0;
        for (const item of items) {
            if (item.quantity > item.stock) {
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock for ${item.name}. Available: ${item.stock}.`
                });
            }
            totalAmount += item.price * item.quantity;
        }

        totalAmount = Number(totalAmount.toFixed(2));
        const amountInPaise = Math.round(totalAmount * 100);

        const razorpayOrder = await createRazorpayOrder({
            amountInPaise,
            currency: 'INR',
            receipt: `shopeasy_${userId}_${Date.now()}`,
            notes: { userId: String(userId) }
        });

        const insertPayment = db.prepare(`
            INSERT INTO payments (
                user_id,
                provider,
                provider_order_id,
                amount,
                currency,
                status,
                shipping_name,
                shipping_phone,
                shipping_street,
                shipping_city,
                shipping_state,
                shipping_pincode,
                shipping_address
            )
            VALUES (?, 'razorpay', ?, ?, 'INR', 'created', ?, ?, ?, ?, ?, ?, ?)
        `).run(
            userId,
            razorpayOrder.id,
            totalAmount,
            shipping.shipping_name,
            shipping.shipping_phone,
            shipping.shipping_street,
            shipping.shipping_city,
            shipping.shipping_state,
            shipping.shipping_pincode,
            shipping.shipping_address
        );

        const { keyId } = getRazorpayCredentials();

        res.status(201).json({
            success: true,
            keyId,
            providerOrderId: razorpayOrder.id,
            amountInPaise,
            totalAmount,
            currency: 'INR',
            paymentRecordId: Number(insertPayment.lastInsertRowid)
        });
    } catch (error) {
        console.error('Create online payment order error:', error.message);
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : 'Unable to initiate online payment.'
        });
    }
};

// POST /api/payments/razorpay/verify
const verifyOnlinePayment = (req, res) => {
    try {
        const userId = req.user.id;
        const {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        if (
            typeof razorpay_order_id !== 'string' ||
            typeof razorpay_payment_id !== 'string' ||
            typeof razorpay_signature !== 'string' ||
            !razorpay_order_id.trim() ||
            !razorpay_payment_id.trim() ||
            !razorpay_signature.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Missing payment verification details.'
            });
        }

        const paymentRecord = db.prepare(`
            SELECT *
            FROM payments
            WHERE provider_order_id = ? AND user_id = ?
        `).get(razorpay_order_id.trim(), userId);

        if (!paymentRecord) {
            return res.status(404).json({
                success: false,
                message: 'Payment record not found.'
            });
        }

        // Prevent duplicate payment processing and duplicate order creation
        if (paymentRecord.status === 'paid' && paymentRecord.order_id) {
            if (paymentRecord.provider_payment_id === razorpay_payment_id.trim()) {
                return res.status(200).json({
                    success: true,
                    message: 'Payment already verified.',
                    order: {
                        id: paymentRecord.order_id,
                        totalAmount: paymentRecord.amount,
                        payment_method: 'Online (Razorpay)',
                        payment_status: 'Paid',
                        status: 'Pending'
                    }
                });
            }
            return res.status(409).json({
                success: false,
                message: 'This payment order has already been processed.'
            });
        }

        const isValid = verifyRazorpaySignature({
            razorpayOrderId: razorpay_order_id.trim(),
            razorpayPaymentId: razorpay_payment_id.trim(),
            razorpaySignature: razorpay_signature.trim()
        });

        if (!isValid) {
            db.prepare(`
                UPDATE payments
                SET status = 'failed', updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND status = 'created'
            `).run(paymentRecord.id);

            return res.status(400).json({
                success: false,
                message: 'Payment signature verification failed.'
            });
        }

        const finalizeOrder = db.transaction(() => {
            const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(userId);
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
                JOIN products ON cart_items.product_id = products.id
                WHERE cart_items.cart_id = ?
            `).all(cart.id);

            if (items.length === 0) {
                throw new Error('Your cart is empty.');
            }

            let totalAmount = 0;
            for (const item of items) {
                if (item.quantity > item.stock) {
                    throw new Error(`Insufficient stock for ${item.name}. Available: ${item.stock}.`);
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
                    provider_order_id,
                    provider_payment_id,
                    shipping_name,
                    shipping_phone,
                    shipping_street,
                    shipping_city,
                    shipping_state,
                    shipping_pincode,
                    shipping_address
                )
                VALUES (?, ?, 'Pending', 'Online (Razorpay)', 'Paid', 'razorpay', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                userId,
                totalAmount,
                razorpay_order_id.trim(),
                razorpay_payment_id.trim(),
                paymentRecord.shipping_name,
                paymentRecord.shipping_phone,
                paymentRecord.shipping_street,
                paymentRecord.shipping_city,
                paymentRecord.shipping_state,
                paymentRecord.shipping_pincode,
                paymentRecord.shipping_address
            );

            const orderId = Number(orderResult.lastInsertRowid);

            const insertOrderItem = db.prepare(`
                INSERT INTO order_items (order_id, product_id, product_name, price, quantity)
                VALUES (?, ?, ?, ?, ?)
            `);

            const updateStock = db.prepare(`
                UPDATE products
                SET stock = stock - ?
                WHERE id = ? AND stock >= ?
            `);

            for (const item of items) {
                insertOrderItem.run(orderId, item.product_id, item.name, item.price, item.quantity);
                const stockResult = updateStock.run(item.quantity, item.product_id, item.quantity);
                if (stockResult.changes !== 1) {
                    throw new Error(`Unable to reserve stock for ${item.name}.`);
                }
            }

            db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);

            db.prepare(`
                UPDATE payments
                SET status = 'paid',
                    order_id = ?,
                    provider_payment_id = ?,
                    provider_signature = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(orderId, razorpay_payment_id.trim(), razorpay_signature.trim(), paymentRecord.id);

            return { orderId, totalAmount, items };
        });

        const result = finalizeOrder();

        res.status(201).json({
            success: true,
            message: 'Payment verified and order placed successfully!',
            order: {
                id: result.orderId,
                totalAmount: result.totalAmount,
                payment_method: 'Online (Razorpay)',
                payment_status: 'Paid',
                status: 'Pending',
                items: result.items.map((item) => ({
                    product_id: item.product_id,
                    product_name: item.name,
                    price: item.price,
                    quantity: item.quantity
                }))
            }
        });
    } catch (error) {
        console.error('Verify online payment error:', error.message);
        const isClientError =
            error.message === 'Your cart is empty.' ||
            error.message.startsWith('Insufficient stock') ||
            error.message.startsWith('Unable to reserve stock');

        res.status(isClientError ? 400 : 500).json({
            success: false,
            message: isClientError ? error.message : 'Unable to verify payment.'
        });
    }
};

// POST /api/payments/razorpay/status
const markOnlinePaymentStatus = (req, res) => {
    try {
        const { razorpay_order_id, status } = req.body;
        if (typeof razorpay_order_id !== 'string' || !['failed', 'cancelled'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid payment status update.'
            });
        }

        const result = db.prepare(`
            UPDATE payments
            SET status = ?, updated_at = CURRENT_TIMESTAMP
            WHERE provider_order_id = ? AND user_id = ? AND status = 'created'
        `).run(status, razorpay_order_id.trim(), req.user.id);

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Pending payment record not found.'
            });
        }

        res.status(200).json({
            success: true,
            message: `Payment marked as ${status}.`
        });
    } catch (error) {
        console.error('Mark payment status error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update payment status.'
        });
    }
};

module.exports = {
    getPaymentConfig,
    createOnlinePaymentOrder,
    verifyOnlinePayment,
    markOnlinePaymentStatus
};
