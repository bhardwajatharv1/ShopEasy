const express = require('express');
const router = express.Router();

const { protect, superAdminOnly } = require('../middleware/auth');
const {
    getPlatformDashboard,
    listUsers,
    updateSellerStatus,
    updateUserAccountStatus,
    updateUserRole,
    getAllPlatformProducts,
    getAllReviews
} = require('../controllers/superAdminController');
const { getAllOrders, getAdminOrderById, updateOrderStatus } = require('../controllers/orderController');
const { createCategory, updateCategory, deleteCategory } = require('../controllers/categoryController');
const { deleteReview } = require('../controllers/reviewController');

router.use(protect, superAdminOnly);

router.get('/dashboard', getPlatformDashboard);
router.get('/users', listUsers);
router.put('/sellers/:id/status', updateSellerStatus);
router.put('/users/:id/status', updateUserAccountStatus);
router.put('/users/:id/role', updateUserRole);

router.get('/products', getAllPlatformProducts);
router.get('/orders', getAllOrders);
router.get('/orders/:id', getAdminOrderById);
router.put('/orders/:id/status', updateOrderStatus);

router.post('/categories', createCategory);
router.put('/categories/:id', updateCategory);
router.delete('/categories/:id', deleteCategory);

router.get('/reviews', getAllReviews);
router.delete('/reviews/:id', deleteReview);

module.exports = router;
