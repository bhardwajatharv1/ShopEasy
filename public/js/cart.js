
/* ========================================
   ShopEasy - Shopping Cart Functionality
======================================== */

const cartContainer = document.getElementById('cart-items');
const cartTotal = document.getElementById('cart-total');


// Validate cart item IDs
function isValidCartItemId(cartItemId) {
    return Number.isInteger(Number(cartItemId)) &&
        Number(cartItemId) > 0;
}


// Load shopping cart
async function loadCart() {

    if (!requireLogin()) return;

    if (!cartContainer || !cartTotal) return;

    try {

        const response = await apiRequest('/cart');

        const items = Array.isArray(response.items)
            ? response.items
            : [];

        if (!items.length) {

            cartContainer.innerHTML = `
                <div class="card">
                    <h3>Your cart is empty!</h3>
                    <p>Explore our products and add something you like.</p>
                    <a href="/#products" class="btn">Start Shopping</a>
                </div>
            `;

            cartTotal.textContent = formatPrice(0);

            return;
        }

        cartContainer.innerHTML = items.map(item => {

            const cartItemId = Number(item.cart_item_id);

            const stock = Math.max(
                0,
                Number(item.stock) || 0
            );

            const quantity = Math.max(
                1,
                Number(item.quantity) || 1
            );

            const image = safeImageURL(item.image);

            return `
                <div class="card" style="margin-bottom:20px;">

                    <div style="
                        display:flex;
                        gap:20px;
                        flex-wrap:wrap;
                        align-items:center;
                    ">

                        ${image ? `
                            <img
                                src="${escapeHTML(image)}"
                                alt="${escapeHTML(item.name)}"
                                loading="lazy"
                                style="width:120px;height:120px;object-fit:contain;"
                                onerror="this.style.display='none'"
                            >
                        ` : ''}

                        <div style="flex:1;min-width:180px;">

                            <h3>${escapeHTML(item.name)}</h3>

                            <p>
                                Price: ${formatPrice(item.price)}
                            </p>

                            <p>
                                Subtotal: ${formatPrice(item.subtotal)}
                            </p>

                            <p>
                                Available stock: ${stock}
                            </p>

                            <div class="form-group">

                                <label for="quantity-${cartItemId}">
                                    Quantity
                                </label>

                                <input
                                    type="number"
                                    id="quantity-${cartItemId}"
                                    min="1"
                                    max="${stock}"
                                    value="${quantity}"
                                    ${stock < 1 ? 'disabled' : ''}
                                    style="max-width:120px;"
                                >

                            </div>

                            <button
                                class="btn"
                                onclick="updateQuantity(${cartItemId}, ${stock})"
                                ${!isValidCartItemId(cartItemId) || stock < 1 ? 'disabled' : ''}>
                                Update
                            </button>

                            <button
                                class="btn"
                                style="background:#dc3545;"
                                onclick="removeItem(${cartItemId})"
                                ${!isValidCartItemId(cartItemId) ? 'disabled' : ''}>
                                Remove
                            </button>

                        </div>

                    </div>

                </div>
            `;

        }).join('');

        cartTotal.textContent = formatPrice(response.totalAmount);

    } catch (error) {

        cartContainer.innerHTML = `
            <p class="alert alert-error">
                ${escapeHTML(error.message)}
            </p>
        `;

        cartTotal.textContent = formatPrice(0);

    }

}


// Update item quantity
async function updateQuantity(cartItemId, stock) {

    if (!isValidCartItemId(cartItemId)) {
        alert('Invalid cart item.');
        return;
    }

    const quantityInput = document.getElementById(
        `quantity-${Number(cartItemId)}`
    );

    if (!quantityInput) return;

    const quantity = Number(quantityInput.value);

    const availableStock = Number(stock);

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        !Number.isInteger(availableStock) ||
        availableStock < 1 ||
        quantity > availableStock
    ) {

        alert('Please enter a valid quantity within available stock.');

        return;
    }

    try {

        const response = await apiRequest(
            `/cart/${Number(cartItemId)}`,
            {
                method: 'PUT',
                body: JSON.stringify({ quantity })
            }
        );

        alert(response.message || 'Cart updated successfully.');

        await loadCart();
        updateCartBadge();

    } catch (error) {

        alert(error.message);

    }

}


// Remove item from cart
async function removeItem(cartItemId) {

    if (!isValidCartItemId(cartItemId)) {
        alert('Invalid cart item.');
        return;
    }

    const confirmed = confirm(
        'Are you sure you want to remove this product?'
    );

    if (!confirmed) return;

    try {

        const response = await apiRequest(
            `/cart/${Number(cartItemId)}`,
            {
                method: 'DELETE'
            }
        );

        alert(response.message || 'Product removed from cart.');

        await loadCart();
        updateCartBadge();

    } catch (error) {

        alert(error.message);

    }

}


// Initialize cart
document.addEventListener(
    'DOMContentLoaded',
    loadCart
);

