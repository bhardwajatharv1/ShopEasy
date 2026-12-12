const db = require('../db');
const { parsePositiveId, validateProductImage } = require('./productController');

// GET /api/seller/dashboard
const getSellerDashboard = (req, res) => {
    try {
        const sellerId = req.user.id;

        const productStats = db.prepare(`
            SELECT
                COUNT(*) AS totalProducts,
                COALESCE(SUM(stock), 0) AS totalStock,
                SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS outOfStock,
                SUM(CASE WHEN stock > 0 AND stock < 5 THEN 1 ELSE 0 END) AS lowStock
            FROM products
            WHERE seller_id = ?
        `).get(sellerId);

        const orderStats = db.prepare(`
            SELECT
                COUNT(DISTINCT orders.id) AS totalOrders,
                COALESCE(SUM(
                    CASE WHEN orders.status != 'Cancelled'
                    THEN order_items.price * order_items.quantity
                    ELSE 0 END
                ), 0) AS nonCancelledOrderValue
            FROM order_items
            JOIN products ON order_items.product_id = products.id
            JOIN orders ON order_items.order_id = orders.id
            WHERE products.seller_id = ?
        `).get(sellerId);

        const recentOrders = db.prepare(`
            SELECT
                orders.id,
                orders.status,
                orders.payment_method,
                orders.payment_status,
                orders.created_at,
                users.name AS customer_name,
                SUM(order_items.price * order_items.quantity) AS seller_subtotal,
                SUM(order_items.quantity) AS seller_item_count
            FROM orders
            JOIN order_items ON orders.id = order_items.order_id
            JOIN products ON order_items.product_id = products.id
            JOIN users ON orders.user_id = users.id
            WHERE products.seller_id = ?
            GROUP BY orders.id
            ORDER BY orders.created_at DESC, orders.id DESC
            LIMIT 5
        `).all(sellerId);

        res.status(200).json({
            success: true,
            statistics: {
                totalProducts: productStats.totalProducts || 0,
                totalStock: productStats.totalStock || 0,
                outOfStock: productStats.outOfStock || 0,
                lowStock: productStats.lowStock || 0,
                totalOrders: orderStats.totalOrders || 0,
                nonCancelledOrderValue: Number((orderStats.nonCancelledOrderValue || 0).toFixed(2))
            },
            recentOrders
        });
    } catch (error) {
        console.error('Seller dashboard error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch seller dashboard.'
        });
    }
};

// GET /api/seller/products
const getSellerProducts = (req, res) => {
    try {
        const products = db.prepare(`
            SELECT
                products.id,
                products.category_id,
                products.seller_id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                products.created_at,
                categories.name AS category_name
            FROM products
            LEFT JOIN categories ON products.category_id = categories.id
            WHERE products.seller_id = ?
            ORDER BY products.id DESC
        `).all(req.user.id);

        res.status(200).json({
            success: true,
            count: products.length,
            products
        });
    } catch (error) {
        console.error('Get seller products error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch seller products.'
        });
    }
};

