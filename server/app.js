
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

// Validate required environment variables
const jwtSecret = typeof process.env.JWT_SECRET === 'string'
    ? process.env.JWT_SECRET.trim()
    : '';

const disallowedSecrets = new Set([
    'replace_with_a_long_random_secret',
    'your_jwt_secret',
    'secret',
    'changeme'
]);

if (!jwtSecret) {
    console.error('Startup error: JWT_SECRET is missing from the .env file.');
    process.exit(1);
}

if (disallowedSecrets.has(jwtSecret.toLowerCase()) || jwtSecret.length < 32) {
    console.error(
        'Startup error: JWT_SECRET is weak or uses a placeholder value. ' +
        'Set a strong random secret of at least 32 characters in .env.'
    );
    process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration (supports comma-separated CORS_ORIGIN or local default)
const allowedOrigins = (
    process.env.CORS_ORIGIN ||
    `http://localhost:${PORT},http://127.0.0.1:${PORT}`
)
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const corsOptions = {
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
    }
};

// Security headers (non-breaking)
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

// Middleware
app.use(cors(corsOptions));
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '../public')));

// Route imports
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const productRoutes = require('./routes/products');
const categoryRoutes = require('./routes/categories');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/orders');
const wishlistRoutes = require('./routes/wishlist');
const reviewRoutes = require('./routes/reviews');
const sellerRoutes = require('./routes/seller');
const superAdminRoutes = require('./routes/superAdmin');
const paymentRoutes = require('./routes/payments');

// Authentication middleware
const { protect } = require('./middleware/auth');

// Route registrations
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/seller', sellerRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/payments', paymentRoutes);

const db = require('./db');

function hasUserAddressColumn() {
    return db.prepare('PRAGMA table_info(users)').all().some((col) => col.name === 'address');
}

// Protected user profile API (/api/auth/profile and /api/auth/me)
const getProfileHandler = (req, res) => {
    try {
        const selectCols = hasUserAddressColumn()
            ? 'id, name, email, role, account_status, store_name, address, created_at'
            : 'id, name, email, role, account_status, store_name, created_at';

        const user = db.prepare(`
            SELECT ${selectCols}
            FROM users
            WHERE id = ?
        `).get(req.user.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User account not found.'
            });
        }

        res.json({
            success: true,
            message: 'Profile loaded successfully.',
            user: { ...user, address: user.address || '' }
        });
    } catch (error) {
        console.error('Profile error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch user profile.'
        });
    }
};

const updateProfileHandler = (req, res) => {
    try {
        const { name, address } = req.body;

        if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
            return res.status(400).json({
                success: false,
                message: 'Name must be between 2 and 80 characters.'
            });
        }

        if (address !== undefined && address !== null && (typeof address !== 'string' || address.trim().length > 300)) {
            return res.status(400).json({
                success: false,
                message: 'Address must be 300 characters or fewer.'
            });
        }

        const cleanName = name.trim();
        const cleanAddress = typeof address === 'string' ? address.trim() : '';

        if (hasUserAddressColumn()) {
            db.prepare('UPDATE users SET name = ?, address = ? WHERE id = ?')
                .run(cleanName, cleanAddress || null, req.user.id);
        } else {
            db.prepare('UPDATE users SET name = ? WHERE id = ?')
                .run(cleanName, req.user.id);
        }

        const selectCols = hasUserAddressColumn()
            ? 'id, name, email, role, account_status, store_name, address, created_at'
            : 'id, name, email, role, account_status, store_name, created_at';

        const updatedUser = db.prepare(`SELECT ${selectCols} FROM users WHERE id = ?`).get(req.user.id);

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully.',
            user: { ...updatedUser, address: updatedUser.address || '' }
        });
    } catch (error) {
        console.error('Update profile error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update user profile.'
        });
    }
};

app.get('/api/auth/profile', protect, getProfileHandler);
app.put('/api/auth/profile', protect, updateProfileHandler);
app.get('/api/auth/me', protect, getProfileHandler);

// Health check API
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'ShopEasy server is running!'
    });
});

// Start server when run directly
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`ShopEasy server running at http://localhost:${PORT}`);
    });
}

module.exports = app;
