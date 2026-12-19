
/* ========================================
   ShopEasy - Admin Category Management
======================================== */

const categoryForm = document.getElementById('category-form');
const categoriesList = document.getElementById('categories-list');
const pageMessage = document.getElementById('page-message');

let editingCategoryId = null;


// Validate category IDs
function isValidCategoryId(categoryId) {
    return Number.isInteger(Number(categoryId)) &&
        Number(categoryId) > 0;
}


// Display message
function showMessage(message, type = 'success') {

    if (!pageMessage) return;

    const allowedTypes = ['success', 'error'];
    const messageType = allowedTypes.includes(type) ? type : 'error';

    pageMessage.innerHTML = `
        <div class="alert alert-${messageType}">
            ${escapeHTML(message)}
        </div>
    `;
}


const MAX_CATEGORY_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_CAT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_CAT_EXT = /\.(jpe?g|png|webp)$/i;
let selectedCategoryFile = null;
let categoryPreviewObjectUrl = null;

function clearCategoryObjectPreview() {
    if (categoryPreviewObjectUrl) {
        URL.revokeObjectURL(categoryPreviewObjectUrl);
        categoryPreviewObjectUrl = null;
    }
}

function updateCategoryImagePreview() {
    const input = document.getElementById('image');
    const preview = document.getElementById('preview-category-image');
    const filenameEl = document.getElementById('filename-category-image');
    if (!input || !preview) return;

    if (selectedCategoryFile) {
        clearCategoryObjectPreview();
        categoryPreviewObjectUrl = URL.createObjectURL(selectedCategoryFile);
        preview.src = categoryPreviewObjectUrl;
        preview.style.display = 'block';
        if (filenameEl) filenameEl.textContent = `Selected: ${selectedCategoryFile.name}`;
        return;
    }

    clearCategoryObjectPreview();
    if (filenameEl) filenameEl.textContent = '';
    const url = safeImageURL(input.value.trim());
    if (url) {
        preview.src = url;
        preview.style.display = 'block';
    } else {
        preview.removeAttribute('src');
        preview.style.display = 'none';
    }
}

document.getElementById('image')?.addEventListener('input', () => {
    selectedCategoryFile = null;
    updateCategoryImagePreview();
});
document.getElementById('browse-category-image')?.addEventListener('click', () => {
    document.getElementById('file-category-image')?.click();
});
document.getElementById('file-category-image')?.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!ALLOWED_CAT_TYPES.has(file.type) || !ALLOWED_CAT_EXT.test(file.name)) {
        alert('Only JPG, JPEG, PNG, and WebP images are allowed.');
        event.target.value = '';
        return;
    }
    if (file.size > MAX_CATEGORY_IMAGE_BYTES) {
        alert('Category image must be 5 MB or smaller.');
        event.target.value = '';
        return;
    }
    selectedCategoryFile = file;
    updateCategoryImagePreview();
});
document.getElementById('preview-category-image')?.addEventListener('error', (event) => {
    event.target.style.display = 'none';
});
document.getElementById('clear-category-image')?.addEventListener('click', () => {
    const input = document.getElementById('image');
    const fileInput = document.getElementById('file-category-image');
    selectedCategoryFile = null;
    if (fileInput) fileInput.value = '';
    if (input) input.value = '';
    updateCategoryImagePreview();
});

// Load all categories
async function loadCategories() {

    if (!categoriesList) return;

    try {

        const response = await apiRequest('/categories');
        const categories = response.categories || [];

        if (!categories.length) {

            categoriesList.innerHTML = `
                <div class="card">
                    <p>No categories found.</p>
                </div>
            `;

            return;
        }

        categoriesList.innerHTML = categories.map(category => {

            const categoryId = Number(category.id);
            const productCount = Math.max(
                0,
                Number(category.product_count) || 0
            );

            const totalStock = Math.max(
                0,
                Number(category.total_stock) || 0
            );

            const thumbUrl = safeImageURL(category.image);

            return `
                <div class="card" style="margin-bottom:20px;">

                    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
                        ${thumbUrl ? `<img src="${escapeHTML(thumbUrl)}" alt="${escapeHTML(category.name)}" class="admin-list-thumb" onerror="this.style.display='none'">` : ''}
                        <h3 style="margin-bottom:0;">${escapeHTML(category.name)}</h3>
                    </div>

                    <p>
                        <strong>ID:</strong> ${categoryId}
                    </p>

                    <p>
                        ${escapeHTML(category.description || '')}
                    </p>

                    <div style="
                        display:flex;
                        flex-wrap:wrap;
                        gap:15px;
                        margin:15px 0;
                    ">

                        <div style="
                            background:#EAF2F8;
                            padding:12px 18px;
                            border-radius:8px;
                        ">
                            <strong>Products</strong>
                            <h2 style="margin:5px 0;color:#06233F;">
                                ${productCount}
                            </h2>
                        </div>

                        <div style="
                            background:#E6F7F5;
                            padding:12px 18px;
                            border-radius:8px;
                        ">
                            <strong>Total Stock</strong>
                            <h2 style="margin:5px 0;color:#0B8F8F;">
                                ${totalStock}
                            </h2>
                            <small>Units available</small>
                        </div>

                    </div>

                    <button
                        class="btn"
                        onclick="editCategory(${categoryId})"
                        ${!isValidCategoryId(categoryId) ? 'disabled' : ''}>
                        Edit
                    </button>

                    <button
                        class="btn"
                        style="background:#dc3545;margin-left:8px;"
                        onclick="deleteCategory(${categoryId})"
                        ${!isValidCategoryId(categoryId) ? 'disabled' : ''}>
                        Delete
                    </button>

                </div>
            `;

        }).join('');

    } catch (error) {

        categoriesList.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;

    }

}


