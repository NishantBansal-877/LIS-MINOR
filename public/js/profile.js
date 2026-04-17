// ── Accordion toggle ────────────────────────────────────────────────────────
function toggleAcc(id) {
  document.getElementById(id).classList.toggle('open');
}

// ── Profile state ───────────────────────────────────────────────────────────
let _profile  = null;
let _isAdmin  = false;
let _editing  = false;

// Field definitions: { key, label, editable: 'admin'|'patient'|false, type }
const FIELDS = [
  { key:'full_name',  label:'Full Name',    editable:'admin',   type:'text' },
  { key:'patient_id', label:'Patient ID',   editable:false,     type:'text' },
  { key:'phone',      label:'Phone',        editable:'admin',   type:'tel' },
  { key:'email',      label:'Email',        editable:'both',    type:'email' },
  { key:'gender',     label:'Gender',       editable:'both',    type:'select', options:['male','female','other'] },
  { key:'created_at', label:'Member Since', editable:false,     type:'date' },
];

document.addEventListener('DOMContentLoaded', async () => {
  const user = getUser();
  if (!user) { window.location.href = 'login.html'; return; }
  _isAdmin = user.role === 'admin';

  document.getElementById('back-btn').href = _isAdmin ? 'admin-dashboard.html' : 'user-dashboard.html';
  document.getElementById('profile-role-label').textContent = _isAdmin ? 'Administrator Account' : 'Patient Account';

  // Load profile
  const { ok, data } = await apiFetch('/auth/me');
  if (!ok) { showFlash('Failed to load profile.'); return; }
  _profile = data;
  renderDetails();

  // Show admin section
  if (_isAdmin) {
    document.getElementById('acc-reset').style.display = 'block';
    loadPatientDropdown();
  }

  // ── Change password ──────────────────────────────────────────────────────
  document.getElementById('cp-btn').addEventListener('click', async () => {
    const current = document.getElementById('cp-current').value;
    const newPwd  = document.getElementById('cp-new').value;
    const confirm = document.getElementById('cp-confirm').value;
    if (!current || !newPwd || !confirm) { showFlash('All fields are required.'); return; }
    if (newPwd !== confirm)              { showFlash('Passwords do not match.'); return; }
    if (newPwd.length < 6)              { showFlash('Min. 6 characters.'); return; }

    const btn = document.getElementById('cp-btn');
    btn.disabled = true; btn.textContent = 'Updating…';
    const { ok, data } = await apiFetch('/auth/change-password', {
      method:'POST', body: JSON.stringify({ current_password:current, new_password:newPwd })
    });
    btn.disabled = false; btn.textContent = 'Update Password';
    if (ok) {
      showFlash('Password changed!', 'success');
      ['cp-current','cp-new','cp-confirm'].forEach(id => document.getElementById(id).value = '');
    } else showFlash(data.error || 'Failed.');
  });

  // ── Reset patient password ───────────────────────────────────────────────
  document.getElementById('rp-btn')?.addEventListener('click', async () => {
    const pid    = document.getElementById('rp-select').value;
    const newPwd = document.getElementById('rp-new').value.trim();
    const conf   = document.getElementById('rp-confirm').value.trim();
    if (!pid)              { showFlash('Select a patient.'); return; }
    if (!newPwd || !conf)  { showFlash('Enter and confirm the new password.'); return; }
    if (newPwd !== conf)   { showFlash('Passwords do not match.'); return; }
    if (newPwd.length < 6) { showFlash('Min. 6 characters.'); return; }
    const name = document.getElementById('rp-select').options[document.getElementById('rp-select').selectedIndex].text.split('—')[0].trim();
    if (!confirm(`Reset password for ${name}?\n\nNew password: ${newPwd}\n\nShare this with the patient.`)) return;

    const btn = document.getElementById('rp-btn');
    btn.disabled = true; btn.textContent = 'Resetting…';
    const { ok, data } = await apiFetch('/auth/reset-patient-password', {
      method:'POST', body: JSON.stringify({ patient_id:pid, new_password:newPwd })
    });
    btn.disabled = false; btn.textContent = 'Reset Patient Password';
    if (ok) {
      showFlash('Password reset! Share the new password with the patient.', 'success');
      document.getElementById('rp-new').value = '';
      document.getElementById('rp-confirm').value = '';
      document.getElementById('rp-select').value = '';
    } else showFlash(data.error || 'Failed.');
  });
});

