const KEY = 'opd_manager_v2';
const PIN_KEY = 'opd_owner_pin_v2';
const HUMAN_KEY = 'opd_human_ok';
const PAYMENTS = ['Pending', 'Cash', 'UPI', 'Card', 'Free'];
const $ = id => document.getElementById(id);
let db = loadDB();

/* ---------- start screen ---------- */
function showGate() {
  if (sessionStorage.getItem(HUMAN_KEY)) return document.documentElement.classList.add('verified');
  const gate = document.createElement('div');
  gate.className = 'gate';
  gate.innerHTML = '<div><h2>Welcome to OPD Manager</h2><p class="muted">Confirm you are a person to open the register.</p><button class="btn primary">I am not a robot</button></div>';
  document.body.appendChild(gate);
  const button = gate.querySelector('button');
  button.focus();
  button.onclick = e => {
    if (!e.isTrusted) return;
    button.disabled = true;
    button.textContent = 'Checking…';
    setTimeout(() => {
      sessionStorage.setItem(HUMAN_KEY, '1');
      document.documentElement.classList.add('verified');
      gate.remove();
    }, 600);
  };
}

/* ---------- storage and helpers ---------- */
function loadDB() {
  const raw = localStorage.getItem(KEY);
  try {
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.patients) && Array.isArray(data.visits)) return data;
  } catch {}
  if (raw) localStorage.setItem(KEY + '_damaged', raw); // keep a copy, never silently lose it
  return { patients: [], visits: [] };
}
function saveDB() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    alert('Could not save. Browser storage may be full or blocked.');
    return false;
  }
  renderAll();
  return true;
}
function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getPatient = id => db.patients.find(p => p.id === id) || {};
const makeId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random().toString(16).slice(2);
const total = list => money(list.reduce((sum, v) => sum + Number(v.fee || 0), 0));
const isPaid = v => v.payment !== 'Pending' && v.payment !== 'Free';
function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

