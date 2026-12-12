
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

        const canCancel = order.status === 'Pending' || order.status === 'Placed';
        const shippingBlock = order.shipping_name
            ? `
                <p><strong>Recipient:</strong> ${escapeHTML(order.shipping_name)} (${escapeHTML(order.shipping_phone || '')})</p>
                <p><strong>Shipping Address:</strong> ${escapeHTML(order.shipping_street || '')}, ${escapeHTML(order.shipping_city || '')}, ${escapeHTML(order.shipping_state || '')} - ${escapeHTML(order.shipping_pincode || '')}</p>
            `
            : `
                <p><strong>Shipping Address:</strong> ${escapeHTML(order.shipping_address)}</p>
            `;

        orderContainer.innerHTML = `
            <div class="card">

                <h2>Order #${Number(order.id)}</h2>

                <p><strong>Order Date:</strong>
                    ${escapeHTML(formatOrderDate(order.created_at))}
                </p>

                <p><strong>Status:</strong>
                    ${escapeHTML(order.status)}
                </p>

                <p><strong>Payment Method:</strong>
                    ${escapeHTML(order.payment_method)}
                </p>

                <p><strong>Payment Status:</strong>
                    ${escapeHTML(formatPaymentStatus(order.payment_status))}
                </p>

                ${shippingBlock}

                <h3 style="margin-top:25px;">Ordered Products</h3>

                <div class="table-wrapper">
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

                <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;">
                    <a href="/orders.html" class="btn">
                        Back to My Orders
                    </a>
                    ${canCancel ? `
                        <button
                            type="button"
                            class="btn btn-danger"
                            id="cancel-order-detail-btn"
                        >
                            Cancel Order
                        </button>
                    ` : ''}
                </div>

            </div>
        `;

        document.getElementById('cancel-order-detail-btn')?.addEventListener('click', async () => {
            if (!confirm(`Are you sure you want to cancel Order #${Number(order.id)}?`)) return;
            try {
                const res = await apiRequest(`/orders/${Number(order.id)}/cancel`, { method: 'PUT' });
                alert(res.message);
                await loadOrderDetails();
            } catch (err) {
                alert(err.message);
            }
        });

    } catch (error) {
        orderContainer.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}

document.addEventListener('DOMContentLoaded', loadOrderDetails);
