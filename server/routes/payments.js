const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/auth');
const {
    getPaymentConfig,
    createOnlinePaymentOrder,
    verifyOnlinePayment,
    markOnlinePaymentStatus
} = require('../controllers/paymentController');

router.use(protect);

router.get('/config', getPaymentConfig);
router.post('/razorpay/create-order', createOnlinePaymentOrder);
router.post('/razorpay/verify', verifyOnlinePayment);
router.post('/razorpay/status', markOnlinePaymentStatus);

module.exports = router;
