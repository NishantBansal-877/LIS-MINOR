// Handles /patient.html?id=ALIS-ASHO-2603-0001
// Works for: admin viewing any patient, or logged-in patient viewing themselves
document.addEventListener('DOMContentLoaded', async () => {
  const user      = getUser();
  const patientId = new URLSearchParams(window.location.search).get('id');

  if (!user) {
    // Not logged in — redirect to login, then come back
    sessionStorage.setItem('lis_redirect_after_login', window.location.href);
    window.location.href = 'login.html';
    return;
  }

  if (!patientId) {
    showError('No patient ID specified in the URL.');
    return;
  }

  // Back button
  const backBtn = document.getElementById('back-btn');
  if (backBtn) backBtn.href = user.role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';

  // Load patient info
  const { ok: pOk, data: patient } = await apiFetch(`/auth/patient/${patientId}`);
  if (!pOk) { showError(patient.error || 'Patient not found.'); return; }

  document.getElementById('patient-name').textContent = patient.full_name;
  document.getElementById('patient-pid').textContent  = `Patient ID: ${patient.patient_id}`;

  // Load reports for this patient
  const { ok: rOk, data: reports } = await apiFetch(
    user.role === 'admin' ? `/reports?sort=newest` : `/reports?sort=newest`
  );

  const grid = document.getElementById('report-grid');
  const TEST_LABELS = { cvc:'Complete Blood Count', lft:'Liver Function Test', kft:'Kidney Function Test', infections:'Infection Rapid Tests' };

  // Filter to this patient (admin gets all, patient gets own)
  const filtered = rOk ? reports.filter(r => r.patient_id === patientId) : [];

  if (!filtered.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;padding:36px;color:var(--muted)">No reports found for this patient.</div>`;
  } else {
    grid.innerHTML = filtered.map(r => {
      const date  = new Date(r.created_at).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
      const badge = r.status === 'available' ? 'green' : 'orange';
      return `<div class="report-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div><h4>${TEST_LABELS[r.test_type]||r.test_type}</h4><p class="muted small">${date}</p></div>
          <span class="badge ${badge}">${r.status === 'available' ? 'Available' : 'Check'}</span>
        </div>
        <div style="display:flex;gap:8px;margin-top:auto;padding-top:4px">
          <a href="report-detail.html?id=${r.id}" class="btn btn-ghost" style="flex:1;justify-content:center">View</a>
          <a href="#" class="btn btn-ghost download-btn" data-id="${r.id}" style="flex:1;justify-content:center">PDF</a>
        </div>
      </div>`;
    }).join('');

    grid.querySelectorAll('.download-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        window.open(`http://localhost:3000/api/pdf/${btn.dataset.id}?token=${getToken()}`, '_blank');
      });
    });
  }

  document.getElementById('loading-state').style.display = 'none';
  document.getElementById('content-state').style.display = 'block';
});

function showError(msg) {
  document.getElementById('loading-state').style.display = 'none';
  document.getElementById('error-state').style.display   = 'block';
  document.getElementById('error-msg').textContent       = msg;
}
