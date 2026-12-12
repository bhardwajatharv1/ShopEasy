
const db = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Generate JWT token
const generateToken = (user) => {
    return jwt.sign(
        {
            id: user.id,
            email: user.email,
            role: user.role
        },
        process.env.JWT_SECRET,
        { expiresIn: '1d' }
    );
};

// USER REGISTRATION
const register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        // Validate input
        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Name, email and password are required.'
            });
        }

        if (typeof name !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Invalid input format.'
            });
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanName.length < 2 || cleanName.length > 80) {
            return res.status(400).json({
                success: false,
                message: 'Name must be between 2 and 80 characters.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address.'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 6 characters.'
            });
        }

        // Check whether email already exists
        const existingUser = db.prepare(
            'SELECT id FROM users WHERE email = ?'
        ).get(cleanEmail);

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'An account with this email already exists.'
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 12);

        // Create user and shopping cart together
        const createUser = db.transaction(() => {
            const result = db.prepare(`
                INSERT INTO users (name, email, password, role, account_status)
                VALUES (?, ?, ?, 'customer', 'active')
            `).run(cleanName, cleanEmail, hashedPassword);

            const userId = Number(result.lastInsertRowid);

            db.prepare(
                'INSERT INTO carts (user_id) VALUES (?)'
            ).run(userId);

            return db.prepare(`
                SELECT id, name, email, role, account_status
                FROM users
                WHERE id = ?
            `).get(userId);
        });

        const user = createUser();

        const token = generateToken(user);

        return res.status(201).json({
            success: true,
            message: 'Registration successful!',
            token,
            user
        });

    } catch (error) {
        console.error('Registration error:', error.message);

        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return res.status(409).json({
                success: false,
                message: 'This email is already registered.'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Server error during registration.'
        });
    }
};

// USER LOGIN
const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required.'
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        // Find user
        const user = db.prepare(`
            SELECT id, name, email, password, role, account_status, store_name
            FROM users
            WHERE email = ?
        `).get(cleanEmail);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        // Compare entered password with stored hash
        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        if (user.account_status === 'suspended') {
            return res.status(403).json({
                success: false,
                message: 'Your account has been suspended. Please contact support.'
            });
        }

        if (user.account_status === 'rejected') {
            return res.status(403).json({
                success: false,
                message: 'Your seller application was rejected.'
            });
        }

        const token = generateToken(user);

        // Never send password hash to frontend
        const safeUser = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            account_status: user.account_status,
            store_name: user.store_name || null
        };

        return res.status(200).json({
            success: true,
            message: 'Login successful!',
            token,
            user: safeUser
        });

    } catch (error) {
        console.error('Login error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Server error during login.'
        });
    }
};

// SELLER REGISTRATION (requires Super Admin approval before selling)
const registerSeller = async (req, res) => {
    try {
        const { name, store_name, email, password } = req.body;

        if (!name || !store_name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Name, store name, email and password are required.'
            });
        }

        if (
            typeof name !== 'string' ||
            typeof store_name !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string'
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid input format.'
            });
        }

        const cleanName = name.trim();
        const cleanStoreName = store_name.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanName.length < 2 || cleanName.length > 80) {
            return res.status(400).json({
                success: false,
                message: 'Name must be between 2 and 80 characters.'
            });
        }

        if (cleanStoreName.length < 2 || cleanStoreName.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Store name must be between 2 and 100 characters.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address.'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 6 characters.'
            });
        }

        const existingUser = db.prepare(
            'SELECT id FROM users WHERE email = ?'
        ).get(cleanEmail);

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'An account with this email already exists.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = db.prepare(`
            INSERT INTO users (name, email, password, role, account_status, store_name)
            VALUES (?, ?, ?, 'seller', 'pending', ?)
        `).run(cleanName, cleanEmail, hashedPassword, cleanStoreName);

        const seller = db.prepare(`
            SELECT id, name, email, role, account_status, store_name
            FROM users
            WHERE id = ?
        `).get(Number(result.lastInsertRowid));

        const token = generateToken(seller);

        return res.status(201).json({
            success: true,
            message: 'Seller application submitted! Awaiting Super Admin approval.',
            token,
            user: seller
        });
    } catch (error) {
        console.error('Seller registration error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Server error during seller registration.'
        });
    }
};

module.exports = { register, registerSeller, login };
 