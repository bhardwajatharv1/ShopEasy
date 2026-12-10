
/* ========================================
   ShopEasy - Scroll Animation System
   Supports dynamically loaded content
======================================== */

function initializeShopEasyAnimations() {

    // Respect reduced-motion preferences
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }

    if (!('IntersectionObserver' in window)) {
        return;
    }

    // Prevent duplicate initialization
    if (window.shopEasyAnimationObserver) {
        return;
    }

    const observer = new IntersectionObserver((entries) => {

        entries.forEach(entry => {

            if (entry.isIntersecting) {

                entry.target.classList.add('is-visible');

                observer.unobserve(entry.target);
            }

        });

    }, {
        threshold: 0.12,
        rootMargin: '0px 0px -40px 0px'
    });

    window.shopEasyAnimationObserver = observer;

    // Find and observe category and product cards
    function observeCards() {

        const cards = document.querySelectorAll(
            '.category-card:not(.scroll-reveal), .product-card:not(.scroll-reveal)'
        );

        cards.forEach((card, index) => {

            card.classList.add('scroll-reveal');

            card.style.transitionDelay =
                `${(index % 5) * 80}ms`;

            observer.observe(card);

        });

    }

    // Observe existing cards
    observeCards();

    // Watch for dynamically added categories and products
    const contentObserver = new MutationObserver(() => {
        observeCards();
    });

    const categories = document.getElementById('categories');
    const products = document.getElementById('product-list');

    if (categories) {
        contentObserver.observe(categories, {
            childList: true,
            subtree: true
        });
    }

    if (products) {
        contentObserver.observe(products, {
            childList: true,
            subtree: true
        });
    }

}


// Initialize after the document is ready
if (document.readyState === 'loading') {

    document.addEventListener(
        'DOMContentLoaded',
        initializeShopEasyAnimations
    );

} else {

    initializeShopEasyAnimations();

}
