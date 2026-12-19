
/* ========================================
   ShopEasy - Homepage Functionality
======================================== */

// Pagination state
let currentProductPage = 1;
const DEFAULT_PAGE_SIZE = 8;

// Short description for product cards (listings only)
function shortDescription(description, maxLength = 160) {
    const text = String(description || '').replace(/\s+/g, ' ').trim();

    if (!text) return '';
    if (text.length <= maxLength) return text;

    const sliced = text.slice(0, maxLength);
    const lastSpace = sliced.lastIndexOf(' ');
    const trimmed = lastSpace > maxLength * 0.6
        ? sliced.slice(0, lastSpace)
        : sliced;

    return `${trimmed.replace(/[.,;:!?\-–—\s]+$/, '')}…`;
}

// Category image mapping
const categoryImages = {
    'electronics': 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=900&q=85',
    'fashion': 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=900&q=85',
    'home & kitchen': 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=900&q=85',
    'books': 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=900&q=85',
    'sports': 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=900&q=85'
};


// Load categories
async function loadCategories() {
    const container = document.getElementById('categories');

    if (!container) return;

    try {
        const response = await apiRequest('/categories');
        const categories = response.categories || response.data || [];

        if (!categories.length) {
            container.innerHTML = '<p>No categories available.</p>';
            return;
        }

        const categoryFilter = document.getElementById('category-filter');

        if (categoryFilter) {
            categoryFilter.innerHTML = `
                <option value="">All Categories</option>
                ${categories.map(category => `
                    <option value="${Number(category.id)}">
                        ${escapeHTML(category.name)}
                    </option>
                `).join('')}
            `;
        }

        container.innerHTML = categories.map(category => {
            const fallbackImage = categoryImages[
                String(category.name).trim().toLowerCase()
            ] || 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900&q=85';

            const customImage = safeImageURL(category.image);
            const image = customImage || fallbackImage;

            return `
                <a
                    href="#products"
                    class="category-card"
                    data-category-id="${Number(category.id)}"
                    aria-label="Explore ${escapeHTML(category.name)} products"
                >
                    <img
                        src="${escapeHTML(image)}"
                        data-fallback-src="${escapeHTML(fallbackImage)}"
                        alt="${escapeHTML(category.name)}"
                        loading="lazy"
                        onerror="if (!this.dataset.usedFallback && this.dataset.fallbackSrc && this.src !== this.dataset.fallbackSrc) { this.dataset.usedFallback = '1'; this.src = this.dataset.fallbackSrc; } else { this.style.display='none'; }"
                    >

                    <div class="category-card-overlay"></div>

                    <div class="category-card-content">
                        <span class="category-card-label">
                            EXPLORE COLLECTION
                        </span>

                        <h3>${escapeHTML(category.name)}</h3>

                        <span class="category-card-link">
                            Discover More →
                        </span>
                    </div>
                </a>
            `;
        }).join('');

        container.querySelectorAll('.category-card').forEach(card => {
            card.addEventListener('click', () => {
                const catId = card.getAttribute('data-category-id') || '';
                const filterSelect = document.getElementById('category-filter');
                if (filterSelect) {
                    filterSelect.value = catId;
                    currentProductPage = 1;
                    loadProducts();
                }
            });
        });

    } catch (error) {
        container.innerHTML = `
            <p class="alert alert-error">
                Unable to load categories: ${escapeHTML(error.message)}
            </p>
        `;
    }
}


// Build product query string from filter controls & pagination state
function buildProductQuery() {
    const params = new URLSearchParams();
    const search = document.getElementById('product-search')?.value.trim();
    const category = document.getElementById('category-filter')?.value;
    const minPrice = document.getElementById('min-price')?.value.trim();
    const maxPrice = document.getElementById('max-price')?.value.trim();
    const sort = document.getElementById('sort-products')?.value;

    if (search) params.set('search', search);
    if (category) params.set('category', category);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (sort && sort !== 'newest') params.set('sort', sort);
    params.set('page', String(currentProductPage));
    params.set('limit', String(DEFAULT_PAGE_SIZE));

    return `/products?${params.toString()}`;
}


