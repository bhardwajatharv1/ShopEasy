
/* ========================================
   ShopEasy - Admin Dashboard
======================================== */

const dashboardMessage = document.getElementById('dashboard-message');


// Safely update dashboard values
function setDashboardValue(elementId, value) {

    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = value;
    }
}


// Load dashboard statistics
async function loadDashboard() {

    if (!requireAdmin()) return;

    if (!dashboardMessage) return;

    try {

        dashboardMessage.innerHTML = '';

        // Fetch dashboard statistics
        const response = await apiRequest('/admin/dashboard');

        const stats = response.statistics;

        if (!stats) {
            throw new Error('Dashboard statistics could not be loaded.');
        }

        setDashboardValue(
            'total-products',
            Number(stats.totalProducts) || 0
        );

        setDashboardValue(
            'total-customers',
            Number(stats.totalCustomers) || 0
        );

        setDashboardValue(
            'total-orders',
            Number(stats.totalOrders) || 0
        );

        setDashboardValue(
            'total-sales',
            formatPrice(stats.totalRevenue)
        );


        // Fetch category count
        const categoryResponse = await apiRequest('/categories');

        const categories = categoryResponse.categories || [];

        const categoryCount = Number.isFinite(
            Number(categoryResponse.count)
        )
            ? Number(categoryResponse.count)
            : categories.length;

        setDashboardValue(
            'total-categories',
            categoryCount
        );


        // Fetch products for inventory statistics (request full page size)
        const productResponse = await apiRequest('/products?limit=100');

        const products = productResponse.products || [];

        // Calculate total available stock
        const totalStock = products.reduce((total, product) => {

            const stock = Math.max(
                0,
                Number(product.stock) || 0
            );

            return total + stock;

        }, 0);


        // Count out-of-stock products
        const outOfStock = products.filter(product => {

            return Number(product.stock) <= 0;

        }).length;


        // Count products with fewer than 5 units remaining (stock 1–4)
        const lowStock = products.filter(product => {

            const stock = Number(product.stock);

            return stock > 0 && stock < 5;

        }).length;


        // Display inventory statistics
        setDashboardValue('total-stock', totalStock);

        setDashboardValue('out-of-stock', outOfStock);

        setDashboardValue('low-stock', lowStock);


    } catch (error) {

        dashboardMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;

    }

}


// Initialize dashboard
document.addEventListener(
    'DOMContentLoaded',
    loadDashboard
);

