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

function validateReviewInput(rating, comment) {
    const parsedRating = typeof rating === 'number'
        ? rating
        : (typeof rating === 'string' && /^[1-5]$/.test(rating.trim()) ? Number(rating.trim()) : NaN);

    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
        return { valid: false, message: 'Rating must be an integer between 1 and 5.' };
    }

    if (typeof comment !== 'string') {
        return { valid: false, message: 'Review comment is required.' };
    }

    const cleanComment = comment.trim();
    if (cleanComment.length < 5 || cleanComment.length > 1000) {
        return { valid: false, message: 'Review comment must be between 5 and 1000 characters.' };
    }

    return { valid: true, rating: parsedRating, comment: cleanComment };
}

// Public: GET /api/reviews/product/:productId
const getProductReviews = (req, res) => {
    try {
        const productId = parsePositiveId(req.params.productId);
        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const reviews = db.prepare(`
            SELECT
                reviews.id,
                reviews.product_id,
                reviews.user_id,
                reviews.rating,
                reviews.comment,
                reviews.created_at,
                reviews.updated_at,
                users.name AS reviewer_name
            FROM reviews
            JOIN users ON reviews.user_id = users.id
            WHERE reviews.product_id = ?
            ORDER BY reviews.created_at DESC, reviews.id DESC
        `).all(productId);

        const summary = db.prepare(`
            SELECT
                COUNT(*) AS reviewCount,
                COALESCE(ROUND(AVG(rating), 2), 0) AS averageRating
            FROM reviews
            WHERE product_id = ?
        `).get(productId);

        res.status(200).json({
            success: true,
            averageRating: summary.averageRating,
            reviewCount: summary.reviewCount,
            reviews
        });
    } catch (error) {
        console.error('Get product reviews error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch product reviews.'
        });
    }
};

// Protected: GET /api/reviews/eligibility/:productId
const getReviewEligibility = (req, res) => {
    try {
        const productId = parsePositiveId(req.params.productId);
        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const deliveredPurchase = db.prepare(`
            SELECT 1
            FROM orders
            JOIN order_items ON orders.id = order_items.order_id
            WHERE orders.user_id = ?
              AND order_items.product_id = ?
              AND orders.status = 'Delivered'
            LIMIT 1
        `).get(req.user.id, productId);

        const existingReview = db.prepare(`
            SELECT id, rating, comment, created_at, updated_at
            FROM reviews
            WHERE product_id = ? AND user_id = ?
        `).get(productId, req.user.id);

        res.status(200).json({
            success: true,
            hasPurchasedDelivered: Boolean(deliveredPurchase),
            canReview: Boolean(deliveredPurchase) && !existingReview,
            existingReview: existingReview || null
        });
    } catch (error) {
        console.error('Review eligibility error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to check review eligibility.'
        });
    }
};

// Protected: POST /api/reviews
const createReview = (req, res) => {
    try {
        const productId = parsePositiveId(req.body.productId);
        if (!productId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const validation = validateReviewInput(req.body.rating, req.body.comment);
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: validation.message
            });
        }

        const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        const deliveredPurchase = db.prepare(`
            SELECT 1
            FROM orders
            JOIN order_items ON orders.id = order_items.order_id
            WHERE orders.user_id = ?
              AND order_items.product_id = ?
              AND orders.status = 'Delivered'
            LIMIT 1
        `).get(req.user.id, productId);

        if (!deliveredPurchase) {
            return res.status(403).json({
                success: false,
                message: 'Only customers with a delivered order for this product can submit a review.'
            });
        }

        const existing = db.prepare(
            'SELECT id FROM reviews WHERE product_id = ? AND user_id = ?'
        ).get(productId, req.user.id);

        if (existing) {
            return res.status(409).json({
                success: false,
                message: 'You have already reviewed this product.'
            });
        }

        const result = db.prepare(`
            INSERT INTO reviews (product_id, user_id, rating, comment)
            VALUES (?, ?, ?, ?)
        `).run(productId, req.user.id, validation.rating, validation.comment);

        const review = db.prepare(`
            SELECT
                reviews.*,
                users.name AS reviewer_name
            FROM reviews
            JOIN users ON reviews.user_id = users.id
            WHERE reviews.id = ?
        `).get(Number(result.lastInsertRowid));

        res.status(201).json({
            success: true,
            message: 'Review submitted successfully!',
            review
        });
    } catch (error) {
        console.error('Create review error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to submit review.'
        });
    }
};

// Protected: PUT /api/reviews/:id (owner only)
const updateReview = (req, res) => {
    try {
        const reviewId = parsePositiveId(req.params.id);
        if (!reviewId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid review ID.'
            });
        }

        const validation = validateReviewInput(req.body.rating, req.body.comment);
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: validation.message
            });
        }

        const existing = db.prepare(
            'SELECT id, user_id FROM reviews WHERE id = ?'
        ).get(reviewId);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: 'Review not found.'
            });
        }

        if (existing.user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'You can only edit your own reviews.'
            });
        }

        db.prepare(`
            UPDATE reviews
            SET rating = ?, comment = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND user_id = ?
        `).run(validation.rating, validation.comment, reviewId, req.user.id);

        const updated = db.prepare(`
            SELECT reviews.*, users.name AS reviewer_name
            FROM reviews
            JOIN users ON reviews.user_id = users.id
            WHERE reviews.id = ?
        `).get(reviewId);

        res.status(200).json({
            success: true,
            message: 'Review updated successfully.',
            review: updated
        });
    } catch (error) {
        console.error('Update review error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update review.'
        });
    }
};

// Protected: DELETE /api/reviews/:id (owner or admin)
const deleteReview = (req, res) => {
    try {
        const reviewId = parsePositiveId(req.params.id);
        if (!reviewId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid review ID.'
            });
        }

        const existing = db.prepare(
            'SELECT id, user_id FROM reviews WHERE id = ?'
        ).get(reviewId);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: 'Review not found.'
            });
        }

        const isModerator = req.user.role === 'admin';
        if (existing.user_id !== req.user.id && !isModerator) {
            return res.status(403).json({
                success: false,
                message: 'You are not allowed to delete this review.'
            });
        }

        db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);

        res.status(200).json({
            success: true,
            message: 'Review deleted successfully.'
        });
    } catch (error) {
        console.error('Delete review error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to delete review.'
        });
    }
};

// GET /api/admin/reviews - all reviews for admin moderation
const getAllReviews = (req, res) => {
    try {
        const reviews = db.prepare(`
            SELECT
                reviews.id,
                reviews.product_id,
                reviews.user_id,
                reviews.rating,
                reviews.comment,
                reviews.created_at,
                products.name AS product_name,
                users.name AS reviewer_name,
                users.email AS reviewer_email
            FROM reviews
            JOIN products ON reviews.product_id = products.id
            JOIN users ON reviews.user_id = users.id
            ORDER BY reviews.created_at DESC, reviews.id DESC
        `).all();

        res.status(200).json({
            success: true,
            count: reviews.length,
            reviews
        });
    } catch (error) {
        console.error('Get all reviews error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch reviews.'
        });
    }
};

module.exports = {
    getProductReviews,
    getReviewEligibility,
    createReview,
    updateReview,
    deleteReview,
    getAllReviews
};
