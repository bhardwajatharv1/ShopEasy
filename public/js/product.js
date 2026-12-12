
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

                <a href="#product-reviews-section" class="product-rating-link" id="product-top-rating">
                    Loading ratings...
                </a>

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

                    <button
                        type="button"
                        class="btn btn-outline"
                        id="save-to-wishlist-button"
                    >
                        ♡ Save to Wishlist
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

        <section class="card product-reviews-section" id="product-reviews-section">
            <div class="reviews-header">
                <div>
                    <h2 class="section-title" style="margin-bottom:8px;">Customer Reviews &amp; Ratings</h2>
                    <p id="review-summary-text">Loading ratings...</p>
                </div>
            </div>

            <div id="review-feedback" aria-live="polite" style="margin-top:14px;"></div>
            <div id="review-form-container" style="margin-top:16px;"></div>
            <div id="reviews-list" style="margin-top:24px;">
                <p>Loading reviews...</p>
            </div>
        </section>

        ${renderCustomerAssurance()}
    `;

    document
        .getElementById('add-to-cart-button')
        ?.addEventListener('click', addProductToCart);

    document
        .getElementById('save-to-wishlist-button')
        ?.addEventListener('click', saveProductToWishlist);

    document
        .getElementById('product-quantity')
        ?.addEventListener('change', validateQuantity);

    loadProductReviewsSection(product.id);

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
        updateCartBadge();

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

            <a href="/#products" class="btn product-detail-continue">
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
   Wishlist & Product Reviews
======================================== */

async function saveProductToWishlist() {
    if (!currentProduct) return;
    if (!requireLogin()) return;

    const message = document.getElementById('product-detail-message');
    try {
        const res = await apiRequest('/wishlist', {
            method: 'POST',
            body: JSON.stringify({ productId: currentProduct.id })
        });
        if (message) {
            message.textContent = res.message || 'Saved to your wishlist!';
        }
    } catch (error) {
        if (message) {
            message.textContent = error.message;
        }
    }
}

function renderStars(rating) {
    const count = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return '★'.repeat(count) + '☆'.repeat(5 - count);
}

function showReviewFeedback(text, type = 'error') {
    const box = document.getElementById('review-feedback');
    if (!box) return;
    if (!text) {
        box.innerHTML = '';
        return;
    }
    const cls = type === 'success' ? 'alert-success' : 'alert-error';
    box.innerHTML = `<div class="alert ${cls}">${escapeHTML(text)}</div>`;
}

async function loadProductReviewsSection(productId) {
    const topRatingEl = document.getElementById('product-top-rating');
    const summaryEl = document.getElementById('review-summary-text');
    const formContainer = document.getElementById('review-form-container');
    const listContainer = document.getElementById('reviews-list');

    if (!summaryEl || !formContainer || !listContainer) return;

    try {
        const data = await apiRequest(`/reviews/product/${productId}`);
        const count = Number(data.reviewCount) || 0;
        const avg = Number(data.averageRating) || 0;
        const reviews = Array.isArray(data.reviews) ? data.reviews : [];

        if (topRatingEl) {
            topRatingEl.innerHTML = count > 0
                ? `<span style="color:var(--gold);">${renderStars(avg)}</span> <strong>${avg.toFixed(1)}</strong> (${count} review${count === 1 ? '' : 's'})`
                : 'No reviews yet · View reviews';
        }

        summaryEl.innerHTML = count > 0
            ? `<strong style="color:var(--gold);font-size:18px;">${renderStars(avg)}</strong> <strong>${avg.toFixed(1)} / 5</strong> (${count} review${count === 1 ? '' : 's'})`
            : 'No reviews yet. Be the first verified buyer to review this product.';

        if (!reviews.length) {
            listContainer.innerHTML = '<p>No customer reviews yet.</p>';
        } else {
            const currentUser = getUser();
            listContainer.innerHTML = reviews.map(rev => {
                const isOwner = currentUser && currentUser.id === rev.user_id;
                return `
                    <div class="review-card">
                        <div class="review-card-top">
                            <strong>${escapeHTML(rev.reviewer_name)}</strong>
                            <span style="color:var(--gold);font-weight:700;">${renderStars(rev.rating)} (${Number(rev.rating)}/5)</span>
                        </div>
                        <p style="margin:8px 0;">${escapeHTML(rev.comment)}</p>
                        <small style="color:var(--muted);">${escapeHTML(formatOrderDate(rev.updated_at || rev.created_at))}</small>
                        ${isOwner ? `
                            <div style="margin-top:10px;">
                                <button type="button" class="btn btn-danger" onclick="deleteOwnReview(${Number(rev.id)}, ${Number(productId)})">
                                    Delete Review
                                </button>
                            </div>
                        ` : ''}
                    </div>
                `;
            }).join('');
        }

        if (getToken()) {
            let eligError = null;
            const elig = await apiRequest(`/reviews/eligibility/${productId}`).catch((err) => {
                eligError = err;
                return null;
            });

            if (eligError) {
                formContainer.innerHTML = `
                    <p style="color:var(--muted);">
                        Unable to verify review eligibility (${escapeHTML(eligError.message)}).
                        <a href="/login.html" style="color:var(--accent-dark);font-weight:700;">Login again</a> if your session expired.
                    </p>
                `;
            } else if (elig && elig.existingReview) {
                const rev = elig.existingReview;
                formContainer.innerHTML = `
                    <form id="review-form" class="review-form">
                        <h3>Update Your Review</h3>
                        <p style="color:var(--muted);margin-bottom:12px;">You have already reviewed this product. You can edit or delete your review below.</p>
                        <div class="form-group">
                            <label for="review-rating">Rating</label>
                            <select id="review-rating" required>
                                ${[5, 4, 3, 2, 1].map(n => `<option value="${n}" ${rev.rating === n ? 'selected' : ''}>${n} Star${n > 1 ? 's' : ''}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="review-comment">Your Review (5-1000 characters)</label>
                            <textarea id="review-comment" rows="3" minlength="5" maxlength="1000" required>${escapeHTML(rev.comment)}</textarea>
                        </div>
                        <button type="submit" class="btn">Save Review Changes</button>
                    </form>
                `;
                document.getElementById('review-form')?.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    await submitReviewUpdate(rev.id, productId);
                });
            } else if (elig && elig.canReview) {
                formContainer.innerHTML = `
                    <form id="review-form" class="review-form">
                        <h3>Write a Verified Buyer Review</h3>
                        <div class="form-group">
                            <label for="review-rating">Rating</label>
                            <select id="review-rating" required>
                                <option value="5">5 Stars</option>
                                <option value="4">4 Stars</option>
                                <option value="3">3 Stars</option>
                                <option value="2">2 Stars</option>
                                <option value="1">1 Star</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="review-comment">Your Review (5-1000 characters)</label>
                            <textarea id="review-comment" rows="3" minlength="5" maxlength="1000" placeholder="Share your experience with this product..." required></textarea>
                        </div>
                        <button type="submit" class="btn">Submit Review</button>
                    </form>
                `;
                document.getElementById('review-form')?.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    await submitNewReview(productId);
                });
            } else {
                formContainer.innerHTML = `
                    <div class="review-form" style="opacity:0.9;">
                        <h3>Write a Review</h3>
                        <p style="color:var(--muted);margin-top:6px;">
                            Only customers who have purchased this product with a <strong>Delivered</strong> order can submit a review.
                        </p>
                    </div>
                `;
            }
        } else {
            formContainer.innerHTML = '<p style="color:var(--muted);"><a href="/login.html" style="color:var(--accent-dark);font-weight:700;">Login</a> to check eligibility and write a verified buyer review.</p>';
        }
    } catch (error) {
        listContainer.innerHTML = `<div class="alert alert-error">${escapeHTML(error.message)}</div>`;
    }
}

