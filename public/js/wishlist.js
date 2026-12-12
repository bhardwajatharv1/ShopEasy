/* ========================================
   ShopEasy - Customer Wishlist
======================================== */

const wishlistContainer = document.getElementById('wishlist-items');
const wishlistMessage = document.getElementById('wishlist-message');

function showWishlistMessage(text, type = 'success') {
    if (!wishlistMessage) return;
    const msgType = type === 'error' ? 'error' : 'success';
    wishlistMessage.innerHTML = `
        <div class="alert alert-${msgType}">${escapeHTML(text)}</div>
    `;
}

async function loadWishlist() {
    if (!requireLogin()) return;
    if (!wishlistContainer) return;

    try {
        const response = await apiRequest('/wishlist');
        const items = Array.isArray(response.items) ? response.items : [];

        if (!items.length) {
            wishlistContainer.innerHTML = `
                <div class="card" style="grid-column: 1 / -1;">
                    <h3>Your wishlist is empty</h3>
                    <p style="margin:10px 0 18px;">Save your favourite products to find them easily later.</p>
                    <a href="/#products" class="btn">Explore Products</a>
                </div>
            `;
            return;
        }

        wishlistContainer.innerHTML = items.map(item => {
            const productId = Number(item.product_id);
            const stock = Number(item.stock) || 0;
            const image = safeImageURL(item.image);

            return `
                <div class="product-card">
                    ${image ? `
                        <img
                            src="${escapeHTML(image)}"
                            alt="${escapeHTML(item.name)}"
                            loading="lazy"
                            onerror="this.style.display='none'"
                        >
                    ` : ''}

                    <div class="product-info">
                        <h3>${escapeHTML(item.name)}</h3>
                        <p>${escapeHTML(item.category_name || 'General')}</p>
                        <p class="price">${formatPrice(item.price)}</p>
                        <p style="color:${stock > 0 ? 'var(--success)' : 'var(--danger)'};font-weight:700;">
                            ${stock > 0 ? `In Stock (${stock})` : 'Out of Stock'}
                        </p>

                        <a href="/product.html?id=${encodeURIComponent(productId)}" class="btn btn-primary">
                            View Details
                        </a>

                        <button
                            type="button"
                            class="btn"
                            onclick="moveToCart(${productId})"
                            ${stock <= 0 ? 'disabled' : ''}
                        >
                            Add to Cart
                        </button>

                        <button
                            type="button"
                            class="btn btn-danger"
                            onclick="removeWishlistItem(${productId})"
                        >
                            Remove
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (error) {
        wishlistContainer.innerHTML = `
            <div class="alert alert-error" style="grid-column: 1 / -1;">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}

async function moveToCart(productId) {
    try {
        const res = await apiRequest('/cart', {
            method: 'POST',
            body: JSON.stringify({ productId: Number(productId), quantity: 1 })
        });
        showWishlistMessage(res.message || 'Product added to cart!');
        updateCartBadge();
    } catch (error) {
        showWishlistMessage(error.message, 'error');
    }
}

async function removeWishlistItem(productId) {
    const confirmed = confirm('Remove this product from your wishlist?');
    if (!confirmed) return;

    try {
        const res = await apiRequest(`/wishlist/${Number(productId)}`, {
            method: 'DELETE'
        });
        showWishlistMessage(res.message || 'Removed from wishlist.');
        await loadWishlist();
    } catch (error) {
        showWishlistMessage(error.message, 'error');
    }
}

document.addEventListener('DOMContentLoaded', loadWishlist);
