
/* ========================================
   ShopEasy - Customer Product Details
======================================== */

const productDetails = document.getElementById('product-details');

let currentProduct = null;
let galleryKeydownHandler = null;

/* ========================================
   Safe video URL helper
======================================== */

function safeVideoURL(value) {
    if (typeof value !== 'string' || !value.trim()) {
        return '';
    }

    const trimmed = value.trim();

    if (trimmed.includes('..') || trimmed.includes('\\')) {
        return '';
    }

    if (trimmed.startsWith('/uploads/') && /\.mp4(\?.*)?$/i.test(trimmed)) {
        return trimmed;
    }

    try {
        const url = new URL(trimmed, window.location.origin);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
            return url.href;
        }
    } catch (error) {
        return '';
    }

    return '';
}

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
    const rawImages = Array.isArray(product.images) && product.images.length > 0
        ? product.images
        : [product.image, product.image_2, product.image_3, product.image_4];
    const galleryImages = rawImages
        .map((val) => safeImageURL(val))
        .filter(Boolean)
        .slice(0, 4);
    const stock = Number(product.stock) || 0;
    const isAvailable = stock > 0;

    const videoURL = safeVideoURL(product.video_url);
    const hasVideo = Boolean(videoURL);

    const thumbnailLabels = [
        'Main view',
        'Alternate angle',
        'Components and details',
        'Features and specifications',
        'Product video'
    ];

    // Logical gallery slides: product images followed by the optional demo video
    const slides = [
        ...galleryImages.map((src) => ({ type: 'image', src })),
        ...(hasVideo ? [{ type: 'video', src: videoURL }] : [])
    ];
    const slideCount = slides.length;

    const videoPosterAttr = galleryImages[0]
        ? ` poster="${escapeHTML(galleryImages[0])}"`
        : '';

    const slideMarkup = (slide, index) => {
        if (slide.type === 'video') {
            return `
                <div class="gallery-slide gallery-video-slide" data-slide-type="video">
                    <video
                        class="product-detail-image"
                        src="${escapeHTML(slide.src)}"
                        controls
                        preload="metadata"
                        playsinline
                        ${videoPosterAttr}
                        aria-label="${escapeHTML(product.name)} demonstration video"
                    ></video>
                </div>
            `;
        }

        return `
            <div class="gallery-slide" data-slide-type="image">
                <img
                    class="product-detail-image"
                    src="${escapeHTML(slide.src)}"
                    alt="${escapeHTML(product.name)} - ${thumbnailLabels[index] || `View ${index + 1}`}"
                    decoding="async"
                >
            </div>
        `;
    };

    const galleryControlsHTML = slideCount > 1
        ? `
            <button
                type="button"
                class="gallery-nav-btn gallery-nav-prev"
                id="gallery-prev-btn"
                aria-label="Previous gallery item"
            >&#8249;</button>
            <button
                type="button"
                class="gallery-nav-btn gallery-nav-next"
                id="gallery-next-btn"
                aria-label="Next gallery item"
            >&#8250;</button>
            <span class="gallery-counter" id="gallery-counter" aria-live="polite">1 / ${slideCount}</span>
        `
        : '';

    const thumbnailsHTML = slideCount > 1
        ? `
            <div class="product-gallery-thumbs" id="product-gallery-thumbs" role="group" aria-label="Product media">
                ${slides.map((slide, index) => {
                    const isVideo = slide.type === 'video';
                    const label = isVideo
                        ? 'Play product video'
                        : `Show ${thumbnailLabels[index] || `image ${index + 1}`}`;
                    const thumbImg = isVideo
                        ? (galleryImages[0] || '')
                        : slide.src;
                    return `
                    <button
                        type="button"
                        class="product-thumb-btn ${isVideo ? 'video-thumb' : ''} ${index === 0 ? 'active' : ''}"
                        data-slide-index="${index}"
                        aria-label="${escapeHTML(label)}"
                        aria-pressed="${index === 0 ? 'true' : 'false'}"
                    >
                        ${thumbImg ? `
                            <img
                                src="${escapeHTML(thumbImg)}"
                                alt="${escapeHTML(product.name)} ${isVideo ? 'video' : `thumbnail ${index + 1}`}"
                                loading="lazy"
                                onerror="this.parentElement.style.display='none'"
                            >
                        ` : ''}
                    </button>
                `;
                }).join('')}
            </div>
        `
        : '';

    const galleryViewportHTML = slideCount > 0
        ? `
            <div class="product-detail-visual gallery-viewport" id="gallery-viewport">
                <div class="gallery-track" id="gallery-track" style="transform:translateX(-${slideCount * 100}%);">
                    ${slides.map((slide, index) => slideMarkup(slide, index)).join('')}
                    ${slides.map((slide, index) => slideMarkup(slide, index)).join('')}
                </div>
                ${galleryControlsHTML}
            </div>
        `
        : `
            <div class="product-detail-visual gallery-viewport" id="gallery-viewport">
                <div class="product-detail-image product-image-fallback">
                    <span>Product Image Unavailable</span>
                </div>
            </div>
        `;

    productDetails.innerHTML = `
        <div class="product-detail">

            <div class="product-detail-gallery">
                ${galleryViewportHTML}
                ${thumbnailsHTML}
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

    // Remove any previous gallery keyboard listener before re-binding.
    if (galleryKeydownHandler) {
        document.removeEventListener('keydown', galleryKeydownHandler);
        galleryKeydownHandler = null;
    }

    // Wire gallery track, thumbnails, prev/next arrows, counter,
    // keyboard navigation and touch swipes.
    const track = document.getElementById('gallery-track');
    const viewport = document.getElementById('gallery-viewport');
    const thumbButtons = Array.from(document.querySelectorAll('.product-thumb-btn'));
    const prevBtn = document.getElementById('gallery-prev-btn');
    const nextBtn = document.getElementById('gallery-next-btn');
    const counterEl = document.getElementById('gallery-counter');

    if (track && slideCount > 0) {
        const slideTotal = slideCount;
        const domSlideCount = slideTotal * 2;
        // Each slide is exactly one track-width wide, so moving one
        // slide equals translateX(100%).
        const pctPerSlide = 100;

        // The track renders every slide twice so wrap-around navigation
        // can animate seamlessly in both directions.
        let position = slideTotal;
        let activeIndex = 0;
        let isAnimating = false;
        let transitionTimer = null;

        // Avoid duplicate metadata downloads for the second slide copy.
        track.querySelectorAll('video').forEach((videoEl, idx) => {
            if (idx >= slideTotal) {
                videoEl.preload = 'none';
            }
        });

        const pauseAllVideos = () => {
            track.querySelectorAll('video').forEach((videoEl) => {
                try {
                    videoEl.pause();
                } catch (error) {
                    // Ignore pause failures on detached/duplicate nodes.
                }
            });
        };

        const updateThumbsAndCounter = (index) => {
            thumbButtons.forEach((btn, btnIndex) => {
                const isActive = btnIndex === index;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });

            if (counterEl) {
                counterEl.textContent = `${index + 1} / ${slideTotal}`;
            }
        };

        const setTransform = (pos, animate) => {
            track.classList.toggle('no-transition', !animate);
            track.style.transform = `translateX(${-pos * pctPerSlide}%)`;

            if (!animate) {
                void track.offsetWidth;
                track.classList.remove('no-transition');
            }
        };

        const normalizePosition = () => {
            while (position >= domSlideCount) position -= slideTotal;
            while (position < slideTotal) position += slideTotal;
        };

        // Pick the shortest valid track offset for the target slide,
        // preferring the requested direction on ties.
        const chooseDelta = (target, dir) => {
            const raw = target - activeIndex;
            let best = null;

            for (const d of [raw, raw - slideTotal, raw + slideTotal]) {
                const targetPos = position + d;
                if (targetPos < 0 || targetPos >= domSlideCount) continue;

                const dirPenalty = dir !== 0 && Math.sign(d) !== Math.sign(dir) ? 1 : 0;
                const score = Math.abs(d) * 10 + dirPenalty;

                if (!best || score < best.score) {
                    best = { d, score };
                }
            }

            return best ? best.d : raw;
        };

        const goToSlide = (targetIndex, dir = 0) => {
            const target = ((targetIndex % slideTotal) + slideTotal) % slideTotal;

            if (target === activeIndex && !isAnimating) return;

            pauseAllVideos();

            if (isAnimating) {
                // Snap instantly to the in-flight target before retargeting.
                clearTimeout(transitionTimer);
                position = slideTotal + activeIndex;
                setTransform(position, false);
                isAnimating = false;
            }

            const delta = chooseDelta(target, dir);
            const toPos = position + delta;

            activeIndex = target;
            updateThumbsAndCounter(target);

            setTransform(toPos, true);
            isAnimating = true;

            transitionTimer = setTimeout(() => {
                isAnimating = false;
                position = toPos;
                normalizePosition();
                // Land on the identical duplicate slide without animating.
                setTransform(position, false);
            }, 380);
        };

        thumbButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                const index = Number(btn.getAttribute('data-slide-index'));
                if (Number.isInteger(index)) {
                    goToSlide(index);
                }
            });
        });

        prevBtn?.addEventListener('click', () => goToSlide(activeIndex - 1, -1));
        nextBtn?.addEventListener('click', () => goToSlide(activeIndex + 1, 1));

        galleryKeydownHandler = (event) => {
            const tagName = document.activeElement?.tagName;
            if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
                return;
            }
            if (event.key === 'ArrowLeft') {
                event.preventDefault();
                goToSlide(activeIndex - 1, -1);
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                goToSlide(activeIndex + 1, 1);
            }
        };
        document.addEventListener('keydown', galleryKeydownHandler);

        // Touch swipe: left = next, right = previous.
        // Only horizontal-dominant swipes past the threshold navigate;
        // vertical scrolling is preserved via touch-action: pan-y.
        let touchStartX = 0;
        let touchStartY = 0;
        let touchTracking = false;

        viewport?.addEventListener('touchstart', (event) => {
            const touch = event.touches && event.touches[0];
            if (!touch) return;
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
            touchTracking = true;
        }, { passive: true });

        viewport?.addEventListener('touchend', (event) => {
            if (!touchTracking) return;
            touchTracking = false;

            const touch = event.changedTouches && event.changedTouches[0];
            if (!touch) return;

            const dx = touch.clientX - touchStartX;
            const dy = touch.clientY - touchStartY;

            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                goToSlide(activeIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
            }
        }, { passive: true });

        viewport?.addEventListener('touchcancel', () => {
            touchTracking = false;
        }, { passive: true });
    }

    // Hide a broken gallery image gracefully.
    track?.querySelectorAll('img.product-detail-image').forEach((img) => {
        img.addEventListener('error', () => {
            img.style.display = 'none';

            const fallback = document.createElement('div');
            fallback.className = 'product-image-fallback product-detail-image';
            fallback.innerHTML = '<span>Product Image Unavailable</span>';

            img.parentElement.appendChild(fallback);
        });
    });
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

/* ========================================
   Interactive Five-Star Rating Widget
======================================== */

function starRatingHTML(selectedRating = 0) {
    return `
        <div class="form-group">
            <span class="star-rating-label" id="review-rating-label">Your Rating</span>
            <div class="star-rating" role="radiogroup" aria-labelledby="review-rating-label">
                ${[1, 2, 3, 4, 5].map(n => `
                    <button
                        type="button"
                        class="star-rating-star"
                        data-rating="${n}"
                        aria-label="${n} star${n > 1 ? 's' : ''}"
                    >★</button>
                `).join('')}
            </div>
            <input type="hidden" id="review-rating" value="${Math.min(5, Math.max(0, Number(selectedRating) || 0))}">
            <small class="star-rating-hint" id="star-rating-hint">Click a star to rate</small>
        </div>
    `;
}

function setupStarRating(formContainer, initialRating = 0) {
    const group = formContainer.querySelector('.star-rating');
    const hidden = formContainer.querySelector('#review-rating');
    const hint = formContainer.querySelector('#star-rating-hint');

    if (!group || !hidden) return;

    const stars = Array.from(group.querySelectorAll('.star-rating-star'));
    let selected = Math.min(5, Math.max(0, Number(initialRating) || 0));

    const paint = (preview = 0) => {
        const value = preview || selected;

        stars.forEach((star) => {
            const rating = Number(star.getAttribute('data-rating'));
            star.classList.toggle('is-active', rating <= value);
            star.classList.toggle('is-preview', preview > 0 && rating <= preview);
        });

        if (hint) {
            if (preview) {
                hint.textContent = `${preview} star${preview > 1 ? 's' : ''}`;
            } else if (selected) {
                hint.textContent = `${selected} star${selected > 1 ? 's' : ''} selected`;
            } else {
                hint.textContent = 'Click a star to rate';
            }
        }
    };

    stars.forEach((star) => {
        star.addEventListener('mouseenter', () => {
            paint(Number(star.getAttribute('data-rating')));
        });

        star.addEventListener('click', () => {
            selected = Number(star.getAttribute('data-rating'));
            hidden.value = String(selected);
            paint(0);
        });

        star.addEventListener('keydown', (event) => {
            const current = Number(star.getAttribute('data-rating'));

            if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                event.preventDefault();
                const next = Math.min(5, current + 1);
                stars[next - 1]?.focus();
                stars[next - 1]?.click();
            } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                event.preventDefault();
                const prev = Math.max(1, current - 1);
                stars[prev - 1]?.focus();
                stars[prev - 1]?.click();
            }
        });
    });

    group.addEventListener('mouseleave', () => paint(0));

    hidden.value = String(selected);
    paint(0);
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
                        ${starRatingHTML(rev.rating)}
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
                setupStarRating(formContainer, rev.rating);
            } else if (elig && elig.canReview) {
                formContainer.innerHTML = `
                    <form id="review-form" class="review-form">
                        <h3>Write a Verified Buyer Review</h3>
                        ${starRatingHTML(0)}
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
                setupStarRating(formContainer, 0);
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
