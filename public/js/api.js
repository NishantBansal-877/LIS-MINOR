const API = 'http://localhost:3000/api';

function getToken() { return localStorage.getItem('lis_token'); }
function getUser()  { try { return JSON.parse(localStorage.getItem('lis_user')); } catch { return null; } }
function isLoggedIn() { return !!getToken(); }

function logout() {
  localStorage.removeItem('lis_token');
  localStorage.removeItem('lis_user');
  window.location.href = 'login.html';
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res  = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if ((res.status === 401 || res.status === 403) && path !== '/auth/login') logout();
  return { ok: res.ok, status: res.status, data };
}

function updateNav() {
  const user = getUser();
  const nav  = document.getElementById('main-nav') || document.querySelector('.main-nav');
  if (!nav) return;

  if (user) {
    const dash = user.role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';
    // Highlight active page
    const page = window.location.pathname.split('/').pop();
    const dashActive    = (page === 'admin-dashboard.html' || page === 'user-dashboard.html') ? 'active' : '';
    const profileActive = page === 'profile.html' ? 'active' : '';

    nav.innerHTML = `
      <a href="${dash}"       class="nav-link ${dashActive}">Dashboard</a>
      <a href="profile.html"  class="nav-link ${profileActive}" title="Profile &amp; Password">
        <span style="display:inline-flex;align-items:center;gap:6px">
          <span style="width:26px;height:26px;border-radius:50%;background:rgba(0,212,170,0.15);border:1px solid rgba(0,212,170,0.3);display:inline-flex;align-items:center;justify-content:center;font-size:0.75rem">${user.full_name.charAt(0).toUpperCase()}</span>
          ${user.full_name.split(' ')[0]}
        </span>
      </a>
      <a href="#" class="nav-link" onclick="logout();return false;">Logout</a>`;
  } else {
    // Guest nav (only on pages that have a nav but aren't login/register)
    const page = window.location.pathname.split('/').pop();
    if (!['login.html','register.html'].includes(page)) {
      nav.innerHTML = `
        <a href="login.html"    class="nav-link">Login</a>
        <a href="register.html" class="nav-link btn btn-primary" style="padding:7px 16px">Register</a>`;
    }
  }
}

function showFlash(msg, type = 'error') {
  let el = document.getElementById('lis-flash');
  if (!el) {
    el = document.createElement('div');
    el.id = 'lis-flash';
    el.style.cssText = `position:fixed;top:20px;left:50%;transform:translateX(-50%);
      padding:11px 24px;border-radius:9px;font-size:0.9rem;font-weight:600;
      z-index:9999;box-shadow:0 6px 24px rgba(0,0,0,.4);transition:opacity .3s;min-width:260px;text-align:center;`;
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.background = type === 'success' ? '#1a7f4b' : type === 'info' ? '#1a4a7f' : '#b03030';
  el.style.color = 'white';
  el.style.opacity = '1';
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.style.opacity = '0'; }, 3500);
}

document.addEventListener('DOMContentLoaded', updateNav);