/* ---------- screens ---------- */
function paymentCell(v) {
  const options = [...new Set([...PAYMENTS, v.payment])];
  return `<select class="pay${v.payment === 'Pending' ? '' : ' done'}" aria-label="Payment status" data-visit="${esc(v.id)}">${options.map(x => `<option${x === v.payment ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
}
const tokenCell = v => `<span class="token">${esc(v.token)}</span>`;
const feeCell = v => `<span>${money(v.fee)} <button class="btn light" aria-label="Edit fee" data-fee="${esc(v.id)}">Edit</button></span>`;
function editFee(id) {
  const visit = db.visits.find(v => v.id === id);
  if (!visit) return;
  const answer = prompt('Enter new fee (₹):', visit.fee);
  if (answer === null) return; // cancelled
  const fee = Number(answer.trim());
  if (!answer.trim() || !Number.isFinite(fee) || fee < 0) return toast('Enter a valid fee (0 or more).');
  visit.fee = fee;
  if (saveDB()) toast('Fee updated.');
}
function labelCells(body) {
  const heads = [...body.closest('table').querySelectorAll('th')].map(th => th.textContent);
  body.querySelectorAll('tr').forEach(tr => [...tr.cells].forEach((td, i) => { td.dataset.label = heads[i]; }));
}
function fill(rowsId, emptyId, html) {
  $(rowsId).innerHTML = html;
  labelCells($(rowsId));
  $(emptyId).style.display = html ? 'none' : 'block';
}
function renderDashboard() {
  if (!$('todayRows')) return;
  const list = db.visits.filter(v => v.date === today()).sort((a, b) => a.token - b.token);
  $('todayCount').textContent = new Set(list.map(v => v.patientId)).size;
  $('patientCount').textContent = db.patients.length;
  $('todayCash').textContent = total(list.filter(isPaid));
  $('todayPending').textContent = total(list.filter(v => v.payment === 'Pending'));
  fill('todayRows', 'todayEmpty', list.map(v => {
    const p = getPatient(v.patientId);
    return `<tr><td>${tokenCell(v)}</td><td>${esc(p.name || 'Unknown')}</td><td>${esc(p.age || '—')} / ${esc(p.sex || '—')}</td><td>${feeCell(v)}</td><td>${paymentCell(v)}</td></tr>`;
  }).join(''));
}
function renderPatients() {
  if (!$('patientRows')) return;
  const q = $('patientSearch').value.trim().toLowerCase();
  const list = db.patients
    .filter(p => `${p.name} ${p.mobile || ''}`.toLowerCase().includes(q))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  fill('patientRows', 'patientEmpty', list.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.mobile || '—')}</td><td>${esc(p.age || '—')} / ${esc(p.sex || '—')}</td><td>${db.visits.filter(v => v.patientId === p.id).length}</td><td><button class="btn light" data-view="${esc(p.id)}">View history</button> <button class="btn light" data-edit="${esc(p.id)}">Edit</button> <button class="btn danger" data-delete="${esc(p.id)}">Delete</button></td></tr>`).join(''));
}
function viewPatient(id, scroll = true) {
  const p = getPatient(id);
  if (!p.id) return $('patientDetail').classList.add('hidden');
  $('patientDetail').dataset.mode = '';
  const list = db.visits.filter(v => v.patientId === id).sort((a, b) => b.date.localeCompare(a.date));
  const el = $('patientDetail');
  el.classList.remove('hidden');
  el.innerHTML = `<h2>${esc(p.name)}</h2>
    <p class="muted">Mobile: ${esc(p.mobile || '—')}<br>Age: ${esc(p.age || '—')}<br>Sex: ${esc(p.sex || '—')}<br>Address: ${esc(p.address || '—')}</p>
    <div class="tablewrap"><table><thead><tr><th>Date</th><th>Token</th><th>Fee</th><th>Payment</th><th>Notes</th></tr></thead><tbody>
    ${list.map(v => `<tr><td>${esc(v.date)}</td><td>${tokenCell(v)}</td><td>${feeCell(v)}</td><td>${paymentCell(v)}</td><td>${esc(v.notes || '—')}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="actions"><a class="btn primary" href="new-visit.html?patient=${encodeURIComponent(id)}">Add visit</a><button class="btn light" data-edit="${esc(p.id)}">Edit</button> <button class="btn danger" data-delete="${esc(p.id)}">Delete</button><button class="btn light" data-close>Close</button></div>`;
  el.dataset.id = id;
  labelCells(el.querySelector('tbody'));
  if (scroll) el.scrollIntoView({ behavior: 'smooth' });
}
function reportList() {
  const from = $('fromDate').value, to = $('toDate').value;
  return db.visits
    .filter(v => (!from || v.date >= from) && (!to || v.date <= to))
    .sort((a, b) => b.date.localeCompare(a.date) || a.token - b.token);
}
function renderReports() {
  if (!$('reportRows')) return;
  const list = reportList();
  $('reportVisits').textContent = list.length;
  $('reportPaid').textContent = total(list.filter(isPaid));
  $('reportPending').textContent = total(list.filter(v => v.payment === 'Pending'));
  fill('reportRows', 'reportEmpty', list.map(v => `<tr><td>${esc(v.date)}</td><td>${tokenCell(v)}</td><td>${esc(getPatient(v.patientId).name || 'Unknown')}</td><td>${feeCell(v)}</td><td>${paymentCell(v)}</td></tr>`).join(''));
}
function renderAll() {
  renderDashboard();
  renderPatients();
  renderReports();
  const detail = $('patientDetail');
  if (detail && !detail.classList.contains('hidden') && detail.dataset.mode !== 'edit') viewPatient(detail.dataset.id, false);
}

/* ---------- edit and delete patient ---------- */
function editPatient(id) {
  const p = getPatient(id);
  if (!p.id) return;
  const el = $('patientDetail');
  const input = (key, label, type = 'text') => `<label for="e_${key}">${label}</label><input id="e_${key}" name="${key}" type="${type}" value="${esc(p[key])}">`;
  el.classList.remove('hidden');
  el.dataset.id = id;
  el.dataset.mode = 'edit';
  el.innerHTML = `<h2>Edit patient</h2><form>
    ${input('name', 'Name')}${input('mobile', 'Mobile', 'tel')}${input('age', 'Age')}
    <label for="e_sex">Sex</label><select id="e_sex" name="sex">${[...new Set(['', 'Male', 'Female', 'Other', p.sex || ''])].map(x => `<option value="${esc(x)}"${x === (p.sex || '') ? ' selected' : ''}>${esc(x || '—')}</option>`).join('')}</select>
    ${input('address', 'Address')}
    ${db.visits.filter(v => v.patientId === id).sort((a, b) => b.date.localeCompare(a.date)).map(v => `<label for="f_${esc(v.id)}">Fee (₹): ${esc(v.date)}, token ${esc(v.token)}</label><input id="f_${esc(v.id)}" data-visit-fee="${esc(v.id)}" type="number" min="0" step="any" required value="${esc(v.fee)}">`).join('')}
    <div class="actions"><button class="btn primary" type="submit">Save changes</button><button class="btn light" type="button" data-view="${esc(id)}">Cancel</button></div></form>`;
  el.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const info = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
    if (!info.name) return toast('Enter the patient name.');
    el.dataset.mode = '';
    Object.assign(p, info);
    e.target.querySelectorAll('[data-visit-fee]').forEach(field => {
      const visit = db.visits.find(v => v.id === field.dataset.visitFee);
      if (visit) visit.fee = Number(field.value);
    });
    if (saveDB()) toast('Patient updated.');
  };
  el.scrollIntoView({ behavior: 'smooth' });
}
function deletePatient(id) {
  const p = getPatient(id);
  if (!p.id || !ownerOK() || !confirm(`Delete ${p.name} and all of this patient's visits? This cannot be undone.`)) return;
  db.patients = db.patients.filter(x => x.id !== id);
  db.visits = db.visits.filter(v => v.patientId !== id);
  if ($('patientDetail').dataset.id === id) $('patientDetail').classList.add('hidden');
  if (saveDB()) toast('Patient deleted.');
}

/* ---------- CSV restore ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(value); value = ''; }
    else if (c === '\n') { row.push(value); rows.push(row); row = []; value = ''; }
    else if (c !== '\r') value += c;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}
function csvDate(s) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); // spreadsheet apps may save DD/MM/YYYY
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
function importCSV(text) {
  const [head, ...rows] = parseCSV(text);
  const names = (head || []).map(h => h.trim().toLowerCase());
  if (!['date', 'patient', 'fee'].every(h => names.includes(h))) throw Error();
  const patients = db.patients.map(p => ({ ...p })), visits = [...db.visits];
  let added = 0, skipped = 0, newPatients = 0;
  rows.forEach(row => {
    if (!row.some(x => x.trim())) return;
    const get = h => (row[names.indexOf(h)] || '').trim().replace(/^'(?=[=+\-@])/, '');
    const name = get('patient'), date = csvDate(get('date'));
    if (!name || (get('date') && !date)) return skipped++;
    const info = { name, mobile: get('mobile'), age: get('age'), sex: get('sex'), address: get('address') };
    let p = patients.find(x => x.name.toLowerCase() === name.toLowerCase() && (x.mobile || '') === info.mobile
      && (info.mobile || ((x.sex || '') === info.sex && String(x.age || '') === info.age)));
    if (!p) { patients.push(p = { id: makeId(), ...info, created: new Date().toISOString() }); newPatients++; }
    if (!date) return; // patient with no visits
    const token = Number(get('token')) || 0;
    if (visits.some(v => v.patientId === p.id && v.date === date && Number(v.token) === token)) return skipped++;
    const payment = PAYMENTS.find(x => x.toLowerCase() === get('payment').toLowerCase()) || 'Pending';
    visits.push({ id: makeId(), patientId: p.id, date, token, fee: Number(get('fee').replace(/[₹,]/g, '')) || 0, payment, notes: get('notes'), created: new Date().toISOString() });
    added++;
  });
  if (!confirm(`Add ${newPatients} patients and ${added} visits from this CSV? ${skipped} rows will be skipped.`)) return;
  db = { patients, visits };
  if (saveDB()) toast('CSV restored.');
}

/* ---------- new visit ---------- */
function setupForm() {
  const form = $('visitForm');
  if (!form) return;
  const fields = ['name', 'mobile', 'age', 'sex', 'address'];
  let chosen = getPatient(new URLSearchParams(location.search).get('patient'));
  fields.forEach(f => { if (chosen[f]) $(f).value = chosen[f]; });
  $('notes').value = '';
  $('visitDate').value = today();
  const box = document.createElement('div');
  box.className = 'matches wide';
  box.setAttribute('aria-live', 'polite');
  form.querySelector('.formgrid').prepend(box);
  const showChosen = () => {
    box.innerHTML = chosen.id ? `<p>Adding a visit for <b>${esc(chosen.name)}</b>. Changes to the details update this patient.</p><button type="button" class="btn light" data-new>Not this person</button>` : '';
  };
  const suggest = () => {
    if (chosen.id) return;
    const name = $('name').value.trim().toLowerCase(), mobile = $('mobile').value.trim();
    const found = db.patients.filter(p => (name.length > 1 && String(p.name).toLowerCase().includes(name)) || (mobile.length > 3 && String(p.mobile || '').startsWith(mobile))).slice(0, 4);
    box.innerHTML = found.length ? '<p>Already registered? Tap to use:</p>' + found.map(p => `<button type="button" class="btn light" data-use="${esc(p.id)}">${esc(p.name)}, ${esc(p.mobile || 'no mobile')}, age ${esc(p.age || '—')}</button>`).join('') : '';
  };
  $('name').addEventListener('input', suggest);
  $('mobile').addEventListener('input', suggest);
  box.addEventListener('click', e => {
    if (e.target.dataset.use) {
      chosen = getPatient(e.target.dataset.use);
      fields.forEach(f => { $(f).value = chosen[f] || ''; });
      showChosen();
    } else if ('new' in e.target.dataset) form.reset();
  });
  showChosen();
  form.addEventListener('reset', () => {
    chosen = {};
    showChosen();
    setTimeout(() => { $('visitDate').value = today(); });
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const info = Object.fromEntries(fields.map(f => [f, $(f).value.trim()]));
    if (!info.name) return toast('Enter the patient name.');
    // Family members often share a phone, so the name must match too.
    let p = chosen.id ? getPatient(chosen.id) : db.patients.find(x => info.mobile && x.mobile === info.mobile && x.name.toLowerCase() === info.name.toLowerCase());
    if (p) Object.assign(p, info);
    else db.patients.push(p = { id: makeId(), ...info, created: new Date().toISOString() });
    const date = $('visitDate').value;
    const token = Math.max(0, ...db.visits.filter(v => v.date === date).map(v => Number(v.token) || 0)) + 1;
    db.visits.push({ id: makeId(), patientId: p.id, date, token, fee: Number($('fee').value || 0), payment: $('payment').value, notes: $('notes').value.trim(), created: new Date().toISOString() });
    form.querySelector('[type=submit]').disabled = true; // stops double saves
    if (!saveDB()) { // keep what was typed so it can be saved again
      db = loadDB();
      form.querySelector('[type=submit]').disabled = false;
      return;
    }
    sessionStorage.setItem('opd_flash', `Visit saved. OPD token ${token}`);
    location.href = 'index.html';
  });
}

/* ---------- backup, PIN and erase ---------- */
function download(name, data, type) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([data], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportJSON() {
  download(`opd-backup-${today()}.json`, JSON.stringify({ version: 2, exported: new Date().toISOString(), ...db }, null, 2), 'application/json');
  localStorage.setItem('opd_last_backup', String(Date.now()));
}
function exportCSV() {
  const rows = [['Date', 'Token', 'Patient', 'Mobile', 'Age', 'Sex', 'Fee', 'Payment', 'Notes', 'Address']];
  (($('fromDate')) ? reportList() : db.visits).forEach(v => {
    const p = getPatient(v.patientId);
    rows.push([v.date, v.token, p.name, p.mobile, p.age, p.sex, v.fee, v.payment, v.notes, p.address]);
  });
  if (!$('fromDate')) db.patients.filter(p => !db.visits.some(v => v.patientId === p.id))
    .forEach(p => rows.push(['', '', p.name, p.mobile, p.age, p.sex, '', '', '', p.address]));
  // A leading quote stops spreadsheet apps running a cell as a formula.
  const cell = x => '"' + String(x ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
  download(`opd-visits-${today()}.csv`, '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}
async function restoreBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (/\.csv$/i.test(file.name)) {
      importCSV(await file.text());
      e.target.value = '';
      return;
    }
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.patients) || !Array.isArray(data.visits)) throw Error();
    if (!data.patients.every(p => p && p.id && typeof p.name === 'string') || !data.visits.every(v => v && v.id && typeof v.date === 'string')) throw Error();
    if ((!db.patients.length || ownerOK()) && confirm('Replace current records with this backup?')) {
      db = { patients: data.patients, visits: data.visits };
      if (saveDB()) toast('Backup restored.');
    }
  } catch {
    toast('This is not a valid OPD backup file.');
  }
  e.target.value = '';
}
function ownerOK() {
  let saved = localStorage.getItem(PIN_KEY);
  if (!saved) {
    const pin = prompt('Create an owner PIN (at least 4 characters):');
    if (!pin || pin.length < 4) return false;
    localStorage.setItem(PIN_KEY, pin);
    saved = pin;
  }
  return prompt('Enter owner PIN:') === saved;
}
function changePin() {
  if (!ownerOK()) return;
  const pin = prompt('Enter new owner PIN (at least 4 characters):');
  if (pin && pin.length >= 4) {
    localStorage.setItem(PIN_KEY, pin);
    toast('PIN changed.');
  }
}
function clearAll() {
  if (!ownerOK() || !confirm('Permanently erase all patients and visits? Export a backup first.')) return;
  db = { patients: [], visits: [] };
  localStorage.removeItem(KEY + '_damaged');
  if (saveDB()) toast('Local records erased.');
}

/* ---------- start ---------- */
document.addEventListener('click', e => {
  if (e.target.dataset.view) viewPatient(e.target.dataset.view);
  if (e.target.dataset.edit) editPatient(e.target.dataset.edit);
  if (e.target.dataset.delete) deletePatient(e.target.dataset.delete);
  if (e.target.dataset.fee) editFee(e.target.dataset.fee);
  if ('close' in e.target.dataset) $('patientDetail').classList.add('hidden');
});
document.addEventListener('change', e => {
  const visit = db.visits.find(v => v.id === e.target.dataset.visit);
  if (visit) {
    visit.payment = e.target.value;
    if (saveDB()) toast('Payment updated.');
  }
});
window.addEventListener('storage', () => { db = loadDB(); renderAll(); });
if ($('restoreFile')) $('restoreFile').addEventListener('change', restoreBackup);
if ($('fromDate')) {
  $('fromDate').value = today().slice(0, 8) + '01';
  $('toDate').value = today();
}
function backupReminder() {
  const note = document.querySelector('.notice');
  if (!$('todayRows') || !note || !db.visits.length) return;
  if (Date.now() - Number(localStorage.getItem('opd_last_backup') || 0) > 7 * 864e5)
    note.innerHTML = 'No full backup in the last 7 days. <a href="settings.html">Back up now</a>';
}
if ($('fromDate')) ['fromDate', 'toDate'].forEach(id => $(id).addEventListener('change', renderReports));
showGate();
setupForm();
backupReminder();
renderAll();
const flash = sessionStorage.getItem('opd_flash');
if (flash) {
  toast(flash);
  sessionStorage.removeItem('opd_flash');
}
