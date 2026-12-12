/* ========================================
   ShopEasy - Admin Review Moderation
======================================== */

function showAdminReviewMessage(text, type = 'success') {
    const box = document.getElementById('reviews-message');
    if (!box) return;
    box.innerHTML = `<div class="alert alert-${type === 'error' ? 'error' : 'success'}">${escapeHTML(text)}</div>`;
}

async function loadAdminReviews() {
    if (!requireAdmin()) return;

    const tbody = document.getElementById('admin-reviews-body');
    if (!tbody) return;

    try {
        const res = await apiRequest('/admin/reviews');
        const reviews = res.reviews || [];

        if (!reviews.length) {
            tbody.innerHTML = '<tr><td colspan="7">No customer reviews found.</td></tr>';
            return;
        }

        tbody.innerHTML = reviews.map(r => `
            <tr>
                <td>#${Number(r.id)}</td>
                <td>${escapeHTML(r.product_name)}</td>
                <td>${escapeHTML(r.reviewer_name)}<br><small>${escapeHTML(r.reviewer_email)}</small></td>
                <td>${Number(r.rating)} / 5</td>
                <td>${escapeHTML(r.comment)}</td>
                <td>${escapeHTML(formatOrderDate(r.created_at))}</td>
                <td>
                    <button type="button" class="btn btn-danger" onclick="removeAdminReview(${Number(r.id)})">
                        Remove
                    </button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        showAdminReviewMessage(error.message, 'error');
    }
}

async function removeAdminReview(reviewId) {
    if (!confirm(`Are you sure you want to remove review #${reviewId}?`)) return;
    try {
        const res = await apiRequest(`/admin/reviews/${Number(reviewId)}`, { method: 'DELETE' });
        showAdminReviewMessage(res.message || 'Review removed.');
        await loadAdminReviews();
    } catch (error) {
        showAdminReviewMessage(error.message, 'error');
    }
}

document.addEventListener('DOMContentLoaded', loadAdminReviews);
