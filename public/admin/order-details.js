
/* ========================================
   ShopEasy - Admin Order Details
======================================== */

const orderDetailsContainer = document.getElementById('order-details');
const orderMessage = document.getElementById('order-message');

let currentOrder = null;
let updatingOrder = false;


// Allowed order status transitions
const validTransitions = {
    Pending: ['Processing', 'Cancelled'],
    Processing: ['Shipped', 'Cancelled'],
    Shipped: ['Delivered'],
    Delivered: [],
    Cancelled: []
};


// Validate order IDs
function isValidOrderId(orderId) {
    return /^[1-9]\d*$/.test(String(orderId));
}


// Format order date safely
function formatOrderDate(dateValue) {

    if (!dateValue) return 'Not available';

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return 'Not available';
    }

    return date.toLocaleString('en-IN');
}


// Display messages
function showOrderMessage(message, type = 'error') {

    if (!orderMessage) return;

    const messageType = type === 'success' ? 'success' : 'error';

    orderMessage.innerHTML = `
        <div class="alert alert-${messageType}">
            ${escapeHTML(message)}
        </div>
    `;
}


// Load order details
async function loadOrderDetails() {

    if (!requireAdmin()) return;

    if (!orderDetailsContainer || !orderMessage) return;

    try {

        orderMessage.innerHTML = '';

        const params = new URLSearchParams(window.location.search);
        const orderId = params.get('id');

        if (!isValidOrderId(orderId)) {
            throw new Error('Invalid order ID.');
        }

        const response = await apiRequest(
            `/admin/orders/${orderId}`
        );

        const order = response.order;

        if (!order) {
            throw new Error('Order details could not be loaded.');
        }

        currentOrder = order;

        const items = Array.isArray(order.items)
            ? order.items
            : [];

        const orderDate = formatOrderDate(order.created_at);

        const nextStatuses =
            validTransitions[order.status] || [];

        orderDetailsContainer.innerHTML = `

            <div class="card">

                <h2>Order #${Number(order.id)}</h2>

                <p>
                    <strong>Order Date:</strong>
                    ${escapeHTML(orderDate)}
                </p>

                <p>
                    <strong>Current Status:</strong>
                    ${escapeHTML(order.status || 'Unknown')}
                </p>

                <p>
                    <strong>Payment Method:</strong>
                    ${escapeHTML(order.payment_method || 'Not available')}
                </p>

                <hr>

                <h3>Update Order Status</h3>

                ${
                    nextStatuses.length > 0
                    ? `
                        <div class="form-group">

                            <label for="new-order-status">
                                Select New Status
                            </label>

                            <select id="new-order-status">

                                ${nextStatuses.map(status => `
                                    <option value="${status}">
                                        ${status}
                                    </option>
                                `).join('')}

                            </select>

                        </div>

                        <button
                            type="button"
                            class="btn"
                            id="update-status-btn">
                            Update Status
                        </button>
                    `
                    : `
                        <p>
                            This order has reached its final status.
                            No further changes are allowed.
                        </p>
                    `
                }

            </div>


            <div class="card">

                <h2>Customer Information</h2>

                <p>
                    <strong>Name:</strong>
                    ${escapeHTML(order.customer_name || 'Not available')}
                </p>

                <p>
                    <strong>Email:</strong>
                    ${escapeHTML(order.customer_email || 'Not available')}
                </p>

                <p>
                    <strong>Shipping Address:</strong>
                    ${escapeHTML(order.shipping_address || 'Not available')}
                </p>

            </div>


            <div class="card">

                <h2>Ordered Products</h2>

                ${
                    items.length === 0
                    ? '<p>No products found in this order.</p>'
                    : `
                        <div style="overflow-x: auto;">

                            <table>

                                <thead>
                                    <tr>
                                        <th>Product</th>
                                        <th>Unit Price</th>
                                        <th>Quantity</th>
                                        <th>Subtotal</th>
                                    </tr>
                                </thead>

                                <tbody>

                                    ${items.map(item => {

                                        const quantity = Math.max(
                                            0,
                                            Number(item.quantity) || 0
                                        );

                                        const price = Number.isFinite(
                                            Number(item.price)
                                        ) ? Number(item.price) : 0;

                                        const subtotal = Number.isFinite(
                                            Number(item.subtotal)
                                        ) ? Number(item.subtotal) : price * quantity;

                                        return `
                                            <tr>

                                                <td>
                                                    ${escapeHTML(item.product_name || 'Unknown Product')}
                                                </td>

                                                <td>
                                                    ${formatPrice(price)}
                                                </td>

                                                <td>
                                                    ${quantity}
                                                </td>

                                                <td>
                                                    ${formatPrice(subtotal)}
                                                </td>

                                            </tr>
                                        `;

                                    }).join('')}

                                </tbody>

                            </table>

                        </div>
                    `
                }

                <h3 style="text-align: right; margin-top: 20px;">
                    Total Amount:
                    ${formatPrice(order.total_amount || 0)}
                </h3>

            </div>

        `;

        const updateButton =
            document.getElementById('update-status-btn');

        if (updateButton) {
            updateButton.addEventListener(
                'click',
                updateOrderStatus
            );
        }

    } catch (error) {

        currentOrder = null;

        orderDetailsContainer.innerHTML = '';

        showOrderMessage(error.message);

    }

}


// Update order status
async function updateOrderStatus() {

    if (updatingOrder) return;

    const statusSelect =
        document.getElementById('new-order-status');

    const updateButton =
        document.getElementById('update-status-btn');

    if (!statusSelect || !updateButton || !currentOrder) {
        return;
    }

    const newStatus = statusSelect.value;

    const allowedStatuses =
        validTransitions[currentOrder.status] || [];

    if (!allowedStatuses.includes(newStatus)) {
        showOrderMessage('Invalid order status transition.');
        return;
    }

    if (newStatus === 'Cancelled') {

        const confirmed = confirm(
            'Are you sure you want to cancel this order? Product stock will be restored.'
        );

        if (!confirmed) return;
    }

    updatingOrder = true;

    updateButton.disabled = true;
    updateButton.textContent = 'Updating...';

    try {

        await apiRequest(
            `/admin/orders/${Number(currentOrder.id)}/status`,
            {
                method: 'PUT',
                body: JSON.stringify({
                    status: newStatus
                })
            }
        );

        showOrderMessage(
            'Order status updated successfully!',
            'success'
        );

        await loadOrderDetails();

    } catch (error) {

        showOrderMessage(error.message);

    } finally {

        updatingOrder = false;

        const button = document.getElementById('update-status-btn');

        if (button) {
            button.disabled = false;
            button.textContent = 'Update Status';
        }

    }

}


// Initialize
document.addEventListener(
    'DOMContentLoaded',
    loadOrderDetails
);
