// Complete ordered field definitions per test type
const TEST_FIELDS = {
  cvc: [
    { key:'hemoglobin',  label:'Hemoglobin',        unit:'g/dL' },
    { key:'hematocrit',  label:'Hematocrit (PCV)',   unit:'%' },
    { key:'mcv',         label:'MCV',                unit:'fl' },
    { key:'mch',         label:'MCH',                unit:'pg' },
    { key:'mchc',        label:'MCHC',               unit:'g/dL' },
    { key:'rbc',         label:'Total RBC',          unit:'10⁶/mm³' },
    { key:'rdw_cv',      label:'RDW CV',             unit:'%' },
    { key:'rdw_sd',      label:'RDW SD',             unit:'fl' },
    { key:'wbc',         label:'Total WBC',          unit:'/mm³' },
    { key:'neutrophils', label:'Neutrophils',        unit:'%' },
    { key:'lymphocytes', label:'Lymphocytes',        unit:'%' },
    { key:'monocytes',   label:'Monocytes',          unit:'%' },
    { key:'eosinophils', label:'Eosinophils',        unit:'%' },
    { key:'basophils',   label:'Basophils',          unit:'%' },
    { key:'platelets',   label:'Platelet Count',     unit:'Lac/mm³' },
  ],
  lft: [
    { key:'tbili',     label:'Total Bilirubin',      unit:'mg/dL' },
    { key:'cbili',     label:'Conjugated Bilirubin', unit:'mg/dL' },
    { key:'ast',       label:'AST / SGOT',           unit:'U/L' },
    { key:'alt',       label:'ALT / SGPT',           unit:'U/L' },
    { key:'alp',       label:'ALP',                  unit:'U/L' },
    { key:'lipid',     label:'Lipid Profile',        unit:'' },
    { key:'sodium',    label:'Sodium',               unit:'mmol/L' },
    { key:'potassium', label:'Potassium',            unit:'mmol/L' },
    { key:'chloride',  label:'Chloride',             unit:'mmol/L' },
    { key:'amylase',   label:'Serum Amylase',        unit:'U/L' },
  ],
  kft: [
    { key:'urea',       label:'Serum Urea',          unit:'mg/dL' },
    { key:'creatinine', label:'Serum Creatinine',    unit:'mg/dL' },
    { key:'uric',       label:'Serum Uric Acid',     unit:'mg/dL' },
    { key:'tprotein',   label:'Total Protein',       unit:'g/dL' },
    { key:'albumin',    label:'Albumin',             unit:'g/dL' },
  ],
  infections: [
    { key:'malaria', label:'Malaria PV/PF', unit:'' },
    { key:'hiv',     label:'HIV Test',      unit:'' },
    { key:'hbsag',   label:'HBsAg Test',    unit:'' },
    { key:'vdrl',    label:'VDRL Test',     unit:'' },
    { key:'dengue',  label:'Dengue Test',   unit:'' },
  ],
};

const TEST_TITLES = {
  cvc:'Complete Blood Count (CVC)', lft:'Liver Function Test (LFT)',
  kft:'Kidney Function Test (KFT)', infections:'Infection Rapid Tests',
};

document.addEventListener('DOMContentLoaded', async () => {
  const user = getUser();
  if (!user) { window.location.href = 'login.html'; return; }

  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) { showFlash('No report specified.'); return; }

  const backBtn = document.getElementById('back-btn');
  if (backBtn) backBtn.href = user.role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';

  const { ok, data: r } = await apiFetch(`/reports/${id}`);
  if (!ok) { showFlash(r.error || 'Report not found.'); return; }

  // Header
  document.getElementById('report-title').textContent = TEST_TITLES[r.test_type] || r.test_type.toUpperCase();
  document.getElementById('report-meta').textContent  = `${r.patient_name}  •  ${r.patient_id}`;
  const d = new Date(r.created_at);
  document.getElementById('report-date').textContent  = d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});

  // PDF button
  document.getElementById('download-btn')?.addEventListener('click', e => {
    e.preventDefault();
    window.open(`http://localhost:3000/api/pdf/${id}?token=${getToken()}`, '_blank');
  });

  // Parameters — show ALL fields, use "—" for missing
  const grid   = document.getElementById('params-grid');
  const fields = TEST_FIELDS[r.test_type] || [];
  const params = r.params || {};

  if (r.test_type === 'infections') {
    grid.style.gridTemplateColumns = 'repeat(2,1fr)';
    grid.innerHTML = fields.map(f => {
      const val   = params[f.key]?.value;
      const isPos = val === 'positive';
      const isEmpty = !val;
      return `<div style="padding:12px 14px;background:var(--surface2);border-radius:8px;border:1px solid var(--border)">
        <div class="muted small" style="margin-bottom:5px">${f.label}</div>
        <div style="font-weight:700;font-size:0.95rem;color:${isEmpty ? 'var(--muted)' : isPos ? 'var(--danger)' : 'var(--success)'}">
          ${isEmpty ? '—' : val.toUpperCase()}
        </div>
      </div>`;
    }).join('');
  } else {
    grid.innerHTML = fields.map(f => {
      const val     = params[f.key]?.value;
      const unit    = params[f.key]?.unit || f.unit || '';
      const isEmpty = !val;
      return `<div style="padding:12px 14px;background:var(--surface2);border-radius:8px;border:1px solid var(--border)">
        <div class="muted small" style="margin-bottom:5px">${f.label}${unit ? ` <span style="opacity:0.6">(${unit})</span>` : ''}</div>
        <div style="font-weight:700;font-size:0.95rem;color:${isEmpty ? 'var(--muted)' : 'var(--text)'}">
          ${isEmpty ? '—' : val}
        </div>
      </div>`;
    }).join('');
  }

  // Comments
  if (r.comments) {
    document.getElementById('comments-section').style.display = 'block';
    document.getElementById('comments-text').textContent = r.comments;
  }
});
