
/* ========================================
   ShopEasy - Registration Functionality
======================================== */

const registerForm = document.getElementById('register-form');
const messageBox = document.getElementById('message');

registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    messageBox.innerHTML = '';

    try {
        const response = await apiRequest('/auth/register', {
            method: 'POST',
            body: JSON.stringify({
                name,
                email,
                password
            })
        });

        saveAuth(response);

        messageBox.innerHTML = `
            <div class="alert alert-success">
                Account created successfully! Redirecting...
            </div>
        `;

        setTimeout(() => {
            window.location.href = '/';
        }, 700);

    } catch (error) {
        messageBox.innerHTML = `
            <div class="alert alert-error">
                ${escapeHTML(error.message)}
            </div>
        `;
    }
});
