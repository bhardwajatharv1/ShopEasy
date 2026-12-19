
const express = require('express');

const router = express.Router();

const { protect, adminOnly } = require('../middleware/auth');

const {
    getAllProducts,
    getProductById,
    getTopSellingProducts,
    createProduct,
    updateProduct,
    deleteProduct
} = require('../controllers/productController');

// GET /api/products
router.get('/', getAllProducts);

// GET /api/products/top-selling (must be before /:id)
router.get('/top-selling', getTopSellingProducts);

// GET /api/products/:id
router.get('/:id', getProductById);

// Admin product CRUD aliases (also available under /api/admin/products)
router.post('/', protect, adminOnly, createProduct);
router.put('/:id', protect, adminOnly, updateProduct);
router.delete('/:id', protect, adminOnly, deleteProduct);

module.exports = router;
