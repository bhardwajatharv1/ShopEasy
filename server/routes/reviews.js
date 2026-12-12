const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/auth');
const {
    getProductReviews,
    getReviewEligibility,
    createReview,
    updateReview,
    deleteReview
} = require('../controllers/reviewController');

router.get('/product/:productId', getProductReviews);

router.use(protect);
router.get('/eligibility/:productId', getReviewEligibility);
router.post('/', createReview);
router.put('/:id', updateReview);
router.delete('/:id', deleteReview);

module.exports = router;
