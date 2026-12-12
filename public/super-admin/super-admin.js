/* ========================================
   ShopEasy - Super Admin Control Center
======================================== */

function showSuperAdminMessage(message, type = 'success') {
    const box = document.getElementById('super-admin-message');
    if (!box) return;
    box.innerHTML = `<div class="alert alert-${type === 'error' ? 'error' : 'success'}">${escapeHTML(message)}</div>`;
}

function setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.sa-tab-panel').forEach(p => { p.style.display = 'none'; });
            btn.classList.add('active');
            const target = document.getElementById(`tab-${btn.getAttribute('data-tab')}`);
            if (target) target.style.display = 'block';
        });
    });
}

async function loadSuperAdminDashboard() {
    const res = await apiRequest('/super-admin/dashboard');
    const s = res.statistics || {};

    document.getElementById('sa-total-users').textContent = Number(s.totalUsers) || 0;
    document.getElementById('sa-pending-sellers').textContent = Number(s.pendingSellers) || 0;
    document.getElementById('sa-total-sellers').textContent = Number(s.totalSellers) || 0;
    document.getElementById('sa-catalog').textContent = `${Number(s.totalProducts) || 0} / ${Number(s.totalCategories) || 0}`;
    document.getElementById('sa-total-orders').textContent = Number(s.totalOrders) || 0;
    document.getElementById('sa-order-value').textContent = formatPrice(s.nonCancelledOrderValue);
    document.getElementById('sa-paid-online').textContent = formatPrice(s.paidOnlineValue);
    document.getElementById('sa-total-reviews').textContent = Number(s.totalReviews) || 0;
}

async function loadSuperAdminUsers() {
    const role = document.getElementById('sa-role-filter')?.value || '';
    const status = document.getElementById('sa-status-filter')?.value || '';
    const params = new URLSearchParams();
    if (role) params.set('role', role);
    if (status) params.set('status', status);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await apiRequest(`/super-admin/users${qs}`);
    const users = res.users || [];
    const tbody = document.getElementById('sa-users-body');

    if (!users.length) {
        tbody.innerHTML = '<tr><td colspan="7">No matching accounts found.</td></tr>';
        return;
    }

    tbody.innerHTML = users.map(u => {
        const uid = Number(u.id);
        const statusClass = `status-${escapeHTML(u.account_status)}`;
        let actions = '';

        if (u.role === 'seller') {
            if (u.account_status === 'pending') {
                actions += `<button class="btn" onclick="setSellerStatus(${uid}, 'active')">Approve</button> `;
                actions += `<button class="btn btn-danger" onclick="setSellerStatus(${uid}, 'rejected')">Reject</button>`;
            } else if (u.account_status === 'active') {
                actions += `<button class="btn btn-danger" onclick="setSellerStatus(${uid}, 'suspended')">Suspend</button>`;
            } else {
                actions += `<button class="btn" onclick="setSellerStatus(${uid}, 'active')">Reactivate</button>`;
            }
        } else if (u.role !== 'super_admin') {
            if (u.account_status === 'active') {
                actions += `<button class="btn btn-danger" onclick="setUserStatus(${uid}, 'suspended')">Suspend</button> `;
            } else {
                actions += `<button class="btn" onclick="setUserStatus(${uid}, 'active')">Reactivate</button> `;
            }
            const nextRole = u.role === 'customer' ? 'admin' : 'customer';
            actions += `<button class="btn btn-outline" onclick="setUserRole(${uid}, '${nextRole}')">Make ${nextRole}</button>`;
        } else {
            actions = 'Protected';
        }

        return `
            <tr>
                <td>#${uid}</td>
                <td>${escapeHTML(u.name)}${u.store_name ? `<br><small>Store: ${escapeHTML(u.store_name)}</small>` : ''}</td>
                <td>${escapeHTML(u.email)}</td>
                <td><strong>${escapeHTML(u.role)}</strong></td>
                <td><span class="status-badge ${statusClass}">${escapeHTML(u.account_status)}</span></td>
                <td>${escapeHTML(formatOrderDate(u.created_at))}</td>
                <td>${actions}</td>
            </tr>
        `;
    }).join('');
}