async function submitNewReview(productId) {
    showReviewFeedback('');
    const rating = Number(document.getElementById('review-rating')?.value);
    const comment = document.getElementById('review-comment')?.value.trim() || '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        showReviewFeedback('Please select a rating between 1 and 5.');
        return;
    }
    if (comment.length < 5 || comment.length > 1000) {
        showReviewFeedback('Review comment must be between 5 and 1000 characters.');
        return;
    }
    try {
        const res = await apiRequest('/reviews', {
            method: 'POST',
            body: JSON.stringify({ productId: Number(productId), rating, comment })
        });
        await loadProductReviewsSection(productId);
        showReviewFeedback(res.message || 'Review submitted successfully!', 'success');
    } catch (error) {
        showReviewFeedback(error.message, 'error');
    }
}

async function submitReviewUpdate(reviewId, productId) {
    showReviewFeedback('');
    const rating = Number(document.getElementById('review-rating')?.value);
    const comment = document.getElementById('review-comment')?.value.trim() || '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        showReviewFeedback('Please select a rating between 1 and 5.');
        return;
    }
    if (comment.length < 5 || comment.length > 1000) {
        showReviewFeedback('Review comment must be between 5 and 1000 characters.');
        return;
    }
    try {
        const res = await apiRequest(`/reviews/${Number(reviewId)}`, {
            method: 'PUT',
            body: JSON.stringify({ rating, comment })
        });
        await loadProductReviewsSection(productId);
        showReviewFeedback(res.message || 'Review updated successfully!', 'success');
    } catch (error) {
        showReviewFeedback(error.message, 'error');
    }
}

async function deleteOwnReview(reviewId, productId) {
    if (!confirm('Are you sure you want to delete your review?')) return;
    showReviewFeedback('');
    try {
        const res = await apiRequest(`/reviews/${Number(reviewId)}`, { method: 'DELETE' });
        await loadProductReviewsSection(productId);
        showReviewFeedback(res.message || 'Review deleted successfully.', 'success');
    } catch (error) {
        showReviewFeedback(error.message, 'error');
    }
}

/* ========================================
   Initialize Customer Product Page
======================================== */

document.addEventListener('DOMContentLoaded', () => {
    loadProductDetails();
});
