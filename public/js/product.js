
/* ========================================
   ShopEasy - Customer Product Details
======================================== */

const productDetails = document.getElementById('product-details');

let currentProduct = null;

/* ========================================
   Load Product Details
======================================== */

async function loadProductDetails() {
    if (!productDetails) return;

    const params = new URLSearchParams(window.location.search);
    const productId = Number(params.get('id'));

    if (!Number.isInteger(productId) || productId <= 0) {
        showProductError('Invalid product ID.');
        return;
    }

    productDetails.innerHTML = `
        <p>Loading product details...</p>
    `;

    try {
        const data = await apiRequest(`/products/${productId}`);

        if (!data || !data.success || !data.product) {
            throw new Error('Product details could not be loaded.');
        }

        currentProduct = data.product;
        renderProductDetails(currentProduct);

    } catch (error) {
        console.error('Product details error:', error);

        showProductError(
            error.message || 'Unable to load product details.'
        );
    }
}

/* ========================================
   Render Product Details
======================================== */

function renderProductDetails(product) {
    const imageURL = safeImageURL(product.image);
    const stock = Number(product.stock) || 0;
    const isAvailable = stock > 0;

    const isHeadphoneProduct =
        String(product.name).toLowerCase().includes('headphone');

    const animationBackground = isHeadphoneProduct
        ? `
            <div class="headphone-assembly-background"
                 aria-hidden="true">
                <div class="headphone-assembly-sprite"
                     id="headphone-assembly-sprite">
                </div>
            </div>
        `
        : '';

    const imageContent = imageURL
        ? `
            <img
                src="${escapeHTML(imageURL)}"
                alt="${escapeHTML(product.name)}"
                class="product-detail-image"
                id="product-detail-image"
            >
        `
        : `
            <div class="product-detail-image product-image-fallback">
                <span>Product Image Unavailable</span>
            </div>
        `;

    productDetails.innerHTML = `
        ${animationBackground}

        <div class="product-detail">

            <div class="product-detail-visual">
                ${imageContent}
            </div>

            <div class="product-detail-info">

                <span class="product-detail-category">
                    ${escapeHTML(product.category_name || 'General')}
                </span>

                <h1>${escapeHTML(product.name)}</h1>

                <p class="product-detail-description">
                    ${escapeHTML(product.description || 'No description available.')}
                </p>

                <div class="product-detail-price">
                    ${formatPrice(product.price)}
                </div>

                <p class="product-detail-stock ${isAvailable ? '' : 'out-of-stock'}">
                    ${isAvailable
                        ? `${stock} items available`
                        : 'Currently out of stock'}
                </p>

                <div class="product-detail-quantity">
                    <label for="product-quantity">Quantity</label>

                    <input
                        type="number"
                        id="product-quantity"
                        value="1"
                        min="1"
                        max="${Math.max(stock, 1)}"
                        ${!isAvailable ? 'disabled' : ''}
                    >
                </div>

                <div class="product-detail-actions">

    <button
        type="button"
        class="btn product-detail-add"
                        id="add-to-cart-button"
                        ${!isAvailable ? 'disabled' : ''}
                    >
                        ${isAvailable ? 'Add to Cart' : 'Out of Stock'}
                    </button>

                    <a href="/#products"
   class="btn product-detail-continue">
                        Continue Shopping
                    </a>

                </div>

                <p
                    class="product-detail-message"
                    id="product-detail-message"
                    role="status"
                    aria-live="polite">
                </p>

            </div>

        </div>

        ${renderCustomerAssurance()}
    `;

    document
        .getElementById('add-to-cart-button')
        ?.addEventListener('click', addProductToCart);

    document
        .getElementById('product-quantity')
        ?.addEventListener('change', validateQuantity);

    // Hide a broken product image gracefully.
    const productImage = document.getElementById('product-detail-image');

    if (productImage) {
        productImage.addEventListener('error', () => {
            productImage.style.display = 'none';

            const fallback = document.createElement('div');
            fallback.className = 'product-image-fallback';
            fallback.textContent = 'Product Image Unavailable';

            productImage.parentElement.appendChild(fallback);
        });
    }

    if (isHeadphoneProduct) {
        initializeHeadphoneAnimation();
    }
}

/* ========================================
   Customer Assurance
======================================== */

