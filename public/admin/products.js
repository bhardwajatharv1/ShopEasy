
/* ========================================
   ShopEasy - Admin Product Management
======================================== */

const productForm = document.getElementById('product-form');
const productsList = document.getElementById('products-list');
const pageMessage = document.getElementById('page-message');

let editingProductId = null;


// Load categories into dropdown
async function loadCategories() {
    try {
        const response = await apiRequest('/categories');

        const categories = response.categories || [];

        const dropdown = document.getElementById('category_id');

        dropdown.innerHTML = `
            <option value="">Select Category</option>
            ${categories.map(category => `
                <option value="${Number(category.id)}">
                    ${escapeHTML(category.name)}
                </option>
            `).join('')}
        `;

    } catch (error) {
        pageMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


const PRODUCT_IMAGE_FIELDS = ['image', 'image_2', 'image_3', 'image_4'];
const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_UPLOAD_EXT = /\.(jpe?g|png|webp)$/i;

const selectedProductFiles = {};
const previewObjectUrls = {};

/* Product demonstration video state */
const MAX_VIDEO_UPLOAD_BYTES = 30 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4']);
const ALLOWED_VIDEO_EXT = /\.mp4$/i;

let selectedProductVideo = null;
let currentProductVideoUrl = null;
let removeExistingVideo = false;
let videoPreviewObjectUrl = null;

function clearObjectPreview(fieldId) {
    if (previewObjectUrls[fieldId]) {
        URL.revokeObjectURL(previewObjectUrls[fieldId]);
        delete previewObjectUrls[fieldId];
    }
}

function setFilenameLabel(fieldId, text) {
    const label = document.getElementById(`filename-${fieldId}`);
    if (label) label.textContent = text || '';
}

function validateSelectedImageFile(file) {
    if (!file) return 'No file selected.';
    if (!ALLOWED_UPLOAD_TYPES.has(file.type) || !ALLOWED_UPLOAD_EXT.test(file.name)) {
        return 'Only JPG, JPEG, PNG, and WebP images are allowed.';
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
        return 'Each image must be 5 MB or smaller.';
    }
    return null;
}

function updateImagePreview(fieldId) {
    const input = document.getElementById(fieldId);
    const preview = document.getElementById(`preview-${fieldId}`);
    if (!input || !preview) return;

    if (selectedProductFiles[fieldId]) {
        clearObjectPreview(fieldId);
        const objectUrl = URL.createObjectURL(selectedProductFiles[fieldId]);
        previewObjectUrls[fieldId] = objectUrl;
        preview.src = objectUrl;
        preview.style.display = 'block';
        setFilenameLabel(fieldId, `Selected: ${selectedProductFiles[fieldId].name}`);
        return;
    }

    clearObjectPreview(fieldId);
    setFilenameLabel(fieldId, '');
    const url = safeImageURL(input.value.trim());
    if (url) {
        preview.src = url;
        preview.style.display = 'block';
    } else {
        preview.removeAttribute('src');
        preview.style.display = 'none';
    }
}

function setupProductImagePreviews() {
    PRODUCT_IMAGE_FIELDS.forEach(fieldId => {
        const input = document.getElementById(fieldId);
        const preview = document.getElementById(`preview-${fieldId}`);
        input?.addEventListener('input', () => {
            delete selectedProductFiles[fieldId];
            updateImagePreview(fieldId);
        });
        preview?.addEventListener('error', () => {
            preview.style.display = 'none';
        });
    });

    document.querySelectorAll('.admin-browse-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const fileInputId = btn.getAttribute('data-file-target');
            document.getElementById(fileInputId)?.click();
        });
    });

    document.querySelectorAll('.admin-file-input').forEach(fileInput => {
        fileInput.addEventListener('change', () => {
            const fieldId = fileInput.getAttribute('data-field-target');
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;

            const errorMsg = validateSelectedImageFile(file);
            if (errorMsg) {
                alert(errorMsg);
                fileInput.value = '';
                return;
            }

            selectedProductFiles[fieldId] = file;
            updateImagePreview(fieldId);
        });
    });

    document.querySelectorAll('.admin-image-clear').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-clear-target');
            const input = document.getElementById(targetId);
            const fileInput = document.getElementById(`file-${targetId}`);
            delete selectedProductFiles[targetId];
            if (fileInput) fileInput.value = '';
            if (input) input.value = '';
            updateImagePreview(targetId);
        });
    });
}

function clearVideoPreviewObjectUrl() {
    if (videoPreviewObjectUrl) {
        URL.revokeObjectURL(videoPreviewObjectUrl);
        videoPreviewObjectUrl = null;
    }
}