// ── Render detail rows ───────────────────────────────────────────────────────
function renderDetails() {
  const body = document.getElementById('details-body');
  body.innerHTML = FIELDS.map(f => {
    let displayVal = _profile[f.key] || '—';
    if (f.key === 'created_at' && _profile.created_at)
      displayVal = new Date(_profile.created_at).toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});
    if (f.key === 'gender') displayVal = _profile.gender ? _profile.gender.charAt(0).toUpperCase() + _profile.gender.slice(1) : '—';
    if (f.key === 'email')  displayVal = _profile.email || 'Not provided';

    const canEdit = f.editable === 'both' || (f.editable === 'admin' && _isAdmin);

    let inputHtml = '';
    if (canEdit) {
      if (f.type === 'select') {
        inputHtml = `<select class="form-input edit-input" id="edit-${f.key}" style="padding:7px 10px;font-size:0.9rem">
          <option value="">Not specified</option>
          ${f.options.map(o => `<option value="${o}" ${_profile[f.key]===o?'selected':''}>${o.charAt(0).toUpperCase()+o.slice(1)}</option>`).join('')}
        </select>`;
      } else {
        inputHtml = `<input class="form-input edit-input" id="edit-${f.key}" type="${f.type}" value="${_profile[f.key]||''}" style="padding:7px 10px;font-size:0.9rem" />`;
      }
    }

    return `<div class="detail-row" id="row-${f.key}">
      <div class="detail-label">${f.label}</div>
      <div style="flex:1">
        <div class="detail-value" style="${f.key==='patient_id'?'font-family:DM Mono,monospace;color:var(--accent);font-size:0.88rem':''}">${displayVal}</div>
        ${inputHtml}
      </div>
    </div>`;
  }).join('');
}

// ── Edit toggle ──────────────────────────────────────────────────────────────
function toggleEdit() {
  _editing = !_editing;
  const editBtn     = document.getElementById('edit-btn');
  const editActions = document.getElementById('edit-actions');

  FIELDS.forEach(f => {
    const canEdit = f.editable === 'both' || (f.editable === 'admin' && _isAdmin);
    if (!canEdit) return;
    const row = document.getElementById(`row-${f.key}`);
    if (row) row.classList.toggle('editing', _editing);
  });

  if (_editing) {
    editBtn.textContent = 'Cancel';
    editBtn.className   = 'btn btn-ghost';
    editActions.style.display = 'flex';
  } else {
    cancelEdit();
  }
}

function cancelEdit() {
  _editing = false;
  document.getElementById('edit-btn').textContent = 'Edit';
  document.getElementById('edit-actions').style.display = 'none';
  FIELDS.forEach(f => {
    const row = document.getElementById(`row-${f.key}`);
    if (row) row.classList.remove('editing');
  });
  // Restore input values to current profile
  FIELDS.forEach(f => {
    const inp = document.getElementById(`edit-${f.key}`);
    if (inp) inp.value = _profile[f.key] || '';
  });
}

async function saveProfile() {
  const payload = {};
  FIELDS.forEach(f => {
    const canEdit = f.editable === 'both' || (f.editable === 'admin' && _isAdmin);
    if (!canEdit) return;
    const inp = document.getElementById(`edit-${f.key}`);
    if (inp) payload[f.key] = inp.value.trim();
  });

  const saveBtn = document.getElementById('save-btn');
  saveBtn.disabled = true; saveBtn.textContent = 'Saving…';

  const { ok, data } = await apiFetch('/auth/me', {
    method:'PUT', body: JSON.stringify(payload)
  });

  saveBtn.disabled = false; saveBtn.textContent = 'Save Changes';

  if (ok) {
    _profile = { ..._profile, ...data.user };
    // Update localStorage so nav reflects name change
    const stored = getUser();
    if (stored) {
      stored.full_name = _profile.full_name;
      localStorage.setItem('lis_user', JSON.stringify({ ...stored, ...data.user }));
    }
    cancelEdit();
    renderDetails();
    showFlash('Profile updated!', 'success');
  } else showFlash(data.error || 'Failed to save.');
}

async function loadPatientDropdown() {
  const sel = document.getElementById('rp-select');
  const { ok, data } = await apiFetch('/auth/patients');
  if (ok && data.length) {
    sel.innerHTML = `<option value="">— Select a patient —</option>` +
      data.map(p => `<option value="${p.patient_id}">${p.full_name} — ${p.patient_id}</option>`).join('');
  } else {
    sel.innerHTML = `<option value="">No registered patients</option>`;
  }
}
