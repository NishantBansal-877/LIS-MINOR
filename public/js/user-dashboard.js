document.addEventListener('DOMContentLoaded', async () => {
  const user = getUser();
  if (!user) { window.location.href = 'login.html'; return; }
  if (user.role === 'admin') { window.location.href = 'admin-dashboard.html'; return; }

  const greetEl = document.getElementById('user-greeting');
  const pidEl   = document.getElementById('user-pid');
  if (greetEl) greetEl.textContent = `Welcome, ${user.full_name.split(' ')[0]}`;
  if (pidEl)   pidEl.textContent   = `Patient ID: ${user.patient_id}`;

  async function loadReports(sort = 'newest') {
    const { ok, data } = await apiFetch(`/reports?sort=${sort}`);
    const grid = document.getElementById('report-grid');
    if (!grid) return;

    if (!ok) { grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;padding:32px;color:var(--muted)">Failed to load reports.</div>`; return; }
    if (!data.length) { grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;padding:40px;color:var(--muted)">No lab reports yet. They will appear here once uploaded by the lab.</div>`; return; }

    const TEST_LABELS = { cvc: 'Complete Blood Count', lft: 'Liver Function Test', kft: 'Kidney Function Test', infections: 'Infection Rapid Tests' };

    grid.innerHTML = data.map(r => {
      const date  = new Date(r.created_at).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
      const badge = r.status === 'available' ? 'green' : 'orange';
      const label = TEST_LABELS[r.test_type] || r.test_type.toUpperCase();
      return `
        <div class="report-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
            <div>
              <h4>${label}</h4>
              <p class="muted small">${date}</p>
            </div>
            <span class="badge ${badge}">${r.status === 'available' ? 'Available' : 'Check'}</span>
          </div>
          ${r.comments ? `<p class="report-meta">${r.comments}</p>` : ''}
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

  loadReports();
  document.getElementById('sort-select')?.addEventListener('change', e => loadReports(e.target.value));
});
