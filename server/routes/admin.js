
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

const { getAllReviews, deleteReview } = require('../controllers/reviewController');
const {
    uploadProductImagesMiddleware,
    uploadProductVideoMiddleware,
    uploadCategoryImageMiddleware
} = require('../middleware/upload');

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

// Image uploads (JPG, JPEG, PNG, WebP; max 5 MB each)
router.post('/uploads/products', uploadProductImagesMiddleware, (req, res) => {
    const files = Array.isArray(req.files) ? req.files : [];
    if (!files.length) {
        return res.status(400).json({
            success: false,
            message: 'Please select at least one image file to upload.'
        });
    }
    res.status(201).json({
        success: true,
        message: 'Product image(s) uploaded successfully.',
        images: files.map((file) => `/uploads/products/${file.filename}`)
    });
});

// Product demonstration video upload (MP4; configurable max size, default 30 MB)
router.post('/uploads/products/video', uploadProductVideoMiddleware, (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: 'Please select an MP4 video file to upload.'
        });
    }
    res.status(201).json({
        success: true,
        message: 'Product demonstration video uploaded successfully.',
        video: `/uploads/products/videos/${req.file.filename}`
    });
});

router.post('/uploads/categories', uploadCategoryImageMiddleware, (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: 'Please select an image file to upload.'
        });
    }
    res.status(201).json({
        success: true,
        message: 'Category image uploaded successfully.',
        image: `/uploads/categories/${req.file.filename}`
    });
});

module.exports = router;
 