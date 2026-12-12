const db = require('../db');
const { parsePositiveId } = require('./productController');

// GET /api/super-admin/dashboard
const getPlatformDashboard = (req, res) => {
    try {
        const userStats = db.prepare(`
            SELECT
                COUNT(*) AS totalUsers,
                SUM(CASE WHEN role = 'customer' THEN 1 ELSE 0 END) AS totalCustomers,
                SUM(CASE WHEN role = 'seller' THEN 1 ELSE 0 END) AS totalSellers,
                SUM(CASE WHEN role = 'seller' AND account_status = 'pending' THEN 1 ELSE 0 END) AS pendingSellers,
                SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS totalAdmins,
                SUM(CASE WHEN account_status = 'suspended' THEN 1 ELSE 0 END) AS suspendedAccounts
            FROM users
        `).get();

        const catalogStats = db.prepare(`
            SELECT
                (SELECT COUNT(*) FROM products) AS totalProducts,
                (SELECT COUNT(*) FROM categories) AS totalCategories,
                (SELECT COUNT(*) FROM reviews) AS totalReviews
        `).get();

        const orderStats = db.prepare(`
            SELECT
                COUNT(*) AS totalOrders,
                COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END), 0) AS nonCancelledOrderValue,
                COALESCE(SUM(CASE WHEN payment_provider = 'razorpay' AND payment_status = 'Paid' AND status != 'Cancelled' THEN total_amount ELSE 0 END), 0) AS paidOnlineValue
            FROM orders
        `).get();

        const recentOrders = db.prepare(`
            SELECT
                orders.id,
                orders.total_amount,
                orders.status,
                orders.payment_method,
                orders.payment_status,
                orders.created_at,
                users.name AS customer_name,
                users.email AS customer_email
            FROM orders
            JOIN users ON orders.user_id = users.id
            ORDER BY orders.created_at DESC, orders.id DESC
            LIMIT 8
        `).all();

        const recentUsers = db.prepare(`
            SELECT id, name, email, role, account_status, store_name, created_at
            FROM users
            ORDER BY created_at DESC, id DESC
            LIMIT 8
        `).all();

        res.status(200).json({
            success: true,
            statistics: {
                totalUsers: userStats.totalUsers || 0,
                totalCustomers: userStats.totalCustomers || 0,
                totalSellers: userStats.totalSellers || 0,
                pendingSellers: userStats.pendingSellers || 0,
                totalAdmins: userStats.totalAdmins || 0,
                suspendedAccounts: userStats.suspendedAccounts || 0,
                totalProducts: catalogStats.totalProducts || 0,
                totalCategories: catalogStats.totalCategories || 0,
                totalReviews: catalogStats.totalReviews || 0,
                totalOrders: orderStats.totalOrders || 0,
                nonCancelledOrderValue: Number((orderStats.nonCancelledOrderValue || 0).toFixed(2)),
                paidOnlineValue: Number((orderStats.paidOnlineValue || 0).toFixed(2))
            },
            recentOrders,
            recentUsers
        });
    } catch (error) {
        console.error('Super Admin dashboard error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch platform dashboard.'
        });
    }
};

// GET /api/super-admin/users
const listUsers = (req, res) => {
    try {
        const conditions = [];
        const params = [];

        if (typeof req.query.role === 'string' && req.query.role.trim()) {
            conditions.push('role = ?');
            params.push(req.query.role.trim());
        }

        if (typeof req.query.status === 'string' && req.query.status.trim()) {
            conditions.push('account_status = ?');
            params.push(req.query.status.trim());
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        const users = db.prepare(`
            SELECT id, name, email, role, account_status, store_name, created_at
            FROM users
            ${whereClause}
            ORDER BY id DESC
        `).all(...params);

        res.status(200).json({
            success: true,
            count: users.length,
            users
        });
    } catch (error) {
        console.error('List users error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch users.'
        });
    }
};

// PUT /api/super-admin/sellers/:id/status
const updateSellerStatus = (req, res) => {
    try {
        const userId = parsePositiveId(req.params.id);
        const { account_status } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid seller ID.'
            });
        }

        const allowed = ['active', 'rejected', 'suspended'];
        if (!allowed.includes(account_status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid seller status. Allowed: active, rejected, suspended.'
            });
        }

        const seller = db.prepare(
            'SELECT id, role, account_status FROM users WHERE id = ?'
        ).get(userId);

        if (!seller) {
            return res.status(404).json({
                success: false,
                message: 'Seller account not found.'
            });
        }

        if (seller.role !== 'seller') {
            return res.status(400).json({
                success: false,
                message: 'Target account is not a seller.'
            });
        }

        db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run(account_status, userId);

        const updated = db.prepare(
            'SELECT id, name, email, role, account_status, store_name FROM users WHERE id = ?'
        ).get(userId);

        res.status(200).json({
            success: true,
            message: `Seller status updated to ${account_status}.`,
            user: updated
        });
    } catch (error) {
        console.error('Update seller status error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update seller status.'
        });
    }
};

