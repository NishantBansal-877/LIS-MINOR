document.addEventListener('DOMContentLoaded', () => {
  if (isLoggedIn()) {
    const user = getUser();
    window.location.href = user?.role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';
    return;
  }

  const btn = document.querySelector('button');
  const phoneInput    = document.querySelector('[name=username]');
  const passwordInput = document.querySelector('[name=password]');

  async function doLogin() {
    const phone    = phoneInput?.value.trim();
    const password = passwordInput?.value;

    if (!phone || !password) { showFlash('Please enter phone and password.'); return; }

    btn.disabled    = true;
    btn.textContent = 'Signing in…';

    const { ok, data } = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    });

    btn.disabled    = false;
    btn.textContent = 'Sign In';

    if (ok) {
      localStorage.setItem('lis_token', data.token);
      localStorage.setItem('lis_user', JSON.stringify(data.user));
      showFlash(`Welcome, ${data.user.full_name}!`, 'success');
      setTimeout(() => {
        window.location.href = data.user.role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';
      }, 600);
    } else {
      showFlash(data.error || 'Login failed. Check your phone and password.');
    }
  }

  btn?.addEventListener('click', doLogin);

  // Also allow pressing Enter in password field
  passwordInput?.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  phoneInput?.addEventListener('keydown',    e => { if (e.key === 'Enter') doLogin(); });
});

// Handle redirect after login (for share link flow)
function checkRedirect(role) {
  const redirect = sessionStorage.getItem('lis_redirect_after_login');
  if (redirect) {
    sessionStorage.removeItem('lis_redirect_after_login');
    window.location.href = redirect;
  } else {
    window.location.href = role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';
  }
}
