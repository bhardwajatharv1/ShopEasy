
/* ========================================
   ShopEasy - Checkout Functionality
======================================== */

const checkoutForm = document.getElementById('checkout-form');
const orderSummary = document.getElementById('order-summary');
const checkoutMessage = document.getElementById('checkout-message');

let cartTotal = 0;

// Load cart summary
async function loadCheckoutSummary() {
    if (!requireLogin()) return;

    try {
        const response = await apiRequest('/cart');
        const items = response.items || [];

        if (!items.length) {
            orderSummary.innerHTML = `
                <div class="alert alert-error">
                    Your cart is empty.
                    <a href="/">Continue shopping</a>
                </div>
            `;

            checkoutForm.querySelector('button[type="submit"]').disabled = true;
            return;
        }

        cartTotal = Number(response.totalAmount) || 0;

        orderSummary.innerHTML = `
            ${items.map(item => `
                <div style="display:flex;justify-content:space-between;gap:15px;margin-bottom:12px;">
                    <span>
                        ${escapeHTML(item.name)}
                        × ${Number(item.quantity)}
                    </span>

                    <strong>${formatPrice(item.subtotal)}</strong>
                </div>
            `).join('')}

            <hr>

            <h3 style="margin-top:15px;">
                Total: ${formatPrice(cartTotal)}
            </h3>
        `;

    } catch (error) {
        orderSummary.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Place order
checkoutForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const shippingAddress = document
        .getElementById('shipping-address')
        .value.trim();

    if (shippingAddress.length < 10 || shippingAddress.length > 500) {
        checkoutMessage.innerHTML = `
            <div class="alert alert-error">
                Address must contain between 10 and 500 characters.
            </div>
        `;
        return;
    }

    const submitButton = checkoutForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = 'Placing Order...';

    checkoutMessage.innerHTML = '';

    try {
        const response = await apiRequest('/orders', {
            method: 'POST',
            body: JSON.stringify({
                shipping_address: shippingAddress
            })
        });

        if (!response.order || !response.order.id) {
            throw new Error('Order response was incomplete.');
        }

        window.location.href =
            `/success.html?id=${response.order.id}`;

    } catch (error) {
        checkoutMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;

        submitButton.disabled = false;
        submitButton.textContent = 'Place Order';
    }
});


// Initialize checkout
document.addEventListener('DOMContentLoaded', loadCheckoutSummary);
