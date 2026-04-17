document.addEventListener('DOMContentLoaded', async () => {
  const user = getUser();
  if (!user || user.role !== 'admin') {
    showFlash('Admin access required.');
    setTimeout(() => window.location.href = 'login.html', 1000);
    return;
  }

  const select     = document.getElementById('patient-select');
  const searchInput = document.getElementById('patient-phone'); // reused for ID/phone search
  const nextBtn    = document.getElementById('next-btn');
  let allPatients  = [];

  async function loadPatients(q = '') {
    const url = q ? `/auth/patients?search=${encodeURIComponent(q)}` : '/auth/patients';
    const { ok, data } = await apiFetch(url);
    if (!ok) return;
    allPatients = data;
    select.innerHTML = data.length
      ? `<option value="">— Select a patient —</option>` +
        data.map(p => `<option value="${p.patient_id}" data-name="${p.full_name}">
          ${p.full_name} — ${p.patient_id}</option>`).join('')
      : `<option value="">No patients found</option>`;
  }

  loadPatients();

  // Live search in dropdown as admin types in the search box
  let searchTimer;
  searchInput?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    select.value = '';
    searchTimer = setTimeout(() => loadPatients(searchInput.value.trim()), 350);
  });

  select.addEventListener('change', () => { if (select.value) searchInput.value = ''; });

  nextBtn.addEventListener('click', async () => {
    sessionStorage.removeItem('lis_selected_patient');
    sessionStorage.removeItem('lis_selected_patient_name');

    const selectedId = select.value;
    const query      = searchInput.value.trim();

    if (selectedId) {
      const opt = select.options[select.selectedIndex];
      sessionStorage.setItem('lis_selected_patient', selectedId);
      sessionStorage.setItem('lis_selected_patient_name', opt.dataset.name || '');
      window.location.href = 'select-tests.html';

    } else if (query) {
      // Try exact match on patient_id, phone, or name from loaded list
      const norm  = query.replace(/\D/g,'');
      const match = allPatients.find(p =>
        p.patient_id.toLowerCase() === query.toLowerCase() ||
        p.phone.replace(/\D/g,'') === norm ||
        p.full_name.toLowerCase().includes(query.toLowerCase())
      );
      if (match) {
        sessionStorage.setItem('lis_selected_patient', match.patient_id);
        sessionStorage.setItem('lis_selected_patient_name', match.full_name);
        window.location.href = 'select-tests.html';
      } else {
        showFlash('No patient found. Try selecting from the dropdown.');
      }
    } else {
      showFlash('Please select a patient or search by name, phone, or Patient ID.');
    }
  });
});
