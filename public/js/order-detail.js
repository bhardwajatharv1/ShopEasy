
/* ========================================
   ShopEasy - Order Details
======================================== */

const orderContainer = document.getElementById('order-details');

async function loadOrderDetails() {
    if (!requireLogin()) return;

    const params = new URLSearchParams(window.location.search);
    const orderId = Number(params.get('id'));

    if (!Number.isInteger(orderId) || orderId <= 0) {
        orderContainer.innerHTML = `
            <div class="alert alert-error">
                Invalid order ID.
            </div>
        `;
        return;
    }

    try {
        const response = await apiRequest(`/orders/${orderId}`);
        const order = response.order;

        orderContainer.innerHTML = `
            <div class="card">

                <h2>Order #${Number(order.id)}</h2>

                <p><strong>Order Date:</strong>
                    ${escapeHTML(order.created_at || 'Not available')}
                </p>

                <p><strong>Status:</strong>
                    ${escapeHTML(order.status)}
                </p>

                <p><strong>Payment Method:</strong>
                    ${escapeHTML(order.payment_method)}
                </p>

                <p><strong>Shipping Address:</strong>
                    ${escapeHTML(order.shipping_address)}
                </p>

                <h3 style="margin-top:25px;">Ordered Products</h3>

                <div style="overflow-x:auto;">
                    <table>
                        <thead>
                            <tr>
                                <th>Product</th>
                                <th>Price</th>
                                <th>Quantity</th>
                                <th>Subtotal</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${(order.items || []).map(item => `
                                <tr>
                                    <td>${escapeHTML(item.product_name)}</td>
                                    <td>${formatPrice(item.price)}</td>
                                    <td>${Number(item.quantity)}</td>
                                    <td>${formatPrice(item.subtotal)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>

                <h3 style="text-align:right;margin-top:20px;">
                    Total: ${formatPrice(order.total_amount)}
                </h3>

                <a href="/orders.html" class="btn">
                    Back to My Orders
                </a>

            </div>
        `;

    } catch (error) {
        orderContainer.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}

document.addEventListener('DOMContentLoaded', loadOrderDetails);
