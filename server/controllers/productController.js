
const db = require('../db');

// Get all products
const getAllProducts = (req, res) => {
    try {
        const products = db.prepare(`
            SELECT
                products.id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                categories.name AS category_name
            FROM products
            LEFT JOIN categories
                ON products.category_id = categories.id
            ORDER BY products.id DESC
        `).all();

        res.status(200).json({
            success: true,
            count: products.length,
            products
        });

    } catch (error) {
        console.error('Get products error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch products.'
        });
    }
};


// Get a single product by ID
const getProductById = (req, res) => {
    try {
        const productId = Number(req.params.id);

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const product = db.prepare(`
            SELECT
                products.id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                categories.name AS category_name
            FROM products
            LEFT JOIN categories
                ON products.category_id = categories.id
            WHERE products.id = ?
        `).get(productId);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        res.status(200).json({
            success: true,
            product
        });

    } catch (error) {
        console.error('Get product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch product.'
        });
    }
};


// Create a product (Admin)
const createProduct = (req, res) => {
    try {
        const {
            category_id,
            name,
            description,
            price,
            stock,
            image
        } = req.body;

        if (
            !Number.isInteger(Number(category_id)) ||
            Number(category_id) <= 0 ||
            typeof name !== 'string' ||
            !name.trim() ||
            typeof description !== 'string' ||
            typeof price !== 'number' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isInteger(stock) ||
            stock < 0 ||
            (image !== undefined && image !== null && typeof image !== 'string')
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid product details.'
            });
        }

        const category = db.prepare(
            'SELECT id FROM categories WHERE id = ?'
        ).get(Number(category_id));

        if (!category) {
            return res.status(400).json({
                success: false,
                message: 'Category does not exist.'
            });
        }

        const result = db.prepare(`
            INSERT INTO products
            (category_id, name, description, price, stock, image)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            Number(category_id),
            name.trim(),
            description.trim(),
            price,
            stock,
            image || null
        );

        const product = db.prepare(
            'SELECT * FROM products WHERE id = ?'
        ).get(result.lastInsertRowid);

        res.status(201).json({
            success: true,
            message: 'Product created successfully.',
            product
        });

    } catch (error) {
        console.error('Create product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to create product.'
        });
    }
};


// Update a product (Admin)
const updateProduct = (req, res) => {
    try {
        const productId = Number(req.params.id);

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const existingProduct = db.prepare(
            'SELECT id FROM products WHERE id = ?'
        ).get(productId);

        if (!existingProduct) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        const {
            category_id,
            name,
            description,
            price,
            stock,
            image
        } = req.body;

        if (
            !Number.isInteger(Number(category_id)) ||
            Number(category_id) <= 0 ||
            typeof name !== 'string' ||
            !name.trim() ||
            typeof description !== 'string' ||
            typeof price !== 'number' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isInteger(stock) ||
            stock < 0 ||
            (image !== undefined && image !== null && typeof image !== 'string')
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid product details.'
            });
        }

        const category = db.prepare(
            'SELECT id FROM categories WHERE id = ?'
        ).get(Number(category_id));

        if (!category) {
            return res.status(400).json({
                success: false,
                message: 'Category does not exist.'
            });
        }

        db.prepare(`
            UPDATE products
            SET category_id = ?,
                name = ?,
                description = ?,
                price = ?,
                stock = ?,
                image = ?
            WHERE id = ?
        `).run(
            Number(category_id),
            name.trim(),
            description.trim(),
            price,
            stock,
            image || null,
            productId
        );

        const updatedProduct = db.prepare(
            'SELECT * FROM products WHERE id = ?'
        ).get(productId);

        res.status(200).json({
            success: true,
            message: 'Product updated successfully.',
            product: updatedProduct
        });

    } catch (error) {
        console.error('Update product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update product.'
        });
    }
};


// Delete a product (Admin)
const deleteProduct = (req, res) => {
    try {
        const productId = Number(req.params.id);

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const product = db.prepare(
            'SELECT id FROM products WHERE id = ?'
        ).get(productId);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found.'
            });
        }

        const usedInOrders = db.prepare(
            'SELECT id FROM order_items WHERE product_id = ? LIMIT 1'
        ).get(productId);

        const usedInCart = db.prepare(
            'SELECT id FROM cart_items WHERE product_id = ? LIMIT 1'
        ).get(productId);

        if (usedInOrders || usedInCart) {
            return res.status(409).json({
                success: false,
                message: 'This product is linked to an existing cart or order and cannot be deleted.'
            });
        }

        db.prepare(
            'DELETE FROM products WHERE id = ?'
        ).run(productId);

        res.status(200).json({
            success: true,
            message: 'Product deleted successfully.'
        });

    } catch (error) {
        console.error('Delete product error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to delete product.'
        });
    }
};


module.exports = {
    getAllProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct
};
