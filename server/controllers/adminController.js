
const db = require('../db');

// Get admin dashboard statistics
const getDashboardStats = (req, res) => {
    try {
        const totalProducts = db.prepare(`
            SELECT COUNT(*) AS count FROM products
        `).get().count;

        const totalCustomers = db.prepare(`
            SELECT COUNT(*) AS count
            FROM users
            WHERE role = 'customer'
        `).get().count;

        const totalOrders = db.prepare(`
            SELECT COUNT(*) AS count FROM orders
        `).get().count;

        const totalRevenue = db.prepare(`
            SELECT COALESCE(SUM(total_amount), 0) AS total
            FROM orders
            WHERE status != 'Cancelled'
        `).get().total;

        const recentOrders = db.prepare(`
            SELECT
                orders.id,
                orders.total_amount,
                orders.status,
                orders.created_at,
                users.name AS customer_name,
                users.email AS customer_email
            FROM orders
            JOIN users ON orders.user_id = users.id
            ORDER BY orders.created_at DESC
            LIMIT 5
        `).all();

        res.status(200).json({
            success: true,
            statistics: {
                totalProducts,
                totalCustomers,
                totalOrders,
                totalRevenue
            },
            recentOrders
        });

    } catch (error) {
        console.error('Dashboard error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to fetch dashboard statistics.'
        });
    }
};

module.exports = {
    getDashboardStats
};
