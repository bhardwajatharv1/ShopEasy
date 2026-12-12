
const express = require('express');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const {
    register,
    registerSeller,
    login
} = require('../controllers/authController');

// Login rate limiter: 10 attempts per 15 minutes
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === 'test' ? 100 : 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many login attempts. Please try again after 15 minutes.'
    }
});

// Registration rate limiter: 5 attempts per hour
const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: process.env.NODE_ENV === 'test' ? 100 : 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many registration attempts. Please try again after one hour.'
    }
});

// Registration with rate limiting
router.post('/register', registerLimiter, register);
router.post('/register-seller', registerLimiter, registerSeller);

// Login with rate limiting
router.post('/login', loginLimiter, login);

module.exports = router;