function renderPagination(currentPage, totalPages, totalProducts) {
    const paginationEl = document.getElementById('pagination-controls');
    if (!paginationEl) return;

    if (!totalPages || totalPages <= 1) {
        paginationEl.innerHTML = totalProducts > 0
            ? `<span class="pagination-summary">Showing ${totalProducts} product${totalProducts === 1 ? '' : 's'}</span>`
            : '';
        return;
    }

    const pageButtons = [];
    for (let p = 1; p <= totalPages; p += 1) {
        pageButtons.push(`
            <button
                type="button"
                class="btn ${p === currentPage ? 'btn-primary' : 'btn-outline'} pagination-btn"
                data-page="${p}"
                ${p === currentPage ? 'aria-current="page"' : ''}
            >
                ${p}
            </button>
        `);
    }

    paginationEl.innerHTML = `
        <button
            type="button"
            class="btn btn-outline pagination-btn"
            data-page="${currentPage - 1}"
            ${currentPage <= 1 ? 'disabled' : ''}
        >
            ← Previous
        </button>
        <div class="pagination-pages">${pageButtons.join('')}</div>
        <button
            type="button"
            class="btn btn-outline pagination-btn"
            data-page="${currentPage + 1}"
            ${currentPage >= totalPages ? 'disabled' : ''}
        >
            Next →
        </button>
        <span class="pagination-summary">Page ${currentPage} of ${totalPages} (${totalProducts} total)</span>
    `;

    paginationEl.querySelectorAll('.pagination-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const nextPage = Number(btn.getAttribute('data-page'));
            if (!Number.isInteger(nextPage) || nextPage < 1 || nextPage > totalPages || nextPage === currentProductPage) {
                return;
            }
            currentProductPage = nextPage;
            loadProducts();
            document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
        });
    });
}


// Shared product card markup (used by main grid and Top Selling)
function renderProductCard(product, options = {}) {
    const image = safeImageURL(product.image);
    const productId = Number(product.id);
    const stock = Number(product.stock) || 0;
    const badge = options.showTopSellingBadge
        ? '<span class="top-selling-badge">Top Seller</span>'
        : '';

    return `
        <div class="product-card">
            <img
                src="${escapeHTML(image)}"
                alt="${escapeHTML(product.name)}"
                loading="lazy"
                onerror="this.style.display='none'"
            >
            <div class="product-info">
                ${badge}
                <h3>${escapeHTML(product.name)}</h3>
                <p class="product-card-description">
                    ${escapeHTML(shortDescription(product.description))}
                </p>
                <p class="price">
                    ${formatPrice(product.price)}
                </p>
                <p>
                    Stock: ${stock}
                </p>
                <a
                    href="/product.html?id=${encodeURIComponent(productId)}"
                    class="btn btn-primary"
                >
                    View Details
                </a>
                <button
                    class="btn"
                    onclick="addToCart(${productId})"
                    ${stock <= 0 || !Number.isInteger(productId) || productId <= 0 ? 'disabled' : ''}
                >
                    Add to Cart
                </button>
                <button
                    class="btn btn-outline"
                    onclick="addToWishlist(${productId})"
                    ${!Number.isInteger(productId) || productId <= 0 ? 'disabled' : ''}
                >
                    ♡ Wishlist
                </button>
            </div>
        </div>
    `;
}

