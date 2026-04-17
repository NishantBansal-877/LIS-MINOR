// Shared form submission logic for all test entry pages
// Handles: cvc.html, lft.html, kft.html, infections.html

document.addEventListener('DOMContentLoaded', () => {
  const user = getUser();
  if (!user || user.role !== 'admin') {
    showFlash('Admin access required.');
    setTimeout(() => window.location.href = 'login.html', 1000);
    return;
  }

  const patientId = sessionStorage.getItem('lis_selected_patient');
  if (!patientId) {
    showFlash('No patient selected. Please go back and select a patient.', 'info');
  }

  // Show patient name in the header
  const patientMeta = document.querySelector('.muted.small[style*="margin-bottom"]');
  if (patientMeta && patientId) {
    patientMeta.textContent = `Patient ID: ${patientId}`;
  }

  // Detect which test type this page is for
  const pageTestMap = {
    'cvc.html': 'cvc',
    'lft.html': 'lft',
    'kft.html': 'kft',
    'infections.html': 'infections',
  };
  const pageName = window.location.pathname.split('/').pop();
  const testType = pageTestMap[pageName];

  const form = document.querySelector('.form');
  const btn = form?.querySelector('button[type=submit]');
  if (!form || !testType) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!patientId) { showFlash('No patient selected. Please go back.'); return; }

    const formData = new FormData(form);
    const params = {};

    // Collect all form fields as params
    for (const [key, value] of formData.entries()) {
      if (key === 'comments') continue;
      if (value.trim() !== '') {
        params[key] = { value: value.trim() };
      }
    }

    // For infections, collect radio buttons
    if (testType === 'infections') {
      const radioNames = ['malaria', 'hiv', 'hbsag', 'vdrl', 'dengue'];
      radioNames.forEach(name => {
        const checked = form.querySelector(`[name=${name}]:checked`);
        if (checked) params[name] = { value: checked.value };
      });
    }

    const comments = formData.get('comments') || '';

    btn.disabled = true;
    btn.textContent = 'Submitting…';

    const { ok, data } = await apiFetch('/reports', {
      method: 'POST',
      body: JSON.stringify({ patient_id: patientId, test_type: testType, comments, params }),
    });

    btn.disabled = false;
    btn.textContent = 'Submit Lab Information';

    if (ok) {
      showFlash(`${testType.toUpperCase()} report saved successfully!`, 'success');
      sessionStorage.removeItem('lis_selected_patient');
      setTimeout(() => window.location.href = 'admin-dashboard.html', 1200);
    } else {
      showFlash(data.error || 'Failed to save report.');
    }
  });
});
