const loginForm = document.getElementById('adminLoginForm');
const loginStatus = document.getElementById('loginStatus');
const loginButton = document.getElementById('loginButton');
const passwordInput = document.getElementById('password');
const togglePassword = document.getElementById('togglePassword');

togglePassword.addEventListener('click', () => {
  const showPassword = passwordInput.type === 'password';
  passwordInput.type = showPassword ? 'text' : 'password';
  togglePassword.textContent = showPassword ? 'Hide password' : 'Show password';
  togglePassword.setAttribute('aria-pressed', String(showPassword));
});

function showLoginError(message) {
  loginStatus.textContent = message;
  loginStatus.hidden = false;
  loginStatus.setAttribute('role', 'alert');
}

fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' })
  .then((response) => { if (response.ok) window.location.replace('/admin.html'); })
  .catch(() => {});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginStatus.hidden = true;
  loginButton.disabled = true;
  try {
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: loginForm.elements.username.value,
        password: loginForm.elements.password.value
      })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || 'Sign in failed.');
    loginForm.reset();
    const returnTo = new URLSearchParams(window.location.search).get('returnTo');
    window.location.replace(returnTo === '/admin.html' ? returnTo : '/admin.html');
  } catch (error) {
    showLoginError(error.message || 'Could not sign in. Check the server and try again.');
  } finally {
    loginButton.disabled = false;
  }
});
