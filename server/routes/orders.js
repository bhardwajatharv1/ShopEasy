
const express = require('express');

const router = express.Router();

const { protect } = require('../middleware/auth');

const {
    placeOrder,
    getMyOrders,
    getOrderById,
    cancelOrder
} = require('../controllers/orderController');

// All order routes require authentication
router.use(protect);

// POST /api/orders - Place a COD order
router.post('/', placeOrder);

// GET /api/orders - Get customer order history
router.get('/', getMyOrders);

// GET /api/orders/:id - Get individual order details
router.get('/:id', getOrderById);

// PUT /api/orders/:id/cancel - Cancel pending order
router.put('/:id/cancel', cancelOrder);

module.exports = router;
