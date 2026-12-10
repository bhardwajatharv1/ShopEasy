
/* ========================================
   ShopEasy - Homepage Functionality
======================================== */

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

        container.innerHTML = categories.map(category => {
            const image = categoryImages[
                String(category.name).trim().toLowerCase()
            ] || 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900&q=85';

            return `
                <a
                    href="#products"
                    class="category-card"
                    aria-label="Explore ${escapeHTML(category.name)} products"
                >
                    <img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(category.name)}"
                        loading="lazy"
                        onerror="this.style.display='none'"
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

    } catch (error) {
        container.innerHTML = `
            <p class="alert alert-error">
                Unable to load categories: ${escapeHTML(error.message)}
            </p>
        `;
    }
}


// Load products
async function loadProducts() {
    const container = document.getElementById('product-list');

    if (!container) return;

    try {
        const response = await apiRequest('/products');
        const products = response.products || response.data || [];

        if (!products.length) {
            container.innerHTML = '<p>No products available.</p>';
            return;
        }

        container.innerHTML = products.map(product => {
            // Validate image URL without double-escaping
            const image = safeImageURL(product.image);

            const productId = Number(product.id);
            const stock = Number(product.stock) || 0;

            return `
                <div class="product-card">

                    <img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(product.name)}"
                        loading="lazy"
                        onerror="this.style.display='none'"
                    >

                    <div class="product-info">

                        <h3>${escapeHTML(product.name)}</h3>

                        <p>${escapeHTML(product.description || '')}</p>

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

                    </div>
                </div>
            `;
        }).join('');

    } catch (error) {
        container.innerHTML = `
            <p class="alert alert-error">
                Unable to load products: ${escapeHTML(error.message)}
            </p>
        `;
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

    } catch (error) {
        alert(error.message);
    }
}


// Initialize homepage
document.addEventListener('DOMContentLoaded', () => {
    loadCategories();
    loadProducts();
});