function updateVideoPreview() {
    const fileInput = document.getElementById('file-video');
    const preview = document.getElementById('preview-video');
    const filenameLabel = document.getElementById('filename-video');
    const statusLabel = document.getElementById('video-status');
    if (!preview) return;

    if (selectedProductVideo) {
        clearVideoPreviewObjectUrl();
        videoPreviewObjectUrl = URL.createObjectURL(selectedProductVideo);
        preview.src = videoPreviewObjectUrl;
        preview.style.display = 'block';
        if (filenameLabel) {
            filenameLabel.textContent = `Selected: ${selectedProductVideo.name}`;
        }
        if (statusLabel) {
            statusLabel.textContent = removeExistingVideo
                ? 'A new video will replace the current one when you save.'
                : 'Ready to upload with this product.';
        }
        return;
    }

    clearVideoPreviewObjectUrl();

    if (currentProductVideoUrl && !removeExistingVideo) {
        preview.src = currentProductVideoUrl;
        preview.style.display = 'block';
        if (filenameLabel) filenameLabel.textContent = '';
        if (statusLabel) {
            const name = currentProductVideoUrl.split('/').pop();
            statusLabel.textContent = `Current video: ${name}`;
        }
        return;
    }

    preview.removeAttribute('src');
    preview.style.display = 'none';
    if (filenameLabel) filenameLabel.textContent = '';
    if (statusLabel) {
        if (removeExistingVideo && currentProductVideoUrl) {
            statusLabel.textContent = 'Video will be removed when you save.';
        } else {
            statusLabel.textContent = editingProductId !== null && !currentProductVideoUrl
                ? 'No video attached to this product.'
                : '';
        }
    }
}

function validateSelectedVideoFile(file) {
    if (!file) return 'No file selected.';
    if (!ALLOWED_VIDEO_TYPES.has(file.type) || !ALLOWED_VIDEO_EXT.test(file.name)) {
        return 'Only MP4 video files (.mp4) are allowed.';
    }
    if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
        return 'Product video must be 30 MB or smaller.';
    }
    return null;
}

function setupProductVideoUpload() {
    const fileInput = document.getElementById('file-video');
    const clearBtn = document.getElementById('video-clear-btn');

    fileInput?.addEventListener('change', () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;

        const errorMsg = validateSelectedVideoFile(file);
        if (errorMsg) {
            alert(errorMsg);
            fileInput.value = '';
            return;
        }

        selectedProductVideo = file;
        removeExistingVideo = false;
        updateVideoPreview();
    });

    clearBtn?.addEventListener('click', () => {
        selectedProductVideo = null;
        if (fileInput) fileInput.value = '';
        if (currentProductVideoUrl) {
            removeExistingVideo = true;
        }
        updateVideoPreview();
    });
}

async function uploadSelectedProductVideo() {
    if (!selectedProductVideo) return undefined;

    const formData = new FormData();
    formData.append('video', selectedProductVideo);

    const uploadRes = await apiRequest('/admin/uploads/products/video', {
        method: 'POST',
        body: formData
    });

    return uploadRes.video || undefined;
}

function resetProductVideoState() {
    selectedProductVideo = null;
    currentProductVideoUrl = null;
    removeExistingVideo = false;
    clearVideoPreviewObjectUrl();

    const fileInput = document.getElementById('file-video');
    if (fileInput) fileInput.value = '';

    const preview = document.getElementById('preview-video');
    if (preview) {
        preview.removeAttribute('src');
        preview.style.display = 'none';
    }

    const filenameLabel = document.getElementById('filename-video');
    if (filenameLabel) filenameLabel.textContent = '';

    const statusLabel = document.getElementById('video-status');
    if (statusLabel) statusLabel.textContent = '';
}

async function uploadSelectedProductFiles() {
    const slotsToUpload = PRODUCT_IMAGE_FIELDS.filter(fieldId => Boolean(selectedProductFiles[fieldId]));
    if (!slotsToUpload.length) return {};

    const formData = new FormData();
    slotsToUpload.forEach(fieldId => {
        formData.append('images', selectedProductFiles[fieldId]);
    });

    const uploadRes = await apiRequest('/admin/uploads/products', {
        method: 'POST',
        body: formData
    });

    const uploadedUrls = Array.isArray(uploadRes.images) ? uploadRes.images : [];
    const mapping = {};
    slotsToUpload.forEach((fieldId, idx) => {
        mapping[fieldId] = uploadedUrls[idx] || null;
    });
    return mapping;
}

