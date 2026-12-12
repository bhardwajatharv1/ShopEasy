
/* ========================================
   ShopEasy - Admin Product Management
======================================== */

const productForm = document.getElementById('product-form');
const productsList = document.getElementById('products-list');
const pageMessage = document.getElementById('page-message');

let editingProductId = null;


// Load categories into dropdown
async function loadCategories() {
    try {
        const response = await apiRequest('/categories');

        const categories = response.categories || [];

        const dropdown = document.getElementById('category_id');

        dropdown.innerHTML = `
            <option value="">Select Category</option>
            ${categories.map(category => `
                <option value="${Number(category.id)}">
                    ${escapeHTML(category.name)}
                </option>
            `).join('')}
        `;

    } catch (error) {
        pageMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Load all products
async function loadProducts() {
    try {
        const response = await apiRequest('/products?limit=100');
        const products = response.products || [];

        if (!products.length) {
            productsList.innerHTML = `
                <div class="card">
                    <p>No products found.</p>
                </div>
            `;
            return;
        }

        productsList.innerHTML = products.map(product => {
            const stock = Number(product.stock) || 0;
            const isOutOfStock = stock <= 0;
            const isLowStock = stock > 0 && stock < 5;
            const cardHighlightClass = isOutOfStock
                ? 'card-out-of-stock'
                : isLowStock
                    ? 'card-low-stock'
                    : '';
            const stockBadge = isOutOfStock
                ? '<span class="stock-badge stock-out">Out of Stock</span>'
                : isLowStock
                    ? '<span class="stock-badge stock-low">Low Stock</span>'
                    : '';

            return `
            <div class="card ${cardHighlightClass}" style="margin-bottom:20px;">

                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                    <h3 style="margin-bottom:0;">${escapeHTML(product.name)}</h3>
                    ${stockBadge}
                </div>

                <p style="margin-top:8px;">
                    <strong>ID:</strong> ${Number(product.id)}
                </p>

                <p>
                    <strong>Category:</strong>
                    ${escapeHTML(product.category_name || 'Uncategorised')}
                </p>

                <p>
                    <strong>Price:</strong>
                    ${formatPrice(product.price)}
                </p>

                <p>
                    <strong>Stock:</strong>
                    ${stock}
                </p>

                <p>
                    ${escapeHTML(product.description)}
                </p>

                <button
                    class="btn"
                    onclick="editProduct(${Number(product.id)})">
                    Edit
                </button>

                <button
                    class="btn"
                    style="background:#dc3545;margin-left:8px;"
                    onclick="deleteProduct(${Number(product.id)})">
                    Delete
                </button>

            </div>
        `;
        }).join('');

    } catch (error) {
        productsList.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Add or update product
productForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    const category_id = Number(
        document.getElementById('category_id').value
    );

    const name = document.getElementById('name').value.trim();

    const description = document.getElementById('description').value.trim();

    const price = Number(
        document.getElementById('price').value
    );

    const stock = Number(
        document.getElementById('stock').value
    );

    const image = document.getElementById('image').value.trim();

    if (
        !category_id ||
        !name ||
        !description ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(stock) ||
        stock < 0
    ) {
        alert('Please enter valid product details.');
        return;
    }

    const productData = {
        category_id,
        name,
        description,
        price,
        stock,
        image: image || null
    };

    try {
        let response;

        if (editingProductId !== null) {

            response = await apiRequest(
                `/admin/products/${editingProductId}`,
                {
                    method: 'PUT',
                    body: JSON.stringify(productData)
                }
            );

        } else {

            response = await apiRequest('/admin/products', {
                method: 'POST',
                body: JSON.stringify(productData)
            });

        }

        pageMessage.innerHTML = `
            <div class="alert alert-success">
                ${escapeHTML(response.message)}
            </div>
        `;

        resetForm();
        await loadProducts();

    } catch (error) {
        pageMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
});


// Edit product
async function editProduct(productId) {
    try {
        const response = await apiRequest(`/products/${productId}`);
        const product = response.product;

        editingProductId = Number(productId);

        document.getElementById('name').value = product.name;
        document.getElementById('description').value = product.description;
        document.getElementById('price').value = product.price;
        document.getElementById('stock').value = product.stock;
        document.getElementById('image').value = product.image || '';

        // Find category ID from the category list
        const categoriesResponse = await apiRequest('/categories');
        const categories = categoriesResponse.categories || [];

        const matchingCategory = categories.find(
            category => category.name === product.category_name
        );

        document.getElementById('category_id').value =
            matchingCategory ? matchingCategory.id : '';

        document.getElementById('form-title').textContent = 'Edit Product';

        document.getElementById('submit-button').textContent =
            'Update Product';

        document.getElementById('cancel-edit').style.display =
            'inline-block';

        document.getElementById('product-form').scrollIntoView({
            behavior: 'smooth'
        });

    } catch (error) {
        alert(error.message);
    }
}


// Delete product
async function deleteProduct(productId) {

    const confirmed = confirm(
        `Are you sure you want to delete Product #${productId}?`
    );

    if (!confirmed) return;

    try {
        const response = await apiRequest(
            `/admin/products/${productId}`,
            {
                method: 'DELETE'
            }
        );

        pageMessage.innerHTML = `
            <div class="alert alert-success">
                ${escapeHTML(response.message)}
            </div>
        `;

        await loadProducts();

    } catch (error) {
        pageMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Reset form
function resetForm() {
    productForm.reset();

    editingProductId = null;

    document.getElementById('form-title').textContent =
        'Add New Product';

    document.getElementById('submit-button').textContent =
        'Add Product';

    document.getElementById('cancel-edit').style.display =
        'none';
}


// Cancel editing
document.getElementById('cancel-edit').addEventListener('click', resetForm);


// Initialize
document.addEventListener('DOMContentLoaded', async function () {

    if (!requireAdmin()) return;

    await loadCategories();
    await loadProducts();

});
