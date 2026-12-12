
/* ========================================
   ShopEasy - Customer Order History
======================================== */

const ordersContainer = document.getElementById('orders-list');

async function loadOrders() {
    if (!requireLogin()) return;

    try {
        const response = await apiRequest('/orders');
        const orders = response.orders || [];

        if (!orders.length) {
            ordersContainer.innerHTML = `
                <div class="card">
                    <h3>No orders found.</h3>
                    <p>You haven't placed any orders yet.</p>
                    <a href="/" class="btn">Start Shopping</a>
                </div>
            `;
            return;
        }

        ordersContainer.innerHTML = orders.map(order => `
            <div class="card" style="margin-bottom:20px;">

                <h3>Order #${Number(order.id)}</h3>

                <p>
                    Date:
                    ${escapeHTML(formatOrderDate(order.created_at))}
                </p>

                <p>
                    Total:
                    <strong>${formatPrice(order.total_amount)}</strong>
                </p>

                <p>
                    Payment:
                    ${escapeHTML(order.payment_method)}
                </p>

                <p>
                    Status:
                    <strong>${escapeHTML(order.status)}</strong>
                </p>

                <p>
                    Shipping Address:
                    ${escapeHTML(order.shipping_address)}
                </p>

                <div style="margin-top:15px;">

                    <a
                        href="/order-detail.html?id=${Number(order.id)}"
                        class="btn"
                    >
                        View Details
                    </a>

                    ${order.status === 'Pending' || order.status === 'Placed' ? `
                        <button
                            class="btn"
                            style="background:#dc3545;margin-left:8px;"
                            onclick="cancelOrder(${Number(order.id)})"
                        >
                            Cancel Order
                        </button>
                    ` : ''}

                </div>

            </div>
        `).join('');

    } catch (error) {
        ordersContainer.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Cancel pending order
async function cancelOrder(orderId) {
    const confirmed = confirm(
        `Are you sure you want to cancel Order #${orderId}?`
    );

    if (!confirmed) return;

    try {
        const response = await apiRequest(`/orders/${orderId}/cancel`, {
            method: 'PUT'
        });

        alert(response.message);
        await loadOrders();

    } catch (error) {
        alert(error.message);
    }
}


// Initialize
document.addEventListener('DOMContentLoaded', loadOrders);
