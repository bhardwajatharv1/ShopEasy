
const db = require('../db');

// Get or create the logged-in user's cart
const getCartId = (userId) => {
    let cart = db.prepare(`
        SELECT id FROM carts WHERE user_id = ?
    `).get(userId);

    if (!cart) {
        const result = db.prepare(`
            INSERT INTO carts (user_id) VALUES (?)
        `).run(userId);

        cart = { id: Number(result.lastInsertRowid) };
    }

    return cart.id;
};

function parsePositiveInt(value) {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
        return Number(value.trim());
    }
    return null;
}

// Add a product to cart
const addToCart = (req, res) => {
    try {
        const userId = req.user.id;
        const productId = parsePositiveInt(req.body.productId);
        const quantity = req.body.quantity === undefined
            ? 1
            : parsePositiveInt(req.body.quantity);

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        if (!quantity) {
            return res.status(400).json({
                success: false,
                message: 'Quantity must be a positive integer.'
            });
        }

        const product = db.prepare(`
            SELECT id, name, price, stock
            FROM products
            WHERE id = ?
        `).get(productId);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        const cartId = getCartId(userId);

        const existingItem = db.prepare(`
            SELECT id, quantity
            FROM cart_items
            WHERE cart_id = ? AND product_id = ?
        `).get(cartId, productId);

        const newQuantity = existingItem
            ? existingItem.quantity + quantity
            : quantity;

        if (newQuantity > product.stock) {
            return res.status(400).json({
                success: false,
                message: `Only ${product.stock} units are available in stock.`
            });
        }

        if (existingItem) {
            db.prepare(`
                UPDATE cart_items
                SET quantity = ?
                WHERE id = ?
            `).run(newQuantity, existingItem.id);
        } else {
            db.prepare(`
                INSERT INTO cart_items (cart_id, product_id, quantity)
                VALUES (?, ?, ?)
            `).run(cartId, productId, quantity);
        }

        res.status(200).json({
            success: true,
            message: 'Product added to cart successfully.',
            product: {
                id: product.id,
                name: product.name,
                quantity: newQuantity
            }
        });

    } catch (error) {
        console.error('Add to cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to add product to cart.'
        });
    }
};

// Get logged-in user's cart
const getCart = (req, res) => {
    try {
        const cartId = getCartId(req.user.id);

        const items = db.prepare(`
            SELECT
                cart_items.id AS cart_item_id,
                products.id AS product_id,
                products.name,
                products.price,
                products.image,
                products.stock,
                cart_items.quantity,
                (products.price * cart_items.quantity) AS subtotal
            FROM cart_items
            JOIN products
                ON cart_items.product_id = products.id
            WHERE cart_items.cart_id = ?
            ORDER BY cart_items.id DESC
        `).all(cartId);

        const totalAmount = items.reduce(
            (total, item) => total + item.subtotal,
            0
        );

        res.status(200).json({
            success: true,
            count: items.length,
            items,
            totalAmount: Number(totalAmount.toFixed(2))
        });

    } catch (error) {
        console.error('Get cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to fetch cart.'
        });
    }
};

// Update cart item quantity
const updateCartItem = (req, res) => {
    try {
        const userId = req.user.id;
        const cartItemId = parsePositiveInt(req.params.id);
        const quantity = parsePositiveInt(req.body.quantity);

        if (!cartItemId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid cart item ID.'
            });
        }

        if (!quantity) {
            return res.status(400).json({
                success: false,
                message: 'Quantity must be a positive integer.'
            });
        }

        const item = db.prepare(`
            SELECT
                cart_items.id,
                products.stock,
                products.name
            FROM cart_items
            JOIN carts ON cart_items.cart_id = carts.id
            JOIN products ON cart_items.product_id = products.id
            WHERE cart_items.id = ? AND carts.user_id = ?
        `).get(cartItemId, userId);

        if (!item) {
            return res.status(404).json({
                success: false,
                message: 'Cart item not found.'
            });
        }

        if (quantity > item.stock) {
            return res.status(400).json({
                success: false,
                message: `Only ${item.stock} units are available in stock.`
            });
        }

        db.prepare(`
            UPDATE cart_items
            SET quantity = ?
            WHERE id = ?
        `).run(quantity, cartItemId);

        res.status(200).json({
            success: true,
            message: 'Cart quantity updated successfully.'
        });

    } catch (error) {
        console.error('Update cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to update cart.'
        });
    }
};

// Remove a product from cart
const removeFromCart = (req, res) => {
    try {
        const userId = req.user.id;
        const cartItemId = Number(req.params.id);

        if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid cart item ID.'
            });
        }

        const result = db.prepare(`
            DELETE FROM cart_items
            WHERE id = ?
            AND cart_id IN (
                SELECT id FROM carts WHERE user_id = ?
            )
        `).run(cartItemId, userId);

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Cart item not found.'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Product removed from cart successfully.'
        });

    } catch (error) {
        console.error('Remove from cart error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to remove product from cart.'
        });
    }
};

module.exports = {
    addToCart,
    getCart,
    updateCartItem,
    removeFromCart
};


