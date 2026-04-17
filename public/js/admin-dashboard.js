document.addEventListener('DOMContentLoaded', async () => {
  const user = getUser();
  if (!user || user.role !== 'admin') {
    showFlash('Admin access required.');
    setTimeout(() => window.location.href = 'login.html', 1000);
    return;
  }

  // Load stats
  const { ok: sOk, data: stats } = await apiFetch('/reports/stats');
  if (sOk) {
    document.getElementById('stat-total').textContent    = stats.total_reports;
    document.getElementById('stat-month').textContent    = stats.this_month;
    document.getElementById('stat-patients').textContent = stats.total_patients;
  }

  async function loadReports(search = '', sort = 'newest') {
    const params = new URLSearchParams({ sort });
    if (search) params.set('search', search);
    const { ok, data } = await apiFetch(`/reports?${params}`);
    const tbody = document.getElementById('reports-tbody');
    if (!tbody) return;

    if (!ok) { tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--muted)">Failed to load.</td></tr>`; return; }
    if (!data.length) { tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:28px;color:var(--muted)">No reports found.</td></tr>`; return; }

    const TEST_LABELS = { cvc:'CVC', lft:'LFT', kft:'KFT', infections:'Infections' };

    tbody.innerHTML = data.map(r => {
      const date      = new Date(r.created_at).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
      const badge     = r.status === 'available' ? 'green' : 'orange';
      const mon       = new Date(r.created_at).toLocaleString('en-IN',{month:'short'}).toUpperCase();
      const yr        = String(new Date(r.created_at).getFullYear()).slice(2);
      const reportLabel = `${r.patient_id}/${r.test_type.toUpperCase()}/${mon}-${yr}`;
      const shareUrl  = `${window.location.origin}/patient.html?id=${r.patient_id}`;

      return `<tr>
        <td>
          <div style="font-weight:600">${r.patient_name}</div>
          <div style="font-family:'DM Mono',monospace;font-size:0.78rem;color:var(--muted)">${r.patient_id}</div>
        </td>
        <td style="font-size:0.78rem;color:var(--muted);font-family:'DM Mono',monospace">${reportLabel}</td>
        <td>${TEST_LABELS[r.test_type]||r.test_type}</td>
        <td class="muted small">${date}</td>
        <td><span class="badge ${badge}">${r.status==='available'?'Available':'Check'}</span></td>
        <td style="display:flex;gap:5px;flex-wrap:wrap">
          <a class="btn btn-ghost" href="report-detail.html?id=${r.id}" style="font-size:0.82rem;padding:5px 10px">View</a>
          <button class="btn btn-ghost share-btn" data-url="${shareUrl}" style="font-size:0.82rem;padding:5px 10px">Share</button>
          <button class="btn btn-danger delete-btn" data-id="${r.id}" style="font-size:0.82rem;padding:5px 10px">Delete</button>
        </td>
      </tr>`;
    }).join('');

    // Share button — copies patient portal link to clipboard
    tbody.querySelectorAll('.share-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        navigator.clipboard.writeText(btn.dataset.url).then(() => {
          showFlash('Patient share link copied to clipboard!', 'success');
        }).catch(() => {
          prompt('Copy this link and send to the patient:', btn.dataset.url);
        });
      });
    });

    // Delete button
    tbody.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this report permanently?')) return;
        const { ok } = await apiFetch(`/reports/${btn.dataset.id}`, { method:'DELETE' });
        if (ok) {
          showFlash('Report deleted.', 'success');
          loadReports(searchInput.value.trim(), sortSelect.value);
          const { data: s } = await apiFetch('/reports/stats');
          if (s) { document.getElementById('stat-total').textContent = s.total_reports; document.getElementById('stat-month').textContent = s.this_month; }
        } else showFlash('Delete failed.');
      });
    });
  }

  const searchInput = document.getElementById('search-input');
  const sortSelect  = document.getElementById('sort-select');
  loadReports();

  let timer;
  searchInput?.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => loadReports(searchInput.value.trim(), sortSelect.value), 350);
  });
  sortSelect?.addEventListener('change', () => loadReports(searchInput.value.trim(), sortSelect.value));
});