// PUT /api/super-admin/users/:id/status
const updateUserAccountStatus = (req, res) => {
    try {
        const userId = parsePositiveId(req.params.id);
        const { account_status } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user ID.'
            });
        }

        if (!['active', 'suspended'].includes(account_status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid account status. Allowed: active, suspended.'
            });
        }

        if (userId === req.user.id) {
            return res.status(400).json({
                success: false,
                message: 'You cannot suspend or alter your own Super Admin status.'
            });
        }

        const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
        if (!target) {
            return res.status(404).json({
                success: false,
                message: 'User not found.'
            });
        }

        if (target.role === 'super_admin') {
            return res.status(403).json({
                success: false,
                message: 'Cannot change status of another Super Admin account.'
            });
        }

        db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run(account_status, userId);

        const updated = db.prepare(
            'SELECT id, name, email, role, account_status, store_name FROM users WHERE id = ?'
        ).get(userId);

        res.status(200).json({
            success: true,
            message: `Account status updated to ${account_status}.`,
            user: updated
        });
    } catch (error) {
        console.error('Update account status error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update account status.'
        });
    }
};

// PUT /api/super-admin/users/:id/role
const updateUserRole = (req, res) => {
    try {
        const userId = parsePositiveId(req.params.id);
        const { role } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user ID.'
            });
        }

        if (!['customer', 'admin'].includes(role)) {
            return res.status(400).json({
                success: false,
                message: 'Only customer and admin roles can be assigned here.'
            });
        }

        if (userId === req.user.id) {
            return res.status(400).json({
                success: false,
                message: 'You cannot change your own role.'
            });
        }

        const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
        if (!target) {
            return res.status(404).json({
                success: false,
                message: 'User not found.'
            });
        }

        if (target.role === 'super_admin' || target.role === 'seller') {
            return res.status(400).json({
                success: false,
                message: 'Cannot reassign role of a Super Admin or Seller account.'
            });
        }

        db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);

        const updated = db.prepare(
            'SELECT id, name, email, role, account_status FROM users WHERE id = ?'
        ).get(userId);

        res.status(200).json({
            success: true,
            message: `User role updated to ${role}.`,
            user: updated
        });
    } catch (error) {
        console.error('Update user role error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update user role.'
        });
    }
};

// GET /api/super-admin/products
const getAllPlatformProducts = (req, res) => {
    try {
        const products = db.prepare(`
            SELECT
                products.id,
                products.name,
                products.price,
                products.stock,
                products.seller_id,
                products.created_at,
                categories.name AS category_name,
                users.name AS seller_name,
                users.store_name AS store_name
            FROM products
            LEFT JOIN categories ON products.category_id = categories.id
            LEFT JOIN users ON products.seller_id = users.id
            ORDER BY products.id DESC
        `).all();

        res.status(200).json({
            success: true,
            count: products.length,
            products
        });
    } catch (error) {
        console.error('Platform products error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch platform products.'
        });
    }
};

// GET /api/admin/reviews & GET /api/super-admin/reviews
const getAllReviews = (req, res) => {
    try {
        const reviews = db.prepare(`
            SELECT
                reviews.id,
                reviews.product_id,
                reviews.user_id,
                reviews.rating,
                reviews.comment,
                reviews.created_at,
                products.name AS product_name,
                users.name AS reviewer_name,
                users.email AS reviewer_email
            FROM reviews
            JOIN products ON reviews.product_id = products.id
            JOIN users ON reviews.user_id = users.id
            ORDER BY reviews.created_at DESC, reviews.id DESC
        `).all();

        res.status(200).json({
            success: true,
            count: reviews.length,
            reviews
        });
    } catch (error) {
        console.error('Get all reviews error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch reviews.'
        });
    }
};

module.exports = {
    getPlatformDashboard,
    listUsers,
    updateSellerStatus,
    updateUserAccountStatus,
    updateUserRole,
    getAllPlatformProducts,
    getAllReviews
};
