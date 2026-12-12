
const jwt = require('jsonwebtoken');
const db = require('../db');

// Verify whether the user is logged in and account is not suspended/rejected
const protect = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. Please login first.'
            });
        }

        const token = authHeader.split(' ')[1];

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = db.prepare(`
            SELECT id, name, email, role, account_status, store_name
            FROM users
            WHERE id = ?
        `).get(decoded.id);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'User account no longer exists.'
            });
        }

        if (user.account_status === 'suspended') {
            return res.status(403).json({
                success: false,
                message: 'Your account has been suspended.'
            });
        }

        if (user.account_status === 'rejected') {
            return res.status(403).json({
                success: false,
                message: 'Your seller application was rejected.'
            });
        }

        req.user = user;

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token.'
        });
    }
};

// Allow admin or super_admin users
const adminOnly = (req, res, next) => {
    if (!req.user || !['admin', 'super_admin'].includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Admin privileges required.'
        });
    }

    next();
};

// Allow only approved active sellers
const sellerOnly = (req, res, next) => {
    if (!req.user || req.user.role !== 'seller') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Seller account required.'
        });
    }

    if (req.user.account_status !== 'active') {
        return res.status(403).json({
            success: false,
            message: 'Seller account is pending Super Admin approval.'
        });
    }

    next();
};

// Allow only super_admin users
const superAdminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== 'super_admin') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Super Admin privileges required.'
        });
    }

    next();
};

module.exports = { protect, adminOnly, sellerOnly, superAdminOnly };