// POST /api/seller/products
const createSellerProduct = (req, res) => {
    try {
        const { category_id, name, description, price, stock, image } = req.body;
        const parsedCategoryId = parsePositiveId(category_id);
        const imageCheck = validateProductImage(image);

        if (
            !parsedCategoryId ||
            typeof name !== 'string' ||
            !name.trim() ||
            name.trim().length > 200 ||
            typeof description !== 'string' ||
            !description.trim() ||
            description.trim().length > 2000 ||
            typeof price !== 'number' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isInteger(stock) ||
            stock < 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid product details.'
            });
        }

        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: imageCheck.message
            });
        }

        const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(parsedCategoryId);
        if (!category) {
            return res.status(400).json({
                success: false,
                message: 'Category does not exist.'
            });
        }

        const result = db.prepare(`
            INSERT INTO products (category_id, seller_id, name, description, price, stock, image)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            parsedCategoryId,
            req.user.id,
            name.trim(),
            description.trim(),
            price,
            stock,
            imageCheck.value
        );

        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);

        res.status(201).json({
            success: true,
            message: 'Product created successfully.',
            product
        });
    } catch (error) {
        console.error('Seller create product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to create product.'
        });
    }
};

// PUT /api/seller/products/:id
const updateSellerProduct = (req, res) => {
    try {
        const productId = parsePositiveId(req.params.id);
        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const existing = db.prepare('SELECT id, seller_id FROM products WHERE id = ?').get(productId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        if (existing.seller_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'You can only manage your own products.'
            });
        }

        const { category_id, name, description, price, stock, image } = req.body;
        const parsedCategoryId = parsePositiveId(category_id);
        const imageCheck = validateProductImage(image);

        if (
            !parsedCategoryId ||
            typeof name !== 'string' ||
            !name.trim() ||
            name.trim().length > 200 ||
            typeof description !== 'string' ||
            !description.trim() ||
            description.trim().length > 2000 ||
            typeof price !== 'number' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isInteger(stock) ||
            stock < 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid product details.'
            });
        }

        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: imageCheck.message
            });
        }

        const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(parsedCategoryId);
        if (!category) {
            return res.status(400).json({
                success: false,
                message: 'Category does not exist.'
            });
        }

        db.prepare(`
            UPDATE products
            SET category_id = ?, name = ?, description = ?, price = ?, stock = ?, image = ?
            WHERE id = ? AND seller_id = ?
        `).run(
            parsedCategoryId,
            name.trim(),
            description.trim(),
            price,
            stock,
            imageCheck.value,
            productId,
            req.user.id
        );

        const updatedProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);

        res.status(200).json({
            success: true,
            message: 'Product updated successfully.',
            product: updatedProduct
        });
    } catch (error) {
        console.error('Seller update product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update product.'
        });
    }
};

// DELETE /api/seller/products/:id
const deleteSellerProduct = (req, res) => {
    try {
        const productId = parsePositiveId(req.params.id);
        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const existing = db.prepare('SELECT id, seller_id FROM products WHERE id = ?').get(productId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        if (existing.seller_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'You can only delete your own products.'
            });
        }

        const usedInOrders = db.prepare(
            'SELECT id FROM order_items WHERE product_id = ? LIMIT 1'
        ).get(productId);
        const usedInCart = db.prepare(
            'SELECT id FROM cart_items WHERE product_id = ? LIMIT 1'
        ).get(productId);

        if (usedInOrders || usedInCart) {
            return res.status(409).json({
                success: false,
                message: 'This product is linked to an existing cart or order and cannot be deleted.'
            });
        }

        db.prepare('DELETE FROM products WHERE id = ? AND seller_id = ?').run(productId, req.user.id);

        res.status(200).json({
            success: true,
            message: 'Product deleted successfully.'
        });
    } catch (error) {
        console.error('Seller delete product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to delete product.'
        });
    }
};

// GET /api/seller/orders
const getSellerOrders = (req, res) => {
    try {
        const sellerId = req.user.id;

        const orders = db.prepare(`
            SELECT
                orders.id,
                orders.status,
                orders.payment_method,
                orders.payment_status,
                orders.shipping_address,
                orders.created_at,
                users.name AS customer_name,
                users.email AS customer_email,
                SUM(order_items.price * order_items.quantity) AS seller_subtotal
            FROM orders
            JOIN order_items ON orders.id = order_items.order_id
            JOIN products ON order_items.product_id = products.id
            JOIN users ON orders.user_id = users.id
            WHERE products.seller_id = ?
            GROUP BY orders.id
            ORDER BY orders.created_at DESC, orders.id DESC
        `).all(sellerId);

        const itemStmt = db.prepare(`
            SELECT
                order_items.product_id,
                order_items.product_name,
                order_items.price,
                order_items.quantity,
                (order_items.price * order_items.quantity) AS subtotal
            FROM order_items
            JOIN products ON order_items.product_id = products.id
            WHERE order_items.order_id = ? AND products.seller_id = ?
        `);

        const enriched = orders.map((order) => ({
            ...order,
            seller_subtotal: Number((order.seller_subtotal || 0).toFixed(2)),
            items: itemStmt.all(order.id, sellerId)
        }));

        res.status(200).json({
            success: true,
            count: enriched.length,
            orders: enriched
        });
    } catch (error) {
        console.error('Get seller orders error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch seller orders.'
        });
    }
};

module.exports = {
    getSellerDashboard,
    getSellerProducts,
    createSellerProduct,
    updateSellerProduct,
    deleteSellerProduct,
    getSellerOrders
};
