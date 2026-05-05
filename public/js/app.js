let account = null;
const fullCache = {};
const loaded = {};

const KEY_STORAGE = 'stripe_dashboard_key_v1';
function getKey() { return localStorage.getItem(KEY_STORAGE) || ''; }
function setKey(k) { localStorage.setItem(KEY_STORAGE, k); }
function clearKey() { localStorage.removeItem(KEY_STORAGE); for (const k in fullCache) delete fullCache[k]; for (const k in loaded) delete loaded[k]; }

function fmt(cents, currency = 'usd') {
  if (cents == null) return '--';
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: 2 }).format(cents / 100); }
  catch { return (cents / 100).toFixed(2) + ' ' + currency.toUpperCase(); }
}
function fmtDate(ts) {
  if (!ts) return '--';
  const d = new Date(ts * 1000); if (isNaN(d)) return '--';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function shortDate(ts) {
  if (!ts) return '--';
  const d = new Date(ts * 1000); if (isNaN(d)) return '--';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function monthKey(ts) { const d = new Date(ts * 1000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function yearKey(ts) { return new Date(ts * 1000).getFullYear(); }
function monthLabel(key) { const [y, m] = key.split('-'); const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return months[parseInt(m)] + ' ' + y; }

function statusBadge(s) { if (!s) return '<span class="status">--</span>'; return `<span class="status ${s.replace(/\s+/g, '_').toLowerCase()}">${s.replace(/_/g, ' ')}</span>`; }
function truncId(id) { return id && id.length > 22 ? id.substring(0, 20) + '...' : id || '--'; }
function esc(s) { if (!s) return ''; const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function loadingHtml(msg = 'Loading...') { return `<div class="loading-container"><div class="spinner"></div><span>${msg}</span></div>`; }
function emptyHtml(msg = 'No data found') { return `<div class="empty"><p>${msg}</p></div>`; }
function errorHtml(msg) { return `<div class="error-msg">${esc(msg)}</div>`; }
function exportBtn(type) { return `<button class="btn btn-sm" onclick="downloadCsv('${type}')">CSV</button>`; }

async function api(path) {
  const headers = {};
  const k = getKey(); if (k) headers['X-Stripe-Key'] = k;
  const res = await fetch('/api/' + path, { headers });
  const body = await res.json().catch(() => ({ error: { message: 'Invalid response' } }));
  if (res.status === 401 && getKey()) { handleAuthFail(); throw new Error('Stripe key was rejected. Please re-enter.'); }
  if (!res.ok) throw new Error(body.error?.message || `HTTP ${res.status}`);
  return body;
}

async function apiWrite(path, body = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const k = getKey(); if (k) headers['X-Stripe-Key'] = k;
  const res = await fetch('/api/' + path, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({ error: { message: 'Invalid response' } }));
  if (res.status === 401 && getKey()) { handleAuthFail(); throw new Error('Stripe key was rejected. Please re-enter.'); }
  if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
  return data;
}

async function downloadCsv(type) {
  try {
    const headers = {}; const k = getKey(); if (k) headers['X-Stripe-Key'] = k;
    const res = await fetch('/api/export/' + type, { headers });
    if (!res.ok) throw new Error('Export failed: ' + res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `stripe_${type}_${Date.now()}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  } catch (e) { toast(e.message, 'error'); }
}

function fetchAllSSE(endpoint, onProgress) {
  return new Promise((resolve, reject) => {
    const k = getKey();
    const sep = endpoint.includes('?') ? '&' : '?';
    const url = '/api/' + endpoint + '/all' + (k ? `${sep}_k=${encodeURIComponent(k)}` : '');
    const es = new EventSource(url);
    let resolved = false;
    const timeout = setTimeout(() => { if (!resolved) { es.close(); reject(new Error('Timeout: 120s')); } }, 120000);
    es.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'progress' && onProgress) onProgress(msg.count, msg.page);
        if (msg.type === 'done') { resolved = true; clearTimeout(timeout); es.close(); resolve(msg.data || []); }
        if (msg.type === 'error') { resolved = true; clearTimeout(timeout); es.close(); reject(new Error(msg.message)); }
      } catch (_) { }
    };
    es.onerror = () => { if (!resolved) { clearTimeout(timeout); es.close(); reject(new Error('SSE connection error')); } };
  });
}

function buildChart(items, amountKey = 'amount', currencyKey = 'currency') {
  const byMonth = {};
  items.forEach(i => {
    const mk = monthKey(i.created);
    if (!byMonth[mk]) byMonth[mk] = { total: 0, count: 0, currency: i[currencyKey] || 'usd' };
    byMonth[mk].total += Math.abs(i[amountKey] || 0);
    byMonth[mk].count++;
  });
  const keys = Object.keys(byMonth).sort();
  if (!keys.length) return '<div style="padding:20px;text-align:center;color:var(--text-light)">No data</div>';
  const maxVal = Math.max(...keys.map(k => byMonth[k].total), 1);
  let bars = '', labels = '';
  keys.forEach(k => {
    const h = Math.max(byMonth[k].total / maxVal * 100, 2);
    bars += `<div class="chart-bar" style="height:${h}%"><div class="tooltip">${monthLabel(k)}<br>${fmt(byMonth[k].total, byMonth[k].currency)}<br>${byMonth[k].count} txns</div></div>`;
    labels += `<span>${keys.length <= 48 ? k.split('-')[1] : ''}${keys.length <= 24 ? '/' + k.split('-')[0].slice(2) : ''}</span>`;
  });
  return `<div class="chart-container">${bars}</div><div class="chart-labels">${labels}</div>`;
}

function buildYearly(items, amountKey = 'amount', currencyKey = 'currency') {
  const byYear = {};
  items.forEach(i => {
    const y = yearKey(i.created);
    if (!byYear[y]) byYear[y] = { total: 0, count: 0, currency: i[currencyKey] || 'usd' };
    byYear[y].total += Math.abs(i[amountKey] || 0);
    byYear[y].count++;
  });
  const keys = Object.keys(byYear).sort();
  if (!keys.length) return '';
  return `<div class="yearly-grid">${keys.map(y => `<div class="year-card"><div class="year">${y}</div><div class="amount">${fmt(byYear[y].total, byYear[y].currency)}</div><div class="count">${byYear[y].count.toLocaleString()} txns</div></div>`).join('')}</div>`;
}

function progressHtml(id) {
  return `<div class="progress-wrap" id="${id}-progress"><div style="display:flex;align-items:center;gap:12px"><div class="spinner"></div><span id="${id}-text">Fetching all records...</span></div><div class="progress-bar"><div class="fill" id="${id}-bar" style="width:0%"></div></div><div class="progress-text" id="${id}-count">Starting...</div></div>`;
}
function updateProgress(id, count, page) {
  const el = document.getElementById(id + '-count'), bar = document.getElementById(id + '-bar');
  if (el) el.textContent = `${count.toLocaleString()} records (page ${page})`;
  if (bar) bar.style.width = Math.min(95, page * 2) + '%';
}

function searchable(tableId, items, renderRows) {
  const input = document.getElementById(tableId + '-search');
  if (!input) return;
  input.addEventListener('input', function () {
    const q = this.value.toLowerCase();
    const tbody = document.getElementById(tableId + '-tbody');
    if (!q) { tbody.innerHTML = renderRows(items); return; }
    const filtered = items.filter(i => JSON.stringify(i).toLowerCase().includes(q));
    tbody.innerHTML = filtered.length ? renderRows(filtered) : '<tr><td colspan="20" style="text-align:center;padding:24px;color:var(--text-secondary)">No matches</td></tr>';
  });
}

function genericTable(items, title, headers, rowFn, searchId) {
  const renderRows = (list) => list.map(rowFn).join('');
  return `
    <div class="panel">
      <div class="panel-header"><h3>${title}</h3><span class="count">${items.length.toLocaleString()}</span>
        ${searchId ? `<div class="panel-actions"><input type="text" class="search-input" id="${searchId}-search" placeholder="Search..."></div>` : ''}
      </div>
      ${items.length ? `<div class="table-scroll"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody id="${searchId ? searchId + '-tbody' : ''}">${renderRows(items)}</tbody></table></div>` : emptyHtml('No data')}
    </div>`;
}

function kvPanel(title, pairs) {
  return `<div class="panel"><div class="panel-header"><h3>${title}</h3></div>
    <div style="padding:16px 20px">${pairs.map(([k, v]) => `<div class="kv-row"><span class="kv-label">${esc(k)}</span><span class="kv-value">${v}</span></div>`).join('')}</div></div>`;
}

async function autoLoadPage(pageName, endpoint, prefix, renderFn) {
  const el = document.getElementById('page-' + pageName);
  if (fullCache[pageName]) { renderFn(el, fullCache[pageName]); return; }
  el.innerHTML = progressHtml(prefix);
  try {
    const items = await fetchAllSSE(endpoint, (c, p) => updateProgress(prefix, c, p));
    fullCache[pageName] = items;
    const badge = document.getElementById('nav-' + pageName + '-count');
    if (badge && items.length) badge.textContent = items.length.toLocaleString();
    renderFn(el, items);
  } catch (e) { el.innerHTML = errorHtml(e.message); }
}

async function simpleLoad(pageName, endpoint, renderFn) {
  const el = document.getElementById('page-' + pageName);
  el.innerHTML = loadingHtml();
  try {
    const data = await api(endpoint);
    renderFn(el, data);
  } catch (e) { el.innerHTML = errorHtml(e.message); }
}

const pageTitles = {
  home: 'Home', payments: 'Payments', balances: 'Balances', customers: 'Customers',
  payouts: 'Payouts', disputes: 'Disputes', subscriptions: 'Subscriptions', invoices: 'Invoices',
  products: 'Products', prices: 'Prices', coupons: 'Coupons & Promos', checkout: 'Checkout Sessions',
  payment_links: 'Payment Links', setup_intents: 'Setup Intents', refunds: 'Refunds',
  credit_notes: 'Credit Notes', team: 'Team', bank: 'Bank Accounts', webhooks: 'Webhooks',
  events: 'Events', radar: 'Radar & Fraud', tax: 'Tax', reporting: 'Reporting',
  terminal: 'Terminal', climate: 'Climate', files: 'Files',
  payment_method_domains: 'Payment Method Domains',
  payment_method_configurations: 'Payment Method Configurations',
  apple_pay_domains: 'Apple Pay Domains'
};

function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page)?.classList.add('active');
  document.querySelector(`.nav-item[data-page="${page}"]`)?.classList.add('active');
  document.getElementById('pageTitle').textContent = pageTitles[page] || page;
  if (!loaded[page] || page === 'home') { loaded[page] = true; loaders[page]?.(); }
}

function toast(msg, kind = 'info') {
  const el = document.createElement('div');
  el.className = 'toast toast-' + kind;
  el.textContent = msg;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 250); }, 4500);
}

function handleAuthFail() {
  clearKey();
  showSetup('The stored key was rejected by Stripe. Please enter a valid key.');
}

function renderKeyDisplay() {
  const k = getKey();
  const el = document.getElementById('keyDisplay');
  if (!el) return;
  if (!k) { el.textContent = 'no key'; return; }
  el.textContent = k.slice(0, 8) + '...' + k.slice(-4);
}

function showSetup(message = '') {
  document.getElementById('setupModal').style.display = 'flex';
  document.getElementById('appShell').style.display = 'none';
  const msgEl = document.getElementById('setupMessage');
  if (msgEl) msgEl.textContent = message;
  setTimeout(() => document.getElementById('setupKeyInput')?.focus(), 50);
}
function hideSetup() {
  document.getElementById('setupModal').style.display = 'none';
  document.getElementById('appShell').style.display = '';
}

async function submitSetupKey() {
  const input = document.getElementById('setupKeyInput');
  const btn = document.getElementById('setupSubmitBtn');
  const result = document.getElementById('setupResult');
  const key = (input.value || '').trim();
  if (!key.startsWith('sk_')) { result.innerHTML = '<span class="text-red">Key must start with sk_live_ or sk_test_</span>'; return; }
  btn.disabled = true; btn.textContent = 'Validating...';
  result.textContent = '';
  try {
    const resp = await fetch('/api/key/validate', {
      method: 'POST', headers: { 'X-Stripe-Key': key, 'Content-Type': 'application/json' }, body: '{}'
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error?.message || 'Validation failed');
    setKey(key);
    result.innerHTML = `<span class="text-green">OK &mdash; ${esc(data.account.business_name || data.account.id)} (${esc(data.mode)})</span>`;
    setTimeout(() => { hideSetup(); init(); }, 600);
  } catch (e) {
    result.innerHTML = `<span class="text-red">${esc(e.message)}</span>`;
  } finally {
    btn.disabled = false; btn.textContent = 'Save and continue';
  }
}

function openSettings() {
  const k = getKey();
  document.getElementById('settingsKey').textContent = k ? (k.slice(0, 8) + '...' + k.slice(-4)) : 'not set';
  document.getElementById('settingsModal').style.display = 'flex';
}
function closeSettings() { document.getElementById('settingsModal').style.display = 'none'; }
function settingsClearKey() {
  if (!confirm('Clear the stored Stripe key? You will be asked to enter it again.')) return;
  clearKey();
  closeSettings();
  showSetup('Stripe key cleared. Enter a new key to continue.');
}
function settingsChangeKey() {
  closeSettings();
  showSetup('Enter a different Stripe key.');
}

async function init() {
  if (!getKey()) { showSetup(); return; }
  hideSetup();
  renderKeyDisplay();
  try {
    const acct = await api('account');
    account = acct;
    document.getElementById('accountName').textContent = acct.business_profile?.name || acct.settings?.dashboard?.display_name || 'Stripe Account';
  } catch { document.getElementById('accountName').textContent = 'Error'; }
  loaders.home();
}
document.addEventListener('DOMContentLoaded', init);
