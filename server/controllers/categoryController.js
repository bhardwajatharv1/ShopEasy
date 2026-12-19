
const db = require('../db');
const { validateProductImage } = require('./productController');
const { safeRemoveUploadedFile } = require('../utils/uploadCleanup');

function hasCategoryImageColumn() {
    return db.prepare('PRAGMA table_info(categories)').all().some((c) => c.name === 'image');
}

// Get all categories
const getAllCategories = (req, res) => {
    try {
        const imageSelect = hasCategoryImageColumn() ? 'categories.image,' : '';

        const categories = db.prepare(`
            SELECT
                categories.id,
                categories.name,
                categories.description,
                ${imageSelect}
                COUNT(products.id) AS product_count,
                COALESCE(SUM(products.stock), 0) AS total_stock
            FROM categories
            LEFT JOIN products
                ON categories.id = products.category_id
            GROUP BY categories.id
            ORDER BY categories.id ASC
        `).all().map((c) => ({ ...c, image: c.image || null }));

        res.status(200).json({
            success: true,
            count: categories.length,
            categories
        });

    } catch (error) {
        console.error('Get categories error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch categories.'
        });
    }
};


// Get a single category by ID
const getCategoryById = (req, res) => {
    try {
        const categoryId = Number(req.params.id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID.'
            });
        }

        const imageSelect = hasCategoryImageColumn() ? 'categories.image,' : '';

        const category = db.prepare(`
            SELECT
                categories.id,
                categories.name,
                categories.description,
                ${imageSelect}
                COUNT(products.id) AS product_count,
                COALESCE(SUM(products.stock), 0) AS total_stock
            FROM categories
            LEFT JOIN products
                ON categories.id = products.category_id
            WHERE categories.id = ?
            GROUP BY categories.id
        `).get(categoryId);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        res.status(200).json({
            success: true,
            category: { ...category, image: category.image || null }
        });

    } catch (error) {
        console.error('Get category error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to fetch category.'
        });
    }
};


// Create category (Admin)
const createCategory = (req, res) => {
    try {
        const { name, description, image } = req.body;

        if (
            typeof name !== 'string' ||
            !name.trim() ||
            typeof description !== 'string' ||
            !description.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Category name and description are required.'
            });
        }

        const imageCheck = validateProductImage(image);
        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: imageCheck.message
            });
        }

        const existingCategory = db.prepare(`
            SELECT id FROM categories
            WHERE LOWER(name) = LOWER(?)
        `).get(name.trim());

        if (existingCategory) {
            return res.status(409).json({
                success: false,
                message: 'Category already exists.'
            });
        }

        const result = hasCategoryImageColumn()
            ? db.prepare(`
                INSERT INTO categories (name, description, image)
                VALUES (?, ?, ?)
            `).run(name.trim(), description.trim(), imageCheck.value)
            : db.prepare(`
                INSERT INTO categories (name, description)
                VALUES (?, ?)
            `).run(name.trim(), description.trim());

        const category = db.prepare(`
            SELECT * FROM categories WHERE id = ?
        `).get(result.lastInsertRowid);

        res.status(201).json({
            success: true,
            message: 'Category created successfully.',
            category: { ...category, image: category.image || null }
        });

    } catch (error) {
        console.error('Create category error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to create category.'
        });
    }
};


// Update category (Admin)
const updateCategory = (req, res) => {
    try {
        const categoryId = Number(req.params.id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID.'
            });
        }

        const { name, description, image } = req.body;

        if (
            typeof name !== 'string' ||
            !name.trim() ||
            typeof description !== 'string' ||
            !description.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Category name and description are required.'
            });
        }

        const imageCheck = validateProductImage(image);
        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: imageCheck.message
            });
        }

        const existingCategory = db.prepare(`
            SELECT * FROM categories WHERE id = ?
        `).get(categoryId);

        if (!existingCategory) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        const duplicateCategory = db.prepare(`
            SELECT id FROM categories
            WHERE LOWER(name) = LOWER(?) AND id != ?
        `).get(name.trim(), categoryId);

        if (duplicateCategory) {
            return res.status(409).json({
                success: false,
                message: 'Another category already uses this name.'
            });
        }

        if (hasCategoryImageColumn()) {
            db.prepare(`
                UPDATE categories
                SET name = ?, description = ?, image = ?
                WHERE id = ?
            `).run(name.trim(), description.trim(), imageCheck.value, categoryId);
        } else {
            db.prepare(`
                UPDATE categories
                SET name = ?, description = ?
                WHERE id = ?
            `).run(name.trim(), description.trim(), categoryId);
        }

        const updatedCategory = db.prepare(`
            SELECT * FROM categories WHERE id = ?
        `).get(categoryId);

        if (existingCategory.image && existingCategory.image !== updatedCategory.image) {
            safeRemoveUploadedFile(db, existingCategory.image);
        }

        res.status(200).json({
            success: true,
            message: 'Category updated successfully.',
            category: { ...updatedCategory, image: updatedCategory.image || null }
        });

    } catch (error) {
        console.error('Update category error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to update category.'
        });
    }
};


// Delete category (Admin)
const deleteCategory = (req, res) => {
    try {
        const categoryId = Number(req.params.id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID.'
            });
        }

        const category = db.prepare(`
            SELECT * FROM categories WHERE id = ?
        `).get(categoryId);

        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        const hasProducts = db.prepare(`
            SELECT id FROM products
            WHERE category_id = ?
            LIMIT 1
        `).get(categoryId);

        if (hasProducts) {
            return res.status(409).json({
                success: false,
                message: 'Cannot delete a category that contains products. Move or delete its products first.'
            });
        }

        db.prepare(`
            DELETE FROM categories WHERE id = ?
        `).run(categoryId);

        if (category.image) {
            safeRemoveUploadedFile(db, category.image);
        }

        res.status(200).json({
            success: true,
            message: 'Category deleted successfully.'
        });

    } catch (error) {
        console.error('Delete category error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Unable to delete category.'
        });
    }
};


module.exports = {
    getAllCategories,
    getCategoryById,
    createCategory,
    updateCategory,
    deleteCategory
};
    