// Load all products
async function loadProducts() {
    try {
        const response = await apiRequest('/products?limit=100');
        const products = response.products || [];

        if (!products.length) {
            productsList.innerHTML = `
                <div class="card">
                    <p>No products found.</p>
                </div>
            `;
            return;
        }

        productsList.innerHTML = products.map(product => {
            const stock = Number(product.stock) || 0;
            const isOutOfStock = stock <= 0;
            const isLowStock = stock > 0 && stock < 5;
            const galleryCount = Array.isArray(product.images)
                ? product.images.length
                : (product.image ? 1 : 0);
            const thumbUrl = safeImageURL(product.image);
            const cardHighlightClass = isOutOfStock
                ? 'card-out-of-stock'
                : isLowStock
                    ? 'card-low-stock'
                    : '';
            const stockBadge = isOutOfStock
                ? '<span class="stock-badge stock-out">Out of Stock</span>'
                : isLowStock
                    ? '<span class="stock-badge stock-low">Low Stock</span>'
                    : '';

            return `
            <div class="card ${cardHighlightClass}" style="margin-bottom:20px;">

                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:14px;">
                        ${thumbUrl ? `<img src="${escapeHTML(thumbUrl)}" alt="${escapeHTML(product.name)}" class="admin-list-thumb" onerror="this.style.display='none'">` : ''}
                        <h3 style="margin-bottom:0;">${escapeHTML(product.name)}</h3>
                    </div>
                    ${stockBadge}
                </div>

                <p style="margin-top:8px;">
                    <strong>ID:</strong> ${Number(product.id)} |
                    <strong>Images:</strong> ${galleryCount} / 4 |
                    <strong>Video:</strong> ${product.video_url ? 'Yes' : 'No'} |
                    <strong>Top Seller:</strong> ${product.is_top_selling ? 'Yes' : 'No'}
                </p>

                <p>
                    <strong>Category:</strong>
                    ${escapeHTML(product.category_name || 'Uncategorised')}
                </p>

                <p>
                    <strong>Price:</strong>
                    ${formatPrice(product.price)}
                </p>

                <p>
                    <strong>Stock:</strong>
                    ${stock}
                </p>

                <p>
                    ${escapeHTML(product.description)}
                </p>

                <button
                    class="btn"
                    onclick="editProduct(${Number(product.id)})">
                    Edit
                </button>

                <button
                    class="btn"
                    style="background:#dc3545;margin-left:8px;"
                    onclick="deleteProduct(${Number(product.id)})">
                    Delete
                </button>

            </div>
        `;
        }).join('');

    } catch (error) {
        productsList.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Add or update product
productForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    const category_id = Number(
        document.getElementById('category_id').value
    );

    const name = document.getElementById('name').value.trim();

    const description = document.getElementById('description').value.trim();

    const price = Number(
        document.getElementById('price').value
    );

    const stock = Number(
        document.getElementById('stock').value
    );

    const image = document.getElementById('image').value.trim();
    const image_2 = document.getElementById('image_2')?.value.trim() || '';
    const image_3 = document.getElementById('image_3')?.value.trim() || '';
    const image_4 = document.getElementById('image_4')?.value.trim() || '';

    const isTopSelling = Boolean(document.getElementById('is_top_selling')?.checked);
    const topSellingOrderRaw = document.getElementById('top_selling_order')?.value.trim() || '';
    const topSellingOrder = isTopSelling && topSellingOrderRaw !== ''
        ? Number(topSellingOrderRaw)
        : null;

    if (
        !category_id ||
        !name ||
        !description ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        (isTopSelling && topSellingOrderRaw !== '' && (!Number.isInteger(topSellingOrder) || topSellingOrder < 0))
    ) {
        alert('Please enter valid product details.');
        return;
    }

    try {
        const uploadedMap = await uploadSelectedProductFiles();
        const uploadedVideoUrl = await uploadSelectedProductVideo();

        const productData = {
            category_id,
            name,
            description,
            price,
            stock,
            image: uploadedMap.image !== undefined ? uploadedMap.image : (image || null),
            image_2: uploadedMap.image_2 !== undefined ? uploadedMap.image_2 : (image_2 || null),
            image_3: uploadedMap.image_3 !== undefined ? uploadedMap.image_3 : (image_3 || null),
            image_4: uploadedMap.image_4 !== undefined ? uploadedMap.image_4 : (image_4 || null)
        };

        if (uploadedVideoUrl !== undefined) {
            productData.video_url = uploadedVideoUrl;
        } else if (removeExistingVideo) {
            productData.video_url = null;
        } else if (editingProductId !== null && currentProductVideoUrl) {
            productData.video_url = currentProductVideoUrl;
        }

        productData.is_top_selling = isTopSelling ? 1 : 0;
        productData.top_selling_order = isTopSelling ? topSellingOrder : null;

        let response;

        if (editingProductId !== null) {

            response = await apiRequest(
                `/admin/products/${editingProductId}`,
                {
                    method: 'PUT',
                    body: JSON.stringify(productData)
                }
            );

        } else {

            response = await apiRequest('/admin/products', {
                method: 'POST',
                body: JSON.stringify(productData)
            });

        }

        pageMessage.innerHTML = `
            <div class="alert alert-success">
                ${escapeHTML(response.message)}
            </div>
        `;

        resetForm();
        await loadProducts();

    } catch (error) {
        pageMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
});


// Edit product
async function editProduct(productId) {
    try {
        const response = await apiRequest(`/products/${productId}`);
        const product = response.product;

        editingProductId = Number(productId);

        document.getElementById('name').value = product.name;
        document.getElementById('description').value = product.description;
        document.getElementById('price').value = product.price;
        document.getElementById('stock').value = product.stock;
        document.getElementById('image').value = product.image || '';
        document.getElementById('image_2').value = product.image_2 || '';
        document.getElementById('image_3').value = product.image_3 || '';
        document.getElementById('image_4').value = product.image_4 || '';
        PRODUCT_IMAGE_FIELDS.forEach(updateImagePreview);

        currentProductVideoUrl = product.video_url || null;
        selectedProductVideo = null;
        removeExistingVideo = false;
        updateVideoPreview();

        const topSellingCheckbox = document.getElementById('is_top_selling');
        const topSellingOrderInput = document.getElementById('top_selling_order');
        const topSellingOrderWrap = document.getElementById('top-selling-order-wrap');
        if (topSellingCheckbox) topSellingCheckbox.checked = Boolean(product.is_top_selling);
        if (topSellingOrderInput) topSellingOrderInput.value = product.top_selling_order ?? '';
        if (topSellingOrderWrap) {
            topSellingOrderWrap.style.display = product.is_top_selling ? 'block' : 'none';
        }

        // Find category ID from the category list
        const categoriesResponse = await apiRequest('/categories');
        const categories = categoriesResponse.categories || [];

        const matchingCategory = categories.find(
            category => category.name === product.category_name
        );

        document.getElementById('category_id').value =
            matchingCategory ? matchingCategory.id : '';

        document.getElementById('form-title').textContent = 'Edit Product';

        document.getElementById('submit-button').textContent =
            'Update Product';

        document.getElementById('cancel-edit').style.display =
            'inline-block';

        document.getElementById('product-form').scrollIntoView({
            behavior: 'smooth'
        });

    } catch (error) {
        alert(error.message);
    }
}


// Delete product
async function deleteProduct(productId) {

    const confirmed = confirm(
        `Are you sure you want to delete Product #${productId}?`
    );

    if (!confirmed) return;

    try {
        const response = await apiRequest(
            `/admin/products/${productId}`,
            {
                method: 'DELETE'
            }
        );

        pageMessage.innerHTML = `
            <div class="alert alert-success">
                ${escapeHTML(response.message)}
            </div>
        `;

        await loadProducts();

    } catch (error) {
        pageMessage.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}


// Reset form
function resetForm() {
    productForm.reset();

    editingProductId = null;

    document.getElementById('form-title').textContent =
        'Add New Product';

    document.getElementById('submit-button').textContent =
        'Add Product';

    document.getElementById('cancel-edit').style.display =
        'none';

    PRODUCT_IMAGE_FIELDS.forEach(fieldId => {
        delete selectedProductFiles[fieldId];
        const fileInput = document.getElementById(`file-${fieldId}`);
        if (fileInput) fileInput.value = '';
        updateImagePreview(fieldId);
    });

    resetProductVideoState();

    const topSellingOrderWrap = document.getElementById('top-selling-order-wrap');
    if (topSellingOrderWrap) topSellingOrderWrap.style.display = 'none';
}


// Cancel editing
document.getElementById('cancel-edit').addEventListener('click', resetForm);

// Show/hide top selling order field with the checkbox
document.getElementById('is_top_selling')?.addEventListener('change', (event) => {
    const wrap = document.getElementById('top-selling-order-wrap');
    if (wrap) {
        wrap.style.display = event.target.checked ? 'block' : 'none';
    }
});


// Initialize
document.addEventListener('DOMContentLoaded', async function () {

    if (!requireAdmin()) return;

    setupProductImagePreviews();
    setupProductVideoUpload();
    await loadCategories();
    await loadProducts();

});
