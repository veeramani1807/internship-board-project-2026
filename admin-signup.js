// The server protects this route and redirects to the dashboard after authentication.
// This fallback also prevents registration when hosted as a static page.
window.location.replace('/admin-login.html');
