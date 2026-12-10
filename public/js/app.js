
/* ========================================
   ShopEasy - Shared Frontend JavaScript
======================================== */

const API_BASE_URL = 'http://localhost:5000/api';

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

    if (!getToken() || !user || user.role !== 'admin') {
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
            <span>Hi, ${escapeHTML(user.name)}</span>
            <a href="/orders.html">My Orders</a>
            ${user.role === 'admin'
                ? '<a href="/admin/index.html">Admin</a>'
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
        `;
    }
}

/* Initialize shared frontend features */

document.addEventListener('DOMContentLoaded', () => {
    updateNavbar();
});
