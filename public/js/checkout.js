/* ========================================
   ShopEasy - Checkout Functionality
======================================== */

const checkoutForm = document.getElementById('checkout-form');
const orderSummary = document.getElementById('order-summary');
const checkoutMessage = document.getElementById('checkout-message');
const paymentMethodSelect = document.getElementById('payment-method');
const razorpayOption = document.getElementById('razorpay-option');
const paymentConfigNote = document.getElementById('payment-config-note');

let cartTotal = 0;
let paymentConfig = { codEnabled: true, razorpayEnabled: false, razorpayKeyId: null };

function loadRazorpayCheckoutScript() {
    if (window.Razorpay) return Promise.resolve(true);

    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
        document.body.appendChild(script);
    });
}

async function loadPaymentConfig() {
    try {
        const config = await apiRequest('/payments/config');
        paymentConfig = config;

        if (razorpayOption) {
            if (config.razorpayEnabled) {
                razorpayOption.disabled = false;
                razorpayOption.textContent = 'Online Payment (Razorpay Test Mode)';
                if (paymentConfigNote) {
                    paymentConfigNote.textContent = 'Pay securely online via Razorpay Test Mode or choose Cash on Delivery.';
                }
            } else {
                razorpayOption.disabled = true;
                razorpayOption.textContent = 'Online Payment (Razorpay Test Mode - Not Configured)';
                if (paymentConfigNote) {
                    paymentConfigNote.textContent = 'Razorpay test credentials are not configured on the server. Cash on Delivery is available.';
                }
            }
        }
    } catch (error) {
        if (paymentConfigNote) {
            paymentConfigNote.textContent = 'Cash on Delivery is available.';
        }
    }
}

// Load cart summary
async function loadCheckoutSummary() {
    if (!requireLogin()) return;

    await loadPaymentConfig();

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

async function handleRazorpayCheckout(shippingPayload, submitButton) {
    await loadRazorpayCheckoutScript();

    const orderData = await apiRequest('/payments/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify(shippingPayload)
    });

    const user = getUser() || {};

    const options = {
        key: orderData.keyId,
        amount: orderData.amountInPaise,
        currency: orderData.currency || 'INR',
        name: 'ShopEasy',
        description: 'ShopEasy Order Payment (Test Mode)',
        order_id: orderData.providerOrderId,
        prefill: {
            name: user.name || '',
            email: user.email || ''
        },
        theme: {
            color: '#06233F'
        },
        handler: async function (response) {
            try {
                const verifyRes = await apiRequest('/payments/razorpay/verify', {
                    method: 'POST',
                    body: JSON.stringify({
                        razorpay_order_id: response.razorpay_order_id,
                        razorpay_payment_id: response.razorpay_payment_id,
                        razorpay_signature: response.razorpay_signature
                    })
                });

                window.location.href =
                    `/success.html?id=${encodeURIComponent(verifyRes.order.id)}&method=razorpay`;
            } catch (error) {
                checkoutMessage.innerHTML = `
                    <div class="alert alert-error">${escapeHTML(error.message)}</div>
                `;
                submitButton.disabled = false;
                submitButton.textContent = 'Place Order';
            }
        },
        modal: {
            ondismiss: async function () {
                await apiRequest('/payments/razorpay/status', {
                    method: 'POST',
                    body: JSON.stringify({
                        razorpay_order_id: orderData.providerOrderId,
                        status: 'cancelled'
                    })
                }).catch(() => {});

                checkoutMessage.innerHTML = `
                    <div class="alert alert-error">
                        Payment was cancelled. Your cart has been preserved.
                    </div>
                `;
                submitButton.disabled = false;
                submitButton.textContent = 'Place Order';
            }
        }
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', async function () {
        await apiRequest('/payments/razorpay/status', {
            method: 'POST',
            body: JSON.stringify({
                razorpay_order_id: orderData.providerOrderId,
                status: 'failed'
            })
        }).catch(() => {});

        checkoutMessage.innerHTML = `
            <div class="alert alert-error">
                Online payment failed. Please try again or use Cash on Delivery.
            </div>
        `;
        submitButton.disabled = false;
        submitButton.textContent = 'Place Order';
    });

    rzp.open();
}

function collectAndValidateShipping() {
    const shipping_name = document.getElementById('shipping-name')?.value.trim() || '';
    const rawPhone = document.getElementById('shipping-phone')?.value.trim() || '';
    const shipping_street = document.getElementById('shipping-street')?.value.trim() || '';
    const shipping_city = document.getElementById('shipping-city')?.value.trim() || '';
    const shipping_state = document.getElementById('shipping-state')?.value.trim() || '';
    const shipping_pincode = document.getElementById('shipping-pincode')?.value.trim() || '';

    if (shipping_name.length < 2 || shipping_name.length > 80) {
        return { error: 'Full name must be between 2 and 80 characters.' };
    }

    const compactPhone = rawPhone.replace(/[\s\-()]/g, '');
    const phoneMatch = compactPhone.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
    if (!phoneMatch) {
        return { error: 'Please enter a valid 10-digit Indian mobile number (starting with 6-9).' };
    }

    if (shipping_street.length < 5 || shipping_street.length > 200) {
        return { error: 'Street address must be between 5 and 200 characters.' };
    }

    if (shipping_city.length < 2 || shipping_city.length > 80) {
        return { error: 'City must be between 2 and 80 characters.' };
    }

    if (shipping_state.length < 2 || shipping_state.length > 80) {
        return { error: 'State must be between 2 and 80 characters.' };
    }

    if (!/^[1-9]\d{5}$/.test(shipping_pincode)) {
        return { error: 'Please enter a valid 6-digit Indian PIN code.' };
    }

    return {
        data: {
            shipping_name,
            shipping_phone: phoneMatch[1],
            shipping_street,
            shipping_city,
            shipping_state,
            shipping_pincode
        }
    };
}

// Place order
checkoutForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const shippingResult = collectAndValidateShipping();
    if (shippingResult.error) {
        checkoutMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(shippingResult.error)}
            </div>
        `;
        return;
    }

    const shippingPayload = shippingResult.data;
    const selectedMethod = paymentMethodSelect ? paymentMethodSelect.value : 'cod';
    const submitButton = checkoutForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = selectedMethod === 'razorpay' ? 'Opening Payment...' : 'Placing Order...';

    checkoutMessage.innerHTML = '';

    try {
        if (selectedMethod === 'razorpay') {
            if (!paymentConfig.razorpayEnabled) {
                throw new Error('Online payment is not configured. Please choose Cash on Delivery.');
            }
            await handleRazorpayCheckout(shippingPayload, submitButton);
            return;
        }

        const response = await apiRequest('/orders', {
            method: 'POST',
            body: JSON.stringify(shippingPayload)
        });

        if (!response.order || !response.order.id) {
            throw new Error('Order response was incomplete.');
        }

        window.location.href =
            `/success.html?id=${response.order.id}&method=cod`;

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