async function setSellerStatus(userId, account_status) {
    if (!confirm(`Change seller #${userId} status to "${account_status}"?`)) return;
    try {
        const res = await apiRequest(`/super-admin/sellers/${Number(userId)}/status`, {
            method: 'PUT',
            body: JSON.stringify({ account_status })
        });
        showSuperAdminMessage(res.message);
        await Promise.all([loadSuperAdminDashboard(), loadSuperAdminUsers()]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
}

async function setUserStatus(userId, account_status) {
    if (!confirm(`Change account #${userId} status to "${account_status}"?`)) return;
    try {
        const res = await apiRequest(`/super-admin/users/${Number(userId)}/status`, {
            method: 'PUT',
            body: JSON.stringify({ account_status })
        });
        showSuperAdminMessage(res.message);
        await Promise.all([loadSuperAdminDashboard(), loadSuperAdminUsers()]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
}

async function setUserRole(userId, role) {
    if (!confirm(`Change user #${userId} role to "${role}"?`)) return;
    try {
        const res = await apiRequest(`/super-admin/users/${Number(userId)}/role`, {
            method: 'PUT',
            body: JSON.stringify({ role })
        });
        showSuperAdminMessage(res.message);
        await Promise.all([loadSuperAdminDashboard(), loadSuperAdminUsers()]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
}

async function loadSuperAdminOrders() {
    const res = await apiRequest('/super-admin/orders');
    const orders = res.orders || [];
    const tbody = document.getElementById('sa-orders-body');

    if (!orders.length) {
        tbody.innerHTML = '<tr><td colspan="7">No orders found.</td></tr>';
        return;
    }

    tbody.innerHTML = orders.map(o => `
        <tr>
            <td>#${Number(o.id)}</td>
            <td>${escapeHTML(o.customer_name)}<br><small>${escapeHTML(o.customer_email)}</small></td>
            <td>${formatPrice(o.total_amount)}</td>
            <td>${escapeHTML(o.payment_method)}<br><small>${escapeHTML(formatPaymentStatus(o.payment_status))}</small></td>
            <td><strong>${escapeHTML(o.status)}</strong></td>
            <td>${escapeHTML(formatOrderDate(o.created_at))}</td>
            <td><a href="/admin/order-details.html?id=${Number(o.id)}" class="btn">View</a></td>
        </tr>
    `).join('');
}

async function loadSuperAdminProducts() {
    const res = await apiRequest('/super-admin/products');
    const products = res.products || [];
    const tbody = document.getElementById('sa-products-body');

    if (!products.length) {
        tbody.innerHTML = '<tr><td colspan="6">No products found.</td></tr>';
        return;
    }

    tbody.innerHTML = products.map(p => `
        <tr>
            <td>#${Number(p.id)}</td>
            <td>${escapeHTML(p.name)}</td>
            <td>${escapeHTML(p.category_name || 'General')}</td>
            <td>${escapeHTML(p.store_name || p.seller_name || 'ShopEasy Direct')}</td>
            <td>${formatPrice(p.price)}</td>
            <td>${Number(p.stock)}</td>
        </tr>
    `).join('');
}

async function loadSuperAdminCategories() {
    const res = await apiRequest('/categories');
    const categories = res.categories || [];
    const container = document.getElementById('sa-categories-list');

    if (!categories.length) {
        container.innerHTML = '<div class="card"><p>No categories found.</p></div>';
        return;
    }

    container.innerHTML = categories.map(c => `
        <div class="card" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap;">
            <div>
                <h3>${escapeHTML(c.name)}</h3>
                <p>${escapeHTML(c.description || '')}</p>
                <small>Products: ${Number(c.product_count) || 0} | Stock: ${Number(c.total_stock) || 0}</small>
            </div>
            <button type="button" class="btn btn-danger" onclick="deleteSuperAdminCategory(${Number(c.id)})">Delete</button>
        </div>
    `).join('');
}

async function deleteSuperAdminCategory(categoryId) {
    if (!confirm(`Delete category #${categoryId}?`)) return;
    try {
        const res = await apiRequest(`/super-admin/categories/${Number(categoryId)}`, { method: 'DELETE' });
        showSuperAdminMessage(res.message);
        await Promise.all([loadSuperAdminDashboard(), loadSuperAdminCategories()]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
}

async function loadSuperAdminReviews() {
    const res = await apiRequest('/super-admin/reviews');
    const reviews = res.reviews || [];
    const tbody = document.getElementById('sa-reviews-body');

    if (!reviews.length) {
        tbody.innerHTML = '<tr><td colspan="7">No reviews found.</td></tr>';
        return;
    }

    tbody.innerHTML = reviews.map(r => `
        <tr>
            <td>#${Number(r.id)}</td>
            <td>${escapeHTML(r.product_name)}</td>
            <td>${escapeHTML(r.reviewer_name)}<br><small>${escapeHTML(r.reviewer_email)}</small></td>
            <td>${Number(r.rating)} / 5</td>
            <td>${escapeHTML(r.comment)}</td>
            <td>${escapeHTML(formatOrderDate(r.created_at))}</td>
            <td><button type="button" class="btn btn-danger" onclick="moderateDeleteReview(${Number(r.id)})">Remove</button></td>
        </tr>
    `).join('');
}

async function moderateDeleteReview(reviewId) {
    if (!confirm(`Remove review #${reviewId}?`)) return;
    try {
        const res = await apiRequest(`/super-admin/reviews/${Number(reviewId)}`, { method: 'DELETE' });
        showSuperAdminMessage(res.message);
        await Promise.all([loadSuperAdminDashboard(), loadSuperAdminReviews()]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
}

document.getElementById('sa-category-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const res = await apiRequest('/super-admin/categories', {
            method: 'POST',
            body: JSON.stringify({
                name: document.getElementById('sa-cat-name').value.trim(),
                description: document.getElementById('sa-cat-desc').value.trim()
            })
        });
        showSuperAdminMessage(res.message);
        e.target.reset();
        await Promise.all([loadSuperAdminDashboard(), loadSuperAdminCategories()]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
});

document.getElementById('sa-filter-users-btn')?.addEventListener('click', loadSuperAdminUsers);

document.addEventListener('DOMContentLoaded', async () => {
    if (!requireSuperAdmin()) return;
    setupTabs();

    try {
        await Promise.all([
            loadSuperAdminDashboard(),
            loadSuperAdminUsers(),
            loadSuperAdminOrders(),
            loadSuperAdminProducts(),
            loadSuperAdminCategories(),
            loadSuperAdminReviews()
        ]);
    } catch (error) {
        showSuperAdminMessage(error.message, 'error');
    }
});
