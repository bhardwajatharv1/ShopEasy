const db = require('../db');

function parsePositiveId(value) {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
        return Number(value.trim());
    }
    return null;
}

// GET /api/wishlist - Get logged-in user's wishlist
const getWishlist = (req, res) => {
    try {
        const items = db.prepare(`
            SELECT
                wishlists.id AS wishlist_id,
                wishlists.product_id,
                wishlists.created_at,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                categories.name AS category_name
            FROM wishlists
            JOIN products ON wishlists.product_id = products.id
            LEFT JOIN categories ON products.category_id = categories.id
            WHERE wishlists.user_id = ?
            ORDER BY wishlists.created_at DESC, wishlists.id DESC
        `).all(req.user.id);

        res.status(200).json({
            success: true,
            count: items.length,
            items
        });
    } catch (error) {
        console.error('Get wishlist error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch wishlist.'
        });
    }
};

// POST /api/wishlist - Add product to wishlist
const addToWishlist = (req, res) => {
    try {
        const productId = parsePositiveId(req.body.productId);

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const product = db.prepare(
            'SELECT id, name FROM products WHERE id = ?'
        ).get(productId);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found or no longer available.'
            });
        }

        const existing = db.prepare(
            'SELECT id FROM wishlists WHERE user_id = ? AND product_id = ?'
        ).get(req.user.id, productId);

        if (existing) {
            return res.status(409).json({
                success: false,
                message: 'Product is already in your wishlist.'
            });
        }

        const result = db.prepare(
            'INSERT INTO wishlists (user_id, product_id) VALUES (?, ?)'
        ).run(req.user.id, productId);

        res.status(201).json({
            success: true,
            message: 'Product added to wishlist.',
            wishlistItem: {
                id: Number(result.lastInsertRowid),
                product_id: productId
            }
        });
    } catch (error) {
        console.error('Add to wishlist error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to add product to wishlist.'
        });
    }
};

// DELETE /api/wishlist/:productId - Remove product from wishlist
const removeFromWishlist = (req, res) => {
    try {
        const productId = parsePositiveId(req.params.productId);

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const result = db.prepare(
            'DELETE FROM wishlists WHERE user_id = ? AND product_id = ?'
        ).run(req.user.id, productId);

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product was not found in your wishlist.'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Product removed from wishlist.'
        });
    } catch (error) {
        console.error('Remove from wishlist error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to remove product from wishlist.'
        });
    }
};

module.exports = {
    getWishlist,
    addToWishlist,
    removeFromWishlist
};
