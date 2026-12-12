
const express = require('express');
const router = express.Router();

const { protect, adminOnly } = require('../middleware/auth');

const { getDashboardStats } = require('../controllers/adminController');

const {
    createProduct,
    updateProduct,
    deleteProduct
} = require('../controllers/productController');

const {
    createCategory,
    updateCategory,
    deleteCategory
} = require('../controllers/categoryController');

const {
    getAllOrders,
    getAdminOrderById,
    updateOrderStatus
} = require('../controllers/orderController');

const { getAllReviews } = require('../controllers/superAdminController');
const { deleteReview } = require('../controllers/reviewController');

// Protect all admin routes
router.use(protect, adminOnly);

// Dashboard
router.get('/dashboard', getDashboardStats);
router.get('/stats', getDashboardStats);

// Product management
router.post('/products', createProduct);
router.put('/products/:id', updateProduct);
router.delete('/products/:id', deleteProduct);

// Category management
router.post('/categories', createCategory);
router.put('/categories/:id', updateCategory);
router.delete('/categories/:id', deleteCategory);

// Order management
router.get('/orders', getAllOrders);
router.get('/orders/:id', getAdminOrderById);
router.put('/orders/:id/status', updateOrderStatus);
router.patch('/orders/:id/status', updateOrderStatus);

// Review moderation
router.get('/reviews', getAllReviews);
router.delete('/reviews/:id', deleteReview);

module.exports = router;
 