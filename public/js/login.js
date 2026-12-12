
/* ========================================
   ShopEasy - Login Functionality
======================================== */

const loginForm = document.getElementById('login-form');
const messageBox = document.getElementById('message');

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    messageBox.innerHTML = '';

    try {
        const response = await apiRequest('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                email,
                password
            })
        });

        saveAuth(response);

        messageBox.innerHTML = `
            <div class="alert alert-success">
                Login successful! Redirecting...
            </div>
        `;

        setTimeout(() => {
            const role = response.user?.role;
            if (role === 'super_admin') {
                window.location.href = '/super-admin/index.html';
            } else if (role === 'admin') {
                window.location.href = '/admin/index.html';
            } else if (role === 'seller') {
                window.location.href = '/seller/index.html';
            } else {
                window.location.href = '/';
            }
        }, 700);

    } catch (error) {
        messageBox.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
});
