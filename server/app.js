
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

// Validate required environment variables
if (
    typeof process.env.JWT_SECRET !== 'string' ||
    !process.env.JWT_SECRET.trim()
) {
    console.error('Startup error: JWT_SECRET is missing from the .env file.');
    process.exit(1);
}

const app = express();

// CORS configuration
const corsOptions = {
    origin: 'http://localhost:5000'
};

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

// Authentication middleware
const { protect } = require('./middleware/auth');

// Route registrations
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);

// Protected user profile API
app.get('/api/auth/profile', protect, (req, res) => {
    res.json({
        success: true,
        message: 'You have accessed a protected route!',
        user: req.user
    });
});

// Health check API
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'ShopEasy server is running!'
    });
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`ShopEasy server running at http://localhost:${PORT}`);
});
