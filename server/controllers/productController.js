
const db = require('../db');
const { safeRemoveUploadedFile } = require('../utils/uploadCleanup');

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
    if ((trimmed.startsWith('/images/') || trimmed.startsWith('/uploads/')) && !trimmed.includes('..')) {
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

function hasGalleryColumns() {
    const cols = db.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
    return cols.includes('image_2') && cols.includes('image_3') && cols.includes('image_4');
}

function hasVideoColumn() {
    const cols = db.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
    return cols.includes('video_url');
}

function hasTopSellingColumns() {
    const cols = db.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
    return cols.includes('is_top_selling') && cols.includes('top_selling_order');
}

function validateTopSellingFlags(body = {}) {
    const result = {
        valid: true,
        is_top_selling: undefined,
        top_selling_order: undefined
    };

    if (body.is_top_selling !== undefined) {
        const value = body.is_top_selling;
        if (value === true || value === 1 || value === '1' || value === 'true') {
            result.is_top_selling = 1;
        } else if (value === false || value === 0 || value === '0' || value === 'false') {
            result.is_top_selling = 0;
        } else {
            return { valid: false, message: 'Invalid top selling flag.' };
        }
    }

    if (body.top_selling_order !== undefined) {
        const value = body.top_selling_order;
        if (value === null || value === '') {
            result.top_selling_order = null;
        } else {
            const parsed = Number(value);
            if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000000) {
                return { valid: false, message: 'Top selling order must be a non-negative integer.' };
            }
            result.top_selling_order = parsed;
        }
    }

    return result;
}

function validateProductVideo(videoUrl) {
    if (videoUrl === undefined) {
        return { valid: true, provided: false, value: undefined };
    }
    if (videoUrl === null) {
        return { valid: true, provided: true, value: null };
    }
    if (typeof videoUrl !== 'string') {
        return { valid: false, message: 'Video URL must be a string.' };
    }
    const trimmed = videoUrl.trim();
    if (!trimmed) {
        return { valid: true, provided: true, value: null };
    }
    if (trimmed.length > 2048) {
        return { valid: false, message: 'Video URL exceeds maximum allowed length.' };
    }
    if (trimmed.includes('..') || trimmed.includes('\\')) {
        return { valid: false, message: 'Invalid video URL path.' };
    }
    if (trimmed.startsWith('/uploads/products/videos/')) {
        if (!/\.mp4$/i.test(trimmed)) {
            return { valid: false, message: 'Product video must be an MP4 file.' };
        }
        return { valid: true, provided: true, value: trimmed };
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return { valid: true, provided: true, value: trimmed };
        }
    } catch (error) {
        // Fall through to invalid response
    }
    return {
        valid: false,
        message: 'Invalid product video URL. Upload an MP4 file or provide a valid HTTP/HTTPS URL.'
    };
}

function attachImagesArray(product) {
    if (!product) return product;
    const images = [product.image, product.image_2, product.image_3, product.image_4]
        .filter((val) => typeof val === 'string' && val.trim());
    return {
        ...product,
        image_2: product.image_2 || null,
        image_3: product.image_3 || null,
        image_4: product.image_4 || null,
        video_url: product.video_url || null,
        images
    };
}

