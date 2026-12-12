
const db = require('../db');

const MAX_IMAGE_LENGTH = 80000;
const DATA_IMAGE_PATTERN = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/]+={0,2}$/i;

function parsePositiveId(value) {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
        return Number(value.trim());
    }
    return null;
}

function validateProductImage(image) {
    if (image === undefined || image === null) {
        return { valid: true, value: null };
    }
    if (typeof image !== 'string') {
        return { valid: false, message: 'Image must be a string.' };
    }
    const trimmed = image.trim();
    if (!trimmed) {
        return { valid: true, value: null };
    }
    if (trimmed.length > MAX_IMAGE_LENGTH) {
        return { valid: false, message: 'Image value exceeds maximum allowed length.' };
    }
    if (DATA_IMAGE_PATTERN.test(trimmed)) {
        return { valid: true, value: trimmed };
    }
    if (trimmed.startsWith('/images/') && !trimmed.includes('..')) {
        return { valid: true, value: trimmed };
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return { valid: true, value: trimmed };
        }
    } catch (error) {
        // Fall through to invalid response
    }
    return {
        valid: false,
        message: 'Invalid image URL or unsupported image data format.'
    };
}

// Get all products (supports optional search, category, price range, sort, and pagination)
const getAllProducts = (req, res) => {
    try {
        const conditions = [];
        const params = [];

        const search = typeof req.query.search === 'string'
            ? req.query.search.trim()
            : '';

        if (search) {
            conditions.push(
                '(LOWER(products.name) LIKE LOWER(?) OR LOWER(products.description) LIKE LOWER(?))'
            );
            const pattern = `%${search}%`;
            params.push(pattern, pattern);
        }

        if (req.query.category !== undefined && req.query.category !== '') {
            const categoryId = parsePositiveId(req.query.category);
            if (!categoryId) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid category filter.'
                });
            }
            conditions.push('products.category_id = ?');
            params.push(categoryId);
        }

        if (req.query.minPrice !== undefined && req.query.minPrice !== '') {
            const minPrice = Number(req.query.minPrice);
            if (!Number.isFinite(minPrice) || minPrice < 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid minimum price.'
                });
            }
            conditions.push('products.price >= ?');
            params.push(minPrice);
        }

        if (req.query.maxPrice !== undefined && req.query.maxPrice !== '') {
            const maxPrice = Number(req.query.maxPrice);
            if (!Number.isFinite(maxPrice) || maxPrice < 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid maximum price.'
                });
            }
            conditions.push('products.price <= ?');
            params.push(maxPrice);
        }

        let page = 1;
        if (req.query.page !== undefined && req.query.page !== '') {
            const parsedPage = parsePositiveId(req.query.page);
            if (!parsedPage) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid page number. Page must be a positive integer.'
                });
            }
            page = parsedPage;
        }

        let limit = 8;
        if (req.query.limit !== undefined && req.query.limit !== '') {
            const parsedLimit = parsePositiveId(req.query.limit);
            if (!parsedLimit || parsedLimit > 100) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid page size. Limit must be an integer between 1 and 100.'
                });
            }
            limit = parsedLimit;
        }

        const sortMap = {
            newest: 'products.id DESC',
            price_asc: 'products.price ASC, products.id DESC',
            price_desc: 'products.price DESC, products.id DESC',
            name_asc: 'LOWER(products.name) ASC, products.id DESC'
        };

        const sortKey = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
        const orderBy = sortMap[sortKey] || sortMap.newest;
        const whereClause = conditions.length > 0
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const totalProducts = db.prepare(`
            SELECT COUNT(*) AS total
            FROM products
            ${whereClause}
        `).get(...params).total;

        const totalPages = totalProducts === 0 ? 0 : Math.ceil(totalProducts / limit);
        const offset = (page - 1) * limit;

        const products = db.prepare(`
            SELECT
                products.id,
                products.category_id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                categories.name AS category_name
            FROM products
            LEFT JOIN categories
                ON products.category_id = categories.id
            ${whereClause}
            ORDER BY ${orderBy}
            LIMIT ? OFFSET ?
        `).all(...params, limit, offset);

        res.status(200).json({
            success: true,
            count: products.length,
            totalProducts,
            currentPage: page,
            pageSize: limit,
            totalPages,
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
                products.category_id,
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

        const parsedCategoryId = parsePositiveId(category_id);
        const imageCheck = validateProductImage(image);

        if (
            !parsedCategoryId ||
            typeof name !== 'string' ||
            !name.trim() ||
            name.trim().length > 200 ||
            typeof description !== 'string' ||
            !description.trim() ||
            description.trim().length > 2000 ||
            typeof price !== 'number' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isInteger(stock) ||
            stock < 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid product details.'
            });
        }

        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: imageCheck.message
            });
        }

        const category = db.prepare(
            'SELECT id FROM categories WHERE id = ?'
        ).get(parsedCategoryId);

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
            parsedCategoryId,
            name.trim(),
            description.trim(),
            price,
            stock,
            imageCheck.value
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

        const parsedCategoryId = parsePositiveId(category_id);
        const imageCheck = validateProductImage(image);

        if (
            !parsedCategoryId ||
            typeof name !== 'string' ||
            !name.trim() ||
            name.trim().length > 200 ||
            typeof description !== 'string' ||
            !description.trim() ||
            description.trim().length > 2000 ||
            typeof price !== 'number' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isInteger(stock) ||
            stock < 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid product details.'
            });
        }

        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: imageCheck.message
            });
        }

        const category = db.prepare(
            'SELECT id FROM categories WHERE id = ?'
        ).get(parsedCategoryId);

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
            parsedCategoryId,
            name.trim(),
            description.trim(),
            price,
            stock,
            imageCheck.value,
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
    deleteProduct,
    parsePositiveId,
    validateProductImage
};
