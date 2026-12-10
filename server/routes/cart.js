
const express = require('express');

const router = express.Router();

const { protect } = require('../middleware/auth');

const {
    addToCart,
    getCart,
    updateCartItem,
    removeFromCart
} = require('../controllers/cartController');

// All cart routes require login
router.use(protect);

// GET /api/cart
router.get('/', getCart);

// POST /api/cart
router.post('/', addToCart);

// PUT /api/cart/:id
router.put('/:id', updateCartItem);

// DELETE /api/cart/:id
router.delete('/:id', removeFromCart);

module.exports = router;
