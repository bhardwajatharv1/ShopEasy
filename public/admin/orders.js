
/* ========================================
   ShopEasy - Admin Orders Management
======================================== */

const ordersTableBody = document.getElementById('orders-table-body');
const ordersMessage = document.getElementById('orders-message');


// Validate order IDs
function isValidOrderId(orderId) {
    return Number.isInteger(Number(orderId)) &&
        Number(orderId) > 0;
}


// Format order date safely (SQLite UTC → India time)
function formatOrderDate(dateValue) {

    if (!dateValue) return 'Date unavailable';

    // SQLite CURRENT_TIMESTAMP returns UTC without a timezone suffix.
    const normalizedValue =
        typeof dateValue === 'string' &&
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(dateValue)
            ? `${dateValue.replace(' ', 'T')}Z`
            : dateValue;

    const date = new Date(normalizedValue);

    if (Number.isNaN(date.getTime())) {
        return 'Date unavailable';
    }

    return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
    });
}


// Load all orders
async function loadOrders() {

    if (!requireAdmin()) return;

    if (!ordersTableBody || !ordersMessage) return;

    try {

        ordersMessage.innerHTML = '';

        const response = await apiRequest('/admin/orders');
        const orders = response.orders || [];

        if (!orders.length) {

            ordersTableBody.innerHTML = `
                <tr>
                    <td colspan="7">No orders found.</td>
                </tr>
            `;

            return;
        }

        ordersTableBody.innerHTML = orders.map(order => {

            const orderId = Number(order.id);

            const validOrderId = isValidOrderId(orderId);

            const customerName = order.customer_name || 'Unknown customer';
            const customerEmail = order.customer_email || 'No email available';

            const paymentMethod = order.payment_method || 'Not specified';
            const orderStatus = order.status || 'Unknown';

            return `
                <tr>

                    <td>#${validOrderId ? orderId : 'Invalid'}</td>

                    <td>
                        ${escapeHTML(customerName)}
                        <br>
                        <small>${escapeHTML(customerEmail)}</small>
                    </td>

                    <td>${formatPrice(order.total_amount)}</td>

                    <td>${escapeHTML(paymentMethod)}</td>

                    <td>
                        <strong>${escapeHTML(orderStatus)}</strong>
                    </td>

                    <td>${escapeHTML(formatOrderDate(order.created_at))}</td>

                    <td>
                        ${validOrderId ? `
                            <button
                                class="btn"
                                onclick="viewOrder(${orderId})">
                                View
                            </button>
                        ` : 'Unavailable'}
                    </td>

                </tr>
            `;

        }).join('');

    } catch (error) {

        ordersMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;

        ordersTableBody.innerHTML = '';

    }

}


// View order details
function viewOrder(orderId) {

    if (!isValidOrderId(orderId)) {
        alert('Invalid order ID.');
        return;
    }

    window.location.href =
        `/admin/order-details.html?id=${Number(orderId)}`;

}


// Initialize orders page
document.addEventListener('DOMContentLoaded', loadOrders);
