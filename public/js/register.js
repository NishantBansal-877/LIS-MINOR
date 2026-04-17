document.addEventListener('DOMContentLoaded', () => {
  if (isLoggedIn()) {
    const user = getUser();
    window.location.href = user?.role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';
    return;
  }

  const nameInput     = document.querySelector('[name=name]');
  const phoneInput    = document.querySelector('[name=phone]');
  const emailInput    = document.querySelector('[name=email]');
  const patientIdInput = document.querySelector('[name=patient_id]');
  const passwordInput = document.querySelector('[name=password]');
  const confirmInput  = document.querySelector('[name=confirm_password]');
  const btn           = document.querySelector('button');

  // Live-preview patient ID in NEW format: ALIS-NAME-DDMM-????
  function previewId() {
    const raw  = (nameInput?.value || '').replace(/\s+/g,'');
    const name = raw.slice(0,4).toUpperCase().padEnd(4,'X');
    const now  = new Date();
    const dd   = String(now.getDate()).padStart(2,'0');
    const mm   = String(now.getMonth()+1).padStart(2,'0');

    if (patientIdInput) {
      // Show exact format; counter (????) assigned by server on save
      patientIdInput.value = raw.length >= 1 ? `ALIS-${name}-${dd}${mm}-????` : '';
    }
  }
  nameInput?.addEventListener('input', previewId);

  async function doRegister() {
    const full_name = nameInput?.value.trim();
    const phone     = phoneInput?.value.trim();
    const email     = emailInput?.value.trim();
    const gender    = document.querySelector('[name=gender]:checked')?.value;
    const password  = passwordInput?.value;
    const confirm   = confirmInput?.value;

    if (!full_name || !phone || !password) {
      showFlash('Full name, phone and password are required.'); return;
    }
    if (password !== confirm) {
      showFlash('Passwords do not match.'); return;
    }
    if (password.length < 6) {
      showFlash('Password must be at least 6 characters.'); return;
    }

    btn.disabled    = true;
    btn.textContent = 'Creating account…';

    const { ok, data } = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, phone, email, gender, password }),
    });

    btn.disabled    = false;
    btn.textContent = 'Create Account';

    if (ok) {
      // Show the actual assigned ID from server
      if (patientIdInput) patientIdInput.value = data.patient_id;
      showFlash(`Account created! Your ID: ${data.patient_id} — redirecting to login…`, 'success');
      setTimeout(() => window.location.href = 'login.html', 2800);
    } else {
      showFlash(data.error || 'Registration failed.');
    }
  }

  btn?.addEventListener('click', doRegister);
  confirmInput?.addEventListener('keydown', e => { if (e.key === 'Enter') doRegister(); });
});
