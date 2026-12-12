/* ========================================
   ShopEasy - Seller Dashboard
======================================== */

let sellerEditingId = null;

function showSellerMessage(message, type = 'success') {
    const box = document.getElementById('seller-message');
    if (!box) return;
    const cls = type === 'error' ? 'error' : 'success';
    box.innerHTML = `<div class="alert alert-${cls}">${escapeHTML(message)}</div>`;
}

async function initSellerPortal() {
    if (!requireSeller()) return;

    const banner = document.getElementById('seller-status-banner');
    const content = document.getElementById('seller-content');

    try {
        const profile = await apiRequest('/auth/profile');
        const user = profile.user;

        if (!user || user.account_status !== 'active') {
            if (banner) {
                banner.innerHTML = `
                    <div class="alert alert-error">
                        Your seller account (<strong>${escapeHTML(user?.store_name || user?.name || '')}</strong>)
                        is currently <strong>${escapeHTML(user?.account_status || 'pending')}</strong>.
                        Super Admin approval is required before you can list products or view seller orders.
                    </div>
                `;
            }
            if (content) content.style.display = 'none';
            return;
        }

        if (banner) {
            banner.innerHTML = `
                <div class="alert alert-success">
                    Store: <strong>${escapeHTML(user.store_name || user.name)}</strong> — Active Seller Account
                </div>
            `;
        }
        if (content) content.style.display = 'block';

        await Promise.all([
            loadSellerCategories(),
            loadSellerDashboard(),
            loadSellerProducts(),
            loadSellerOrders()
        ]);
    } catch (error) {
        showSellerMessage(error.message, 'error');
    }
}

async function loadSellerCategories() {
    const select = document.getElementById('seller-product-category');
    if (!select) return;
    const res = await apiRequest('/categories');
    const categories = res.categories || [];
    select.innerHTML = `
        <option value="">Select Category</option>
        ${categories.map(c => `<option value="${Number(c.id)}">${escapeHTML(c.name)}</option>`).join('')}
    `;
}

async function loadSellerDashboard() {
    const res = await apiRequest('/seller/dashboard');
    const stats = res.statistics || {};

    document.getElementById('seller-total-products').textContent = Number(stats.totalProducts) || 0;
    document.getElementById('seller-total-stock').textContent = Number(stats.totalStock) || 0;
    document.getElementById('seller-stock-alerts').textContent =
        `${Number(stats.outOfStock) || 0} / ${Number(stats.lowStock) || 0}`;
    document.getElementById('seller-total-orders').textContent = Number(stats.totalOrders) || 0;
    document.getElementById('seller-sales').textContent = formatPrice(stats.nonCancelledOrderValue);
}

async function loadSellerProducts() {
    const list = document.getElementById('seller-products-list');
    if (!list) return;

    const res = await apiRequest('/seller/products');
    const products = res.products || [];

    if (!products.length) {
        list.innerHTML = '<div class="card"><p>You have not added any products yet.</p></div>';
        return;
    }

    list.innerHTML = products.map(p => {
        const stock = Number(p.stock) || 0;
        const isOutOfStock = stock <= 0;
        const isLowStock = stock > 0 && stock < 5;
        const highlightClass = isOutOfStock
            ? 'card-out-of-stock'
            : isLowStock
                ? 'card-low-stock'
                : '';
        const badge = isOutOfStock
            ? '<span class="stock-badge stock-out">Out of Stock</span>'
            : isLowStock
                ? '<span class="stock-badge stock-low">Low Stock</span>'
                : '';

        return `
        <div class="card ${highlightClass}" style="margin-bottom:16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <h3 style="margin-bottom:0;">${escapeHTML(p.name)}</h3>
                ${badge}
            </div>
            <p style="margin-top:8px;"><strong>Category:</strong> ${escapeHTML(p.category_name || 'General')}</p>
            <p><strong>Price:</strong> ${formatPrice(p.price)} | <strong>Stock:</strong> ${stock}</p>
            <p style="margin:8px 0;">${escapeHTML(p.description || '')}</p>
            <button type="button" class="btn" onclick="editSellerProduct(${Number(p.id)})">Edit</button>
            <button type="button" class="btn btn-danger" style="margin-left:8px;" onclick="deleteSellerProduct(${Number(p.id)})">Delete</button>
        </div>
    `;
    }).join('');
}