function validateProductGallery(body = {}) {
    if (body.images !== undefined && body.images !== null) {
        if (!Array.isArray(body.images)) {
            return { valid: false, message: 'Images must be provided as an array.' };
        }
        if (body.images.length > 4) {
            return { valid: false, message: 'A product can have a maximum of 4 images.' };
        }
        const validated = [];
        for (let i = 0; i < 4; i += 1) {
            const check = validateProductImage(body.images[i]);
            if (!check.valid) {
                return { valid: false, message: `Image ${i + 1}: ${check.message}` };
            }
            validated.push(check.value);
        }
        return {
            valid: true,
            image: validated[0],
            image_2: validated[1],
            image_3: validated[2],
            image_4: validated[3]
        };
    }

    const keys = ['image', 'image_2', 'image_3', 'image_4'];
    const result = {};
    for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        const check = validateProductImage(body[key]);
        if (!check.valid) {
            return { valid: false, message: `Image ${i + 1}: ${check.message}` };
        }
        result[key] = check.value;
    }

    return { valid: true, ...result };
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

        // Products pinned to the front of the default listing so they
        // always appear at the top of Page 1 (Casual T-Shirt, Coffee Mug)
        const PINNED_PRODUCT_IDS = [3, 5];
        const pinnedList = PINNED_PRODUCT_IDS.join(',');

        const sortMap = {
            newest: `CASE WHEN products.id IN (${pinnedList}) THEN 0 ELSE 1 END, products.id DESC`,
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

        const gallerySelect = hasGalleryColumns()
            ? 'products.image_2, products.image_3, products.image_4,'
            : '';
        const videoSelect = hasVideoColumn()
            ? 'products.video_url,'
            : '';
        const topSellingSelect = hasTopSellingColumns()
            ? 'products.is_top_selling, products.top_selling_order,'
            : '';

        const products = db.prepare(`
            SELECT
                products.id,
                products.category_id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                ${gallerySelect}
                ${videoSelect}
                ${topSellingSelect}
                categories.name AS category_name
            FROM products
            LEFT JOIN categories
                ON products.category_id = categories.id
            ${whereClause}
            ORDER BY ${orderBy}
            LIMIT ? OFFSET ?
        `).all(...params, limit, offset).map(attachImagesArray);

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

        const gallerySelect = hasGalleryColumns()
            ? 'products.image_2, products.image_3, products.image_4,'
            : '';
        const videoSelect = hasVideoColumn()
            ? 'products.video_url,'
            : '';
        const topSellingSelect = hasTopSellingColumns()
            ? 'products.is_top_selling, products.top_selling_order,'
            : '';

        const product = db.prepare(`
            SELECT
                products.id,
                products.category_id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                ${gallerySelect}
                ${videoSelect}
                ${topSellingSelect}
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
            product: attachImagesArray(product)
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
            stock
        } = req.body;

        const parsedCategoryId = parsePositiveId(category_id);
        const galleryCheck = validateProductGallery(req.body);
        const videoCheck = validateProductVideo(req.body.video_url);
        const topSellingCheck = validateTopSellingFlags(req.body);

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

        if (!galleryCheck.valid) {
            return res.status(400).json({
                success: false,
                message: galleryCheck.message
            });
        }

        if (!videoCheck.valid) {
            return res.status(400).json({
                success: false,
                message: videoCheck.message
            });
        }

        if (!topSellingCheck.valid) {
            return res.status(400).json({
                success: false,
                message: topSellingCheck.message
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

        const hasAdditionalGalleryImages = Boolean(
            galleryCheck.image_2 || galleryCheck.image_3 || galleryCheck.image_4
        );
        if (!hasGalleryColumns() && hasAdditionalGalleryImages) {
            return res.status(503).json({
                success: false,
                message: 'Product gallery columns are missing in the database. Run server/migrations/004_product_gallery_and_category_images.js first.'
            });
        }

        const videoSupported = hasVideoColumn();
        if (!videoSupported && videoCheck.provided && videoCheck.value) {
            return res.status(503).json({
                success: false,
                message: 'Product video column is missing in the database. Run server/migrations/005_product_video.js first.'
            });
        }

        const topSellingSupported = hasTopSellingColumns();
        if (!topSellingSupported && (topSellingCheck.is_top_selling !== undefined || topSellingCheck.top_selling_order !== undefined)) {
            return res.status(503).json({
                success: false,
                message: 'Top selling columns are missing in the database. Run server/migrations/006_top_selling_products.js first.'
            });
        }

        const insertCols = ['category_id', 'name', 'description', 'price', 'stock', 'image'];
        const insertVals = [
            parsedCategoryId,
            name.trim(),
            description.trim(),
            price,
            stock,
            galleryCheck.image
        ];
        if (hasGalleryColumns()) {
            insertCols.push('image_2', 'image_3', 'image_4');
            insertVals.push(galleryCheck.image_2, galleryCheck.image_3, galleryCheck.image_4);
        }
        if (videoSupported) {
            insertCols.push('video_url');
            insertVals.push(videoCheck.provided ? videoCheck.value : null);
        }
        if (topSellingSupported) {
            insertCols.push('is_top_selling', 'top_selling_order');
            insertVals.push(
                topSellingCheck.is_top_selling !== undefined ? topSellingCheck.is_top_selling : 0,
                topSellingCheck.top_selling_order !== undefined ? topSellingCheck.top_selling_order : null
            );
        }

        const placeholders = insertCols.map(() => '?').join(', ');
        const result = db.prepare(`
            INSERT INTO products (${insertCols.join(', ')})
            VALUES (${placeholders})
        `).run(...insertVals);

        const product = attachImagesArray(
            db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid)
        );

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
            'SELECT * FROM products WHERE id = ?'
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
            stock
        } = req.body;

        const parsedCategoryId = parsePositiveId(category_id);
        const galleryCheck = validateProductGallery(req.body);
        const videoCheck = validateProductVideo(req.body.video_url);
        const topSellingCheck = validateTopSellingFlags(req.body);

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

        if (!galleryCheck.valid) {
            return res.status(400).json({
                success: false,
                message: galleryCheck.message
            });
        }

        if (!videoCheck.valid) {
            return res.status(400).json({
                success: false,
                message: videoCheck.message
            });
        }

        if (!topSellingCheck.valid) {
            return res.status(400).json({
                success: false,
                message: topSellingCheck.message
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

        const hasAdditionalGalleryImages = Boolean(
            galleryCheck.image_2 || galleryCheck.image_3 || galleryCheck.image_4
        );
        if (!hasGalleryColumns() && hasAdditionalGalleryImages) {
            return res.status(503).json({
                success: false,
                message: 'Product gallery columns are missing in the database. Run server/migrations/004_product_gallery_and_category_images.js first.'
            });
        }

        const videoSupported = hasVideoColumn();
        if (!videoSupported && videoCheck.provided && videoCheck.value) {
            return res.status(503).json({
                success: false,
                message: 'Product video column is missing in the database. Run server/migrations/005_product_video.js first.'
            });
        }

        const topSellingSupported = hasTopSellingColumns();
        if (!topSellingSupported && (topSellingCheck.is_top_selling !== undefined || topSellingCheck.top_selling_order !== undefined)) {
            return res.status(503).json({
                success: false,
                message: 'Top selling columns are missing in the database. Run server/migrations/006_top_selling_products.js first.'
            });
        }

        const setClauses = [
            'category_id = ?',
            'name = ?',
            'description = ?',
            'price = ?',
            'stock = ?',
            'image = ?'
        ];
        const updateVals = [
            parsedCategoryId,
            name.trim(),
            description.trim(),
            price,
            stock,
            galleryCheck.image
        ];
        if (hasGalleryColumns()) {
            setClauses.push('image_2 = ?', 'image_3 = ?', 'image_4 = ?');
            updateVals.push(galleryCheck.image_2, galleryCheck.image_3, galleryCheck.image_4);
        }
        if (videoSupported && videoCheck.provided) {
            setClauses.push('video_url = ?');
            updateVals.push(videoCheck.value);
        }
        if (topSellingSupported) {
            if (topSellingCheck.is_top_selling !== undefined) {
                setClauses.push('is_top_selling = ?');
                updateVals.push(topSellingCheck.is_top_selling);
            }
            if (topSellingCheck.top_selling_order !== undefined) {
                setClauses.push('top_selling_order = ?');
                updateVals.push(topSellingCheck.top_selling_order);
            }
        }
        updateVals.push(productId);

        db.prepare(`
            UPDATE products
            SET ${setClauses.join(', ')}
            WHERE id = ?
        `).run(...updateVals);

        const updatedProduct = attachImagesArray(
            db.prepare('SELECT * FROM products WHERE id = ?').get(productId)
        );

        // Safely clean up any replaced/removed local uploads not referenced elsewhere
        const previousImages = [
            existingProduct.image,
            existingProduct.image_2,
            existingProduct.image_3,
            existingProduct.image_4
        ].filter(Boolean);
        const currentSet = new Set(updatedProduct.images || []);
        for (const oldImg of previousImages) {
            if (!currentSet.has(oldImg)) {
                safeRemoveUploadedFile(db, oldImg);
            }
        }
        if (existingProduct.video_url && existingProduct.video_url !== updatedProduct.video_url) {
            safeRemoveUploadedFile(db, existingProduct.video_url);
        }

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
            'SELECT * FROM products WHERE id = ?'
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

        for (const oldMedia of [product.image, product.image_2, product.image_3, product.image_4, product.video_url]) {
            if (oldMedia) safeRemoveUploadedFile(db, oldMedia);
        }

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


// Get admin-curated Top Selling products (public)
const getTopSellingProducts = (req, res) => {
    try {
        if (!hasTopSellingColumns()) {
            return res.status(200).json({
                success: true,
                products: []
            });
        }

        const gallerySelect = hasGalleryColumns()
            ? 'products.image_2, products.image_3, products.image_4,'
            : '';
        const videoSelect = hasVideoColumn()
            ? 'products.video_url,'
            : '';
        const topSellingSelect = 'products.is_top_selling, products.top_selling_order,';

        const products = db.prepare(`
            SELECT
                products.id,
                products.category_id,
                products.name,
                products.description,
                products.price,
                products.stock,
                products.image,
                ${gallerySelect}
                ${videoSelect}
                ${topSellingSelect}
                categories.name AS category_name
            FROM products
            LEFT JOIN categories
                ON products.category_id = categories.id
            WHERE products.is_top_selling = 1
            ORDER BY COALESCE(products.top_selling_order, 2147483647) ASC,
                     products.id ASC
            LIMIT 24
        `).all().map(attachImagesArray);

        res.status(200).json({
            success: true,
            products
        });

    } catch (error) {
        console.error('Get top selling products error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch top selling products.'
        });
    }
};


module.exports = {
    getAllProducts,
    getProductById,
    getTopSellingProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    parsePositiveId,
    validateProductImage,
    validateProductVideo,
    validateProductGallery,
    hasGalleryColumns,
    hasVideoColumn,
    hasTopSellingColumns,
    validateTopSellingFlags,
    attachImagesArray
};
