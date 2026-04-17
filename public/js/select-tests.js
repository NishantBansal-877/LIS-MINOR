const TEST_TITLES = {
  cvc: 'CVC — Complete Blood Count',
  lft: 'Liver Function Test (LFT)',
  kft: 'Kidney Function Test (KFT)',
  infections: 'Infection Rapid Tests',
};

document.addEventListener('DOMContentLoaded', () => {
  const user = getUser();
  if (!user || user.role !== 'admin') {
    showFlash('Admin access required.');
    setTimeout(() => window.location.href = 'login.html', 1000);
    return;
  }

  // Read patient from sessionStorage (always set by upload.js before navigating here)
  const patientId   = sessionStorage.getItem('lis_selected_patient');
  const patientName = sessionStorage.getItem('lis_selected_patient_name') || patientId;

  if (!patientId) {
    showFlash('No patient selected. Please go back to Step 1.', 'info');
  } else {
    // Show banner
    const banner = document.getElementById('patient-banner');
    if (banner) {
      banner.style.display = 'flex';
      const nameEl = document.getElementById('patient-name-display');
      const idEl   = document.getElementById('patient-id-display');
      if (nameEl) nameEl.textContent = patientName;
      if (idEl)   idEl.textContent   = patientName !== patientId ? ` (${patientId})` : '';
    }
    const modalInfo = document.getElementById('modal-patient-info');
    if (modalInfo) modalInfo.textContent = `${patientName} — ${patientId}`;
  }

  // Checkbox visual highlight
  document.querySelectorAll('input[name="tests"]').forEach(cb => {
    cb.addEventListener('change', () => {
      cb.closest('.test-card').classList.toggle('is-checked', cb.checked);
    });
  });

  // Fill Selected Tests button
  document.getElementById('fill-tests-btn').addEventListener('click', () => {
    if (!patientId) { showFlash('No patient selected. Please go back to Step 1.'); return; }
    const selected = [...document.querySelectorAll('input[name="tests"]:checked')].map(c => c.value);
    if (!selected.length) { showFlash('Please select at least one test.'); return; }
    startFlow(selected);
  });

  // Cancel
  document.getElementById('modal-cancel-btn').addEventListener('click', () => {
    if (confirm('Cancel? No data will be saved.')) closeModal();
  });
});

// ── Flow state ─────────────────────────────────────────────────────────────
let _queue = [], _idx = 0;

function startFlow(tests) {
  _queue = tests;
  _idx   = 0;
  showStep(0);
}

function showStep(idx) {
  const type  = _queue[idx];
  const total = _queue.length;

  // Progress
  document.getElementById('progress-bar').style.display      = 'block';
  document.getElementById('progress-current').textContent    = idx + 1;
  document.getElementById('progress-total').textContent      = total;
  document.getElementById('progress-test-name').textContent  = TEST_TITLES[type];
  document.getElementById('progress-fill').style.width       = `${(idx / total) * 100}%`;

  // Modal header
  document.getElementById('modal-title').textContent      = TEST_TITLES[type];
  document.getElementById('modal-step-badge').textContent = `${idx + 1} / ${total}`;

  // Show only current form
  document.querySelectorAll('.test-form-body').forEach(f => f.style.display = 'none');
  const formEl = document.getElementById(`form-${type}`);
  if (formEl) {
    formEl.style.display = 'block';
    formEl.querySelectorAll('input:not([type=radio])').forEach(i => i.value = '');
    formEl.querySelectorAll('input[type=radio][value=negative]').forEach(r => r.checked = true);
  }

  document.getElementById('modal-comments').value        = '';
  document.getElementById('modal-saving').style.display  = 'none';

  const isLast = idx === total - 1;
  const saveBtn = document.getElementById('modal-save-btn');
  saveBtn.textContent = isLast ? 'Save & Finish ✓' : 'Save & Next →';

  // Replace button to remove stale listeners
  const newBtn = saveBtn.cloneNode(true);
  saveBtn.parentNode.replaceChild(newBtn, saveBtn);
  newBtn.addEventListener('click', () => saveStep(type, isLast));

  document.getElementById('test-modal').style.display = 'block';
  document.body.style.overflow = 'hidden';
}

async function saveStep(type, isLast) {
  const patientId = sessionStorage.getItem('lis_selected_patient');
  if (!patientId) { showFlash('Session expired. Please go back to Step 1.'); return; }

  const formEl   = document.getElementById(`form-${type}`);
  const comments = document.getElementById('modal-comments').value.trim();
  const params   = {};

  if (type === 'infections') {
    ['malaria','hiv','hbsag','vdrl','dengue'].forEach(name => {
      const r = formEl.querySelector(`[name=${name}]:checked`);
      if (r) params[name] = { value: r.value };
    });
  } else {
    formEl.querySelectorAll('input[name]').forEach(inp => {
      if (inp.value.trim()) params[inp.name] = { value: inp.value.trim() };
    });
  }

  const saveBtn = document.getElementById('modal-save-btn');
  saveBtn.disabled = true;
  document.getElementById('modal-saving').style.display = 'block';

  const { ok, data } = await apiFetch('/reports', {
    method: 'POST',
    body: JSON.stringify({ patient_id: patientId, test_type: type, comments, params }),
  });

  saveBtn.disabled = false;
  document.getElementById('modal-saving').style.display = 'none';

  if (!ok) { showFlash(data.error || 'Failed to save. Please try again.'); return; }

  showFlash(`${type.toUpperCase()} saved!`, 'success');

  if (isLast) {
    document.getElementById('progress-fill').style.width = '100%';
    closeModal();
    sessionStorage.removeItem('lis_selected_patient');
    sessionStorage.removeItem('lis_selected_patient_name');
    setTimeout(() => window.location.href = 'admin-dashboard.html', 500);
  } else {
    _idx++;
    setTimeout(() => showStep(_idx), 350);
  }
}

function closeModal() {
  document.getElementById('test-modal').style.display = 'none';
  document.body.style.overflow = '';
}