// Load products
async function loadProducts() {
    const container = document.getElementById('product-list');

    if (!container) return;

    try {
        const response = await apiRequest(buildProductQuery());
        const products = response.products || response.data || [];
        const totalPages = Number(response.totalPages) || 0;
        const totalProducts = Number(response.totalProducts ?? products.length) || 0;
        const activePage = Number(response.currentPage) || currentProductPage;

        if (!products.length) {
            if (activePage > 1 && totalPages > 0 && activePage > totalPages) {
                currentProductPage = totalPages;
                return loadProducts();
            }
            container.innerHTML = '<p>No products match your current filters.</p>';
            renderPagination(activePage, totalPages, totalProducts);
            return;
        }

        renderPagination(activePage, totalPages, totalProducts);

        container.innerHTML = products.map(product =>
            renderProductCard(product)
        ).join('');

        container.querySelectorAll('.category-card').forEach(card => {
            card.addEventListener('click', () => {
                const catId = card.getAttribute('data-category-id') || '';
                const filterSelect = document.getElementById('category-filter');
                if (filterSelect) {
                    filterSelect.value = catId;
                    currentProductPage = 1;
                    loadProducts();
                }
            });
        });

    } catch (error) {
        container.innerHTML = `
            <p class="alert alert-error">
                Unable to load products: ${escapeHTML(error.message)}
            </p>
        `;
    }
}


// Load admin-curated Top Selling products
async function loadTopSelling() {
    const section = document.getElementById('top-selling-section');
    const container = document.getElementById('top-selling-list');

    if (!section || !container) return;

    try {
        const response = await apiRequest('/products/top-selling');
        const products = Array.isArray(response.products) ? response.products : [];

        if (!products.length) {
            section.style.display = 'none';
            container.innerHTML = '';
            return;
        }

        container.innerHTML = products.map(product =>
            renderProductCard(product, { showTopSellingBadge: true })
        ).join('');

        section.style.display = 'block';

    } catch (error) {
        // Keep the section hidden if the endpoint is unavailable.
        section.style.display = 'none';
        container.innerHTML = '';
        console.error('Top selling products error:', error.message);
    }
}


// Add product to cart
async function addToCart(productId) {
    if (!requireLogin()) return;

    if (!Number.isInteger(Number(productId)) || Number(productId) <= 0) {
        alert('Invalid product.');
        return;
    }

    try {
        const response = await apiRequest('/cart', {
            method: 'POST',
            body: JSON.stringify({
                productId: Number(productId),
                quantity: 1
            })
        });

        alert(response.message || 'Product added to cart successfully!');
        updateCartBadge();

        container.querySelectorAll('.category-card').forEach(card => {
            card.addEventListener('click', () => {
                const catId = card.getAttribute('data-category-id') || '';
                const filterSelect = document.getElementById('category-filter');
                if (filterSelect) {
                    filterSelect.value = catId;
                    currentProductPage = 1;
                    loadProducts();
                }
            });
        });

    } catch (error) {
        alert(error.message);
    }
}


// Add product to wishlist
async function addToWishlist(productId) {
    if (!requireLogin()) return;

    if (!Number.isInteger(Number(productId)) || Number(productId) <= 0) {
        alert('Invalid product.');
        return;
    }

    try {
        const response = await apiRequest('/wishlist', {
            method: 'POST',
            body: JSON.stringify({ productId: Number(productId) })
        });

        alert(response.message || 'Added to wishlist!');
    } catch (error) {
        alert(error.message);
    }
}


// Initialize homepage
document.addEventListener('DOMContentLoaded', () => {
    loadCategories();
    loadTopSelling();
    loadProducts();

    const filterForm = document.getElementById('product-filters');
    const resetButton = document.getElementById('reset-filters');
    const categoryFilter = document.getElementById('category-filter');
    const sortSelect = document.getElementById('sort-products');

    filterForm?.addEventListener('submit', (event) => {
        event.preventDefault();
        currentProductPage = 1;
        loadProducts();
    });

    categoryFilter?.addEventListener('change', () => {
        currentProductPage = 1;
        loadProducts();
    });
    sortSelect?.addEventListener('change', () => {
        currentProductPage = 1;
        loadProducts();
    });

    resetButton?.addEventListener('click', () => {
        filterForm?.reset();
        currentProductPage = 1;
        loadProducts();
    });
});
