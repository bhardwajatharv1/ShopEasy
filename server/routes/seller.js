const express = require('express');
const router = express.Router();

const { protect, sellerOnly } = require('../middleware/auth');
const {
    getSellerDashboard,
    getSellerProducts,
    createSellerProduct,
    updateSellerProduct,
    deleteSellerProduct,
    getSellerOrders
} = require('../controllers/sellerController');

router.use(protect, sellerOnly);

router.get('/dashboard', getSellerDashboard);
router.get('/products', getSellerProducts);
router.post('/products', createSellerProduct);
router.put('/products/:id', updateSellerProduct);
router.delete('/products/:id', deleteSellerProduct);
router.get('/orders', getSellerOrders);

module.exports = router;
