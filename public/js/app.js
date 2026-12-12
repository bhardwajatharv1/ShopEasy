
/* ========================================
   ShopEasy - Shared Frontend JavaScript
======================================== */

const API_BASE_URL = '/api';

/* Authentication helpers */

function getToken() {
    return localStorage.getItem('shopeasy_token');
}

function getUser() {
    const user = localStorage.getItem('shopeasy_user');

    try {
        return user ? JSON.parse(user) : null;
    } catch (error) {
        return null;
    }
}

function saveAuth(data) {
    if (!data || !data.token || !data.user) {
        throw new Error('Invalid login response from server.');
    }

    localStorage.setItem('shopeasy_token', data.token);
    localStorage.setItem('shopeasy_user', JSON.stringify(data.user));
}

function logout() {
    localStorage.removeItem('shopeasy_token');
    localStorage.removeItem('shopeasy_user');
    window.location.href = '/login.html';
}

/* API request helper */

async function apiRequest(endpoint, options = {}) {
    const headers = {
        ...(options.headers || {})
    };

    if (options.body !== undefined && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
    }

    const token = getToken();

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                data.message || `Request failed with status ${response.status}`
            );
        }

        return data;

    } catch (error) {
        console.error('ShopEasy API Error:', error);
        throw error;
    }
}

/* Currency formatting */

function formatPrice(price) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2
    }).format(Number(price) || 0);
}

/* Payment status display formatting */

function formatPaymentStatus(status) {
    if (!status) return 'Pending';
    if (status === 'Unknown') return 'Not Recorded';
    return String(status);
}

/* Date/time formatting (SQLite UTC -> Asia/Kolkata) */

function formatOrderDate(dateValue, options = {}) {
    if (!dateValue) return 'Not available';

    const { includeTime = true } = options;
    const raw = typeof dateValue === 'string' ? dateValue.trim() : dateValue;

    // SQLite CURRENT_TIMESTAMP returns "YYYY-MM-DD HH:MM:SS" in UTC without a timezone suffix.
    const normalizedValue =
        typeof raw === 'string' &&
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
            ? `${raw.replace(' ', 'T')}Z`
            : raw;

    const date = new Date(normalizedValue);

    if (Number.isNaN(date.getTime())) {
        return 'Not available';
    }

    const formatOptions = {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
    };

    if (includeTime) {
        formatOptions.hour = '2-digit';
        formatOptions.minute = '2-digit';
        formatOptions.hour12 = true;
    }

    return date.toLocaleString('en-IN', formatOptions);
}

/* HTML safety helper */

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

/* URL safety helper */

function safeImageURL(value) {
    if (typeof value !== 'string' || !value.trim()) {
        return '';
    }

    const imageDataPattern =
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/]+={0,2}$/i;

    if (imageDataPattern.test(value.trim())) {
        return value.trim();
    }

    try {
        const url = new URL(value.trim(), window.location.origin);

        if (!['http:', 'https:'].includes(url.protocol)) {
            return '';
        }

        return url.href;

    } catch (error) {
        return '';
    }
}

/* Authentication checks */

function requireLogin() {
    if (!getToken()) {
        window.location.href = '/login.html';
        return false;
    }

    return true;
}

function requireAdmin() {
    const user = getUser();

    if (!getToken() || !user || !['admin', 'super_admin'].includes(user.role)) {
        window.location.href = '/login.html';
        return false;
    }

    return true;
}

function requireSeller() {
    const user = getUser();

    if (!getToken() || !user || user.role !== 'seller') {
        window.location.href = '/login.html';
        return false;
    }

    return true;
}

function requireSuperAdmin() {
    const user = getUser();

    if (!getToken() || !user || user.role !== 'super_admin') {
        window.location.href = '/login.html';
        return false;
    }

    return true;
}

/* Navbar user information */

function updateNavbar() {
    const user = getUser();
    const authLinks = document.getElementById('auth-links');

    if (!authLinks) return;

    if (user) {
        authLinks.innerHTML = `
            <a href="/profile.html" title="View Profile"><span>Hi, ${escapeHTML(user.name)}</span></a>
            <a href="/wishlist.html">Wishlist</a>
            <a href="/orders.html">My Orders</a>
            ${user.role === 'seller'
                ? '<a href="/seller/index.html">Seller Panel</a>'
                : ''}
            ${['admin', 'super_admin'].includes(user.role)
                ? '<a href="/admin/index.html">Admin</a>'
                : ''}
            ${user.role === 'super_admin'
                ? '<a href="/super-admin/index.html">Super Admin</a>'
                : ''}
            <a href="#" id="logout-link">Logout</a>
        `;

        document.getElementById('logout-link')
            ?.addEventListener('click', event => {
                event.preventDefault();
                logout();
            });

    } else {
        authLinks.innerHTML = `
            <a href="/login.html">Login</a>
            <a href="/register.html">Register</a>
            <a href="/seller/register.html">Sell on ShopEasy</a>
        `;
    }
}

/* Cart count badge */

async function updateCartBadge() {
    const cartLink = document.querySelector('.nav-links a[href="/cart.html"]');
    if (!cartLink) return;

    let badge = document.getElementById('cart-badge');
    if (!badge) {
        badge = document.createElement('span');
        badge.id = 'cart-badge';
        badge.className = 'cart-badge';
        badge.style.display = 'none';
        cartLink.appendChild(badge);
    }

    if (!getToken()) {
        badge.textContent = '';
        badge.style.display = 'none';
        return;
    }

    try {
        const res = await apiRequest('/cart');
        const items = Array.isArray(res.items) ? res.items : [];
        const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
        if (totalQty > 0) {
            badge.textContent = String(totalQty);
            badge.style.display = 'inline-flex';
        } else {
            badge.textContent = '';
            badge.style.display = 'none';
        }
    } catch (_) {
        badge.style.display = 'none';
    }
}

/* Initialize shared frontend features */

document.addEventListener('DOMContentLoaded', () => {
    updateNavbar();
    updateCartBadge();
});
