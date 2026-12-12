/* ========================================
   ShopEasy - User Profile
======================================== */

const profileContainer = document.getElementById('profile-details');

async function loadProfile() {
    if (!requireLogin()) return;
    if (!profileContainer) return;

    try {
        const response = await apiRequest('/auth/profile');
        const user = response.user;

        if (!user) {
            throw new Error('Unable to load profile.');
        }

        profileContainer.innerHTML = `
            <div class="card" style="max-width:650px;">
                <h3>${escapeHTML(user.name || 'ShopEasy User')}</h3>

                <p style="margin-top:12px;">
                    <strong>Email:</strong>
                    ${escapeHTML(user.email)}
                </p>

                <p style="margin-top:8px;">
                    <strong>Account Role:</strong>
                    ${escapeHTML(user.role)}
                </p>

                <p style="margin-top:8px;">
                    <strong>Member Since:</strong>
                    ${escapeHTML(formatOrderDate(user.created_at))}
                </p>

                <hr style="margin:22px 0;">

                <h3 style="margin-bottom:14px;">Update Profile</h3>
                <div id="profile-update-message"></div>

                <form id="profile-update-form">
                    <div class="form-group">
                        <label for="profile-name">Full Name</label>
                        <input
                            type="text"
                            id="profile-name"
                            value="${escapeHTML(user.name || '')}"
                            minlength="2"
                            maxlength="80"
                            required
                        >
                    </div>

                    <div class="form-group">
                        <label for="profile-address">Saved Address (Optional)</label>
                        <textarea
                            id="profile-address"
                            rows="3"
                            maxlength="300"
                            placeholder="Enter your default delivery address..."
                        >${escapeHTML(user.address || '')}</textarea>
                    </div>

                    <button type="submit" class="btn">Save Profile</button>
                </form>

                <div style="margin-top:22px;display:flex;gap:12px;flex-wrap:wrap;">
                    <a href="/orders.html" class="btn btn-outline">My Orders</a>
                    <a href="/cart.html" class="btn btn-primary">View Cart</a>
                    ${user.role === 'seller'
                        ? '<a href="/seller/index.html" class="btn btn-outline">Seller Panel</a>'
                        : ''}
                    ${['admin', 'super_admin'].includes(user.role)
                        ? '<a href="/admin/index.html" class="btn btn-outline">Admin Panel</a>'
                        : ''}
                </div>
            </div>
        `;

        document.getElementById('profile-update-form')?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const msgBox = document.getElementById('profile-update-message');
            const name = document.getElementById('profile-name')?.value.trim() || '';
            const address = document.getElementById('profile-address')?.value.trim() || '';

            if (name.length < 2 || name.length > 80) {
                msgBox.innerHTML = '<div class="alert alert-error">Name must be between 2 and 80 characters.</div>';
                return;
            }

            try {
                const updated = await apiRequest('/auth/profile', {
                    method: 'PUT',
                    body: JSON.stringify({ name, address })
                });

                const storedUser = getUser();
                if (storedUser && updated.user) {
                    localStorage.setItem('shopeasy_user', JSON.stringify({
                        ...storedUser,
                        name: updated.user.name
                    }));
                    updateNavbar();
                }

                msgBox.innerHTML = `<div class="alert alert-success">${escapeHTML(updated.message || 'Profile updated!')}</div>`;
            } catch (error) {
                msgBox.innerHTML = `<div class="alert alert-error">${escapeHTML(error.message)}</div>`;
            }
        });
    } catch (error) {
        profileContainer.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
}

document.addEventListener('DOMContentLoaded', loadProfile);