// Add or update category
if (categoryForm) {

    categoryForm.addEventListener('submit', async function (event) {

        event.preventDefault();

        const name = document.getElementById('name').value.trim();

        const description =
            document.getElementById('description').value.trim();

        const image = document.getElementById('image')?.value.trim() || '';

        if (!name || !description) {
            alert('Please enter category name and description.');
            return;
        }

        if (
            editingCategoryId !== null &&
            !isValidCategoryId(editingCategoryId)
        ) {
            alert('Invalid category ID.');
            return;
        }

        try {
            let finalImage = image || null;
            if (selectedCategoryFile) {
                const formData = new FormData();
                formData.append('image', selectedCategoryFile);
                const uploadRes = await apiRequest('/admin/uploads/categories', {
                    method: 'POST',
                    body: formData
                });
                finalImage = uploadRes.image || null;
            }

            const categoryData = {
                name,
                description,
                image: finalImage
            };

            let response;

            if (editingCategoryId !== null) {

                response = await apiRequest(
                    `/admin/categories/${Number(editingCategoryId)}`,
                    {
                        method: 'PUT',
                        body: JSON.stringify(categoryData)
                    }
                );

            } else {

                response = await apiRequest('/admin/categories', {
                    method: 'POST',
                    body: JSON.stringify(categoryData)
                });

            }

            showMessage(
                response.message || 'Category saved successfully.'
            );

            resetForm();
            await loadCategories();

        } catch (error) {

            showMessage(error.message, 'error');

        }

    });

}


// Edit category
async function editCategory(categoryId) {

    if (!isValidCategoryId(categoryId)) {
        alert('Invalid category ID.');
        return;
    }

    try {

        const response = await apiRequest(
            `/categories/${Number(categoryId)}`
        );

        const category = response.category;

        if (!category) {
            throw new Error('Category not found.');
        }

        editingCategoryId = Number(categoryId);

        document.getElementById('name').value =
            category.name || '';

        document.getElementById('description').value =
            category.description || '';

        const imageInput = document.getElementById('image');
        const fileInput = document.getElementById('file-category-image');
        selectedCategoryFile = null;
        if (fileInput) fileInput.value = '';
        if (imageInput) {
            imageInput.value = category.image || '';
            updateCategoryImagePreview();
        }

        document.getElementById('form-title').textContent =
            'Edit Category';

        document.getElementById('submit-button').textContent =
            'Update Category';

        document.getElementById('cancel-edit').style.display =
            'inline-block';

        categoryForm.scrollIntoView({
            behavior: 'smooth'
        });

    } catch (error) {

        showMessage(error.message, 'error');

    }

}


// Delete category
async function deleteCategory(categoryId) {

    if (!isValidCategoryId(categoryId)) {
        alert('Invalid category ID.');
        return;
    }

    const confirmed = confirm(
        `Are you sure you want to delete Category #${categoryId}?`
    );

    if (!confirmed) return;

    try {

        const response = await apiRequest(
            `/admin/categories/${Number(categoryId)}`,
            {
                method: 'DELETE'
            }
        );

        showMessage(
            response.message || 'Category deleted successfully.'
        );

        await loadCategories();

    } catch (error) {

        showMessage(error.message, 'error');

    }

}


// Reset form
function resetForm() {

    if (!categoryForm) return;

    categoryForm.reset();

    editingCategoryId = null;

    document.getElementById('form-title').textContent =
        'Add New Category';

    document.getElementById('submit-button').textContent =
        'Add Category';

    document.getElementById('cancel-edit').style.display =
        'none';

    selectedCategoryFile = null;
    const fileInput = document.getElementById('file-category-image');
    if (fileInput) fileInput.value = '';
    updateCategoryImagePreview();
}


// Cancel editing
document.getElementById('cancel-edit')
    ?.addEventListener('click', resetForm);


// Initialize
document.addEventListener('DOMContentLoaded', async function () {

    if (!requireAdmin()) return;

    await loadCategories();

});