function renderCustomerAssurance() {
    return `
        <section class="product-assurance">

            <div class="assurance-heading">
                <span>THE SHOPEASY PROMISE</span>

                <h2>Shopping With Confidence</h2>

                <p>
                    A better shopping experience, from browsing
                    to delivery.
                </p>
            </div>

            <div class="assurance-grid">

                <div class="assurance-item">
                    <div class="assurance-icon">🚚</div>
                    <h3>Reliable Delivery</h3>
                    <p>
                        Get your orders delivered directly
                        to your doorstep.
                    </p>
                </div>

                <div class="assurance-item">
                    <div class="assurance-icon">🔒</div>
                    <h3>Secure Shopping</h3>
                    <p>
                        Your shopping experience is designed
                        with security in mind.
                    </p>
                </div>

                <div class="assurance-item">
                    <div class="assurance-icon">💳</div>
                    <h3>Easy Payments</h3>
                    <p>
                        Enjoy a straightforward and convenient
                        checkout experience.
                    </p>
                </div>

                <div class="assurance-item">
                    <div class="assurance-icon">⭐</div>
                    <h3>Customer First</h3>
                    <p>
                        We aim to make every shopping
                        experience simple and smooth.
                    </p>
                </div>

            </div>

        </section>
    `;
}

/* ========================================
   Quantity Validation
======================================== */

function validateQuantity() {
    const quantityInput = document.getElementById('product-quantity');

    if (!quantityInput || !currentProduct) return;

    const stock = Number(currentProduct.stock) || 0;

    let quantity = Number.parseInt(quantityInput.value, 10);

    if (!Number.isInteger(quantity) || quantity < 1) {
        quantity = 1;
    }

    if (quantity > stock) {
        quantity = stock;
    }

    quantityInput.value = quantity;
}

/* ========================================
   Add Product To Cart
======================================== */

async function addProductToCart() {
    if (!currentProduct) return;

    // Product details are public.
    // Login is required only when adding to cart.
    if (!requireLogin()) return;

    const quantityInput = document.getElementById('product-quantity');
    const message = document.getElementById('product-detail-message');
    const button = document.getElementById('add-to-cart-button');

    const quantity = Number.parseInt(quantityInput?.value, 10);

    const stock = Number(currentProduct.stock) || 0;

    if (!Number.isInteger(quantity) || quantity < 1) {
        message.textContent = 'Please enter a valid quantity.';
        return;
    }

    if (quantity > stock) {
        message.textContent = 'Requested quantity exceeds available stock.';
        return;
    }

    button.disabled = true;
    button.textContent = 'Adding to Cart...';
    message.textContent = '';

    try {
        await apiRequest('/cart', {
            method: 'POST',
            body: JSON.stringify({
                productId: currentProduct.id,
                quantity
            })
        });

        message.textContent = 'Product added to your cart successfully!';
        button.textContent = 'Added to Cart';

        setTimeout(() => {
            if (document.body.contains(button)) {
                button.textContent = 'Add to Cart';
                button.disabled = false;
            }
        }, 1500);

    } catch (error) {
        console.error('Add to cart error:', error);

        message.textContent =
            error.message || 'Unable to add product to cart.';

        button.textContent = 'Add to Cart';
        button.disabled = false;
    }
}

/* ========================================
   Product Error Display
======================================== */

function showProductError(message) {
    if (!productDetails) return;

    productDetails.innerHTML = `
        <div class="product-detail-message">
            <h3>Unable to Load Product</h3>

            <p>${escapeHTML(message)}</p>

            <a href="/#products" class="product-detail-continue">
                Back to Products
            </a>
        </div>
    `;
}

/* ========================================
   Headphone Scroll Animation
======================================== */

function initializeHeadphoneAnimation() {
    const sprite = document.getElementById(
        'headphone-assembly-sprite'
    );

    if (!sprite) return;

    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    );

    if (reducedMotion.matches) return;

    const frames = [
        '0% 0%',
        '50% 0%',
        '100% 0%',
        '0% 50%',
        '50% 50%',
        '100% 50%',
        '0% 100%',
        '50% 100%',
        '100% 100%'
    ];

    let animationFrameRequested = false;

    function updateAnimation() {
        animationFrameRequested = false;

        const scrollableHeight =
            document.documentElement.scrollHeight -
            window.innerHeight;

        const progress = scrollableHeight > 0
            ? Math.min(
                Math.max(window.scrollY / scrollableHeight, 0),
                1
            )
            : 0;

        const frameIndex = Math.round(
            progress * (frames.length - 1)
        );

        sprite.style.backgroundPosition = frames[frameIndex];
    }

    function requestAnimationUpdate() {
        if (animationFrameRequested) return;

        animationFrameRequested = true;

        window.requestAnimationFrame(updateAnimation);
    }

    window.addEventListener(
        'scroll',
        requestAnimationUpdate,
        { passive: true }
    );

    window.addEventListener(
        'resize',
        requestAnimationUpdate
    );

    updateAnimation();
}

/* ========================================
   Initialize Customer Product Page
======================================== */

document.addEventListener('DOMContentLoaded', () => {
    loadProductDetails();
});