async function loadSellerOrders() {
    const tbody = document.getElementById('seller-orders-body');
    if (!tbody) return;

    const res = await apiRequest('/seller/orders');
    const orders = res.orders || [];

    if (!orders.length) {
        tbody.innerHTML = '<tr><td colspan="7">No orders for your products yet.</td></tr>';
        return;
    }

    tbody.innerHTML = orders.map(o => `
        <tr>
            <td>#${Number(o.id)}</td>
            <td>${escapeHTML(o.customer_name)}<br><small>${escapeHTML(o.customer_email)}</small></td>
            <td>${(o.items || []).map(i => `${escapeHTML(i.product_name)} × ${Number(i.quantity)}`).join('<br>')}</td>
            <td>${formatPrice(o.seller_subtotal)}</td>
            <td>${escapeHTML(o.payment_method)}<br><small>${escapeHTML(formatPaymentStatus(o.payment_status))}</small></td>
            <td><strong>${escapeHTML(o.status)}</strong></td>
            <td>${escapeHTML(formatOrderDate(o.created_at))}</td>
        </tr>
    `).join('');
}

document.getElementById('seller-product-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
        category_id: Number(document.getElementById('seller-product-category').value),
        name: document.getElementById('seller-product-name').value.trim(),
        description: document.getElementById('seller-product-description').value.trim(),
        price: Number(document.getElementById('seller-product-price').value),
        stock: Number(document.getElementById('seller-product-stock').value),
        image: document.getElementById('seller-product-image').value.trim() || null
    };

    try {
        let res;
        if (sellerEditingId !== null) {
            res = await apiRequest(`/seller/products/${sellerEditingId}`, {
                method: 'PUT',
                body: JSON.stringify(payload)
            });
        } else {
            res = await apiRequest('/seller/products', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
        }

        showSellerMessage(res.message || 'Product saved.');
        resetSellerForm();
        await Promise.all([loadSellerDashboard(), loadSellerProducts()]);
    } catch (error) {
        showSellerMessage(error.message, 'error');
    }
});

async function editSellerProduct(productId) {
    try {
        const res = await apiRequest('/seller/products');
        const product = (res.products || []).find(p => Number(p.id) === Number(productId));
        if (!product) throw new Error('Product not found.');

        sellerEditingId = Number(product.id);
        document.getElementById('seller-product-name').value = product.name;
        document.getElementById('seller-product-description').value = product.description || '';
        document.getElementById('seller-product-category').value = product.category_id || '';
        document.getElementById('seller-product-price').value = product.price;
        document.getElementById('seller-product-stock').value = product.stock;
        document.getElementById('seller-product-image').value = product.image || '';

        document.getElementById('seller-form-title').textContent = 'Edit Product';
        document.getElementById('seller-submit-btn').textContent = 'Update Product';
        document.getElementById('seller-cancel-edit').style.display = 'inline-flex';
        document.getElementById('seller-product-form').scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
        showSellerMessage(error.message, 'error');
    }
}

async function deleteSellerProduct(productId) {
    if (!confirm(`Are you sure you want to delete Product #${productId}?`)) return;
    try {
        const res = await apiRequest(`/seller/products/${Number(productId)}`, { method: 'DELETE' });
        showSellerMessage(res.message || 'Product deleted.');
        await Promise.all([loadSellerDashboard(), loadSellerProducts()]);
    } catch (error) {
        showSellerMessage(error.message, 'error');
    }
}

function resetSellerForm() {
    sellerEditingId = null;
    document.getElementById('seller-product-form')?.reset();
    document.getElementById('seller-form-title').textContent = 'Add New Product';
    document.getElementById('seller-submit-btn').textContent = 'Add Product';
    document.getElementById('seller-cancel-edit').style.display = 'none';
}

document.getElementById('seller-cancel-edit')?.addEventListener('click', resetSellerForm);
document.addEventListener('DOMContentLoaded', initSellerPortal);
