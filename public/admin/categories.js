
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

            return `
                <div class="card" style="margin-bottom:20px;">

                    <h3>${escapeHTML(category.name)}</h3>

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

        const categoryData = {
            name,
            description
        };

        try {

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

}


// Cancel editing
document.getElementById('cancel-edit')
    ?.addEventListener('click', resetForm);


// Initialize
document.addEventListener('DOMContentLoaded', async function () {

    if (!requireAdmin()) return;

    await loadCategories();

});
