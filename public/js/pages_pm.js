const PMD_METHODS = ['apple_pay', 'google_pay', 'link', 'paypal', 'klarna', 'amazon_pay'];

const PMD_HIDDEN_IDS = new Set([
  'pmd_1TTfgtGMNrLDEoFKctJjLeu0'
]);

const PMC_ALL_METHODS = [
  'card', 'apple_pay', 'google_pay', 'link', 'paypal', 'klarna', 'amazon_pay', 'afterpay_clearpay',
  'sepa_debit', 'bacs_debit', 'us_bank_account', 'ideal', 'bancontact', 'eps', 'giropay', 'p24',
  'sofort', 'blik', 'cashapp', 'revolut_pay', 'alipay', 'wechat_pay', 'multibanco', 'mb_way',
  'twint', 'satispay', 'billie', 'bizum', 'cartes_bancaires', 'crypto', 'customer_balance',
  'kakao_pay', 'kr_card', 'naver_pay', 'oxxo', 'pay_by_bank', 'payco', 'pix', 'samsung_pay', 'upi'
];

const pmcUnlocked = new Set();

async function pmSimpleLoad(pageName, endpoint, renderFn) {
  const el = document.getElementById('page-' + pageName);
  el.innerHTML = loadingHtml();
  try {
    const data = await api(endpoint);
    const badge = document.getElementById('nav-' + pageName + '-count');
    if (badge && data.data) badge.textContent = data.data.length;
    renderFn(el, data);
  } catch (e) { el.innerHTML = errorHtml(e.message); }
}

async function pmReload(pageName) {
  if (loaders[pageName]) await loaders[pageName]();
}

function pmStatusCell(status) {
  if (!status) return '<span class="status">--</span>';
  if (status === 'active') return '<span class="status active">active</span>';
  if (status === 'inactive') return '<span class="status canceled">inactive</span>';
  return `<span class="status pending">${esc(status)}</span>`;
}

async function pmdAdd() {
  const input = document.getElementById('pmd-new-domain');
  const btn = document.getElementById('pmd-add-btn');
  const domain = (input.value || '').trim();
  if (!domain) { toast('Enter a domain name', 'error'); return; }
  btn.disabled = true; btn.textContent = 'Adding...';
  try {
    const r = await apiWrite('payment_method_domains', { domain_name: domain });
    toast(`Added ${r.domain_name}`, 'success');
    input.value = '';
    await pmReload('payment_method_domains');
  } catch (e) { toast(e.message, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Add domain'; }
}

async function pmdToggle(id, enabled, btn) {
  if (!confirm(`${enabled ? 'Enable' : 'Disable'} this domain on Stripe?`)) return;
  btn.disabled = true;
  try {
    await apiWrite(`payment_method_domains/${id}`, { enabled });
    toast(`Domain ${enabled ? 'enabled' : 'disabled'}`, 'success');
    await pmReload('payment_method_domains');
  } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
}

async function pmdValidate(id, btn) {
  btn.disabled = true; btn.textContent = '...';
  try {
    await apiWrite(`payment_method_domains/${id}/validate`, {});
    toast('Re-validated with Stripe', 'success');
    await pmReload('payment_method_domains');
  } catch (e) { toast(e.message, 'error'); btn.disabled = false; btn.textContent = 'Revalidate'; }
}

function renderPaymentMethodDomains(el, body) {
  const all = body.data || [];
  const items = all.filter(d => !PMD_HIDDEN_IDS.has(d.id));
  const enabled = items.filter(d => d.enabled).length;
  const livemode = items.filter(d => d.livemode).length;
  const perMethodActive = {};
  PMD_METHODS.forEach(m => { perMethodActive[m] = items.filter(d => d[m]?.status === 'active').length; });

  const summary = PMD_METHODS.map(m =>
    `<span class="status">${m.replace(/_/g, ' ')}: <b>${perMethodActive[m]}/${items.length}</b></span>`
  ).join(' ');

  const headers = ['Domain', 'Enabled', 'Created', ...PMD_METHODS.map(m => m.replace(/_/g, ' ')), 'Actions', 'ID'];
  const rowFn = d => `
    <tr>
      <td><b>${esc(d.domain_name)}</b>${d.livemode ? '' : ' <span class="status pending">test</span>'}</td>
      <td>${d.enabled ? '<span class="status active">on</span>' : '<span class="status canceled">off</span>'}</td>
      <td>${shortDate(d.created)}</td>
      ${PMD_METHODS.map(m => `<td>${pmStatusCell(d[m]?.status)}</td>`).join('')}
      <td><div class="btn-row">
        ${d.enabled
          ? `<button class="btn-sm danger" onclick="pmdToggle('${d.id}', false, this)">Disable</button>`
          : `<button class="btn-sm primary" onclick="pmdToggle('${d.id}', true, this)">Enable</button>`}
        <button class="btn-sm" onclick="pmdValidate('${d.id}', this)">Revalidate</button>
      </div></td>
      <td class="mono">${truncId(d.id)}</td>
    </tr>`;

  const addForm = `
    <div class="add-domain-form">
      <input id="pmd-new-domain" type="text" placeholder="example.com (no http://, no path)" />
      <button id="pmd-add-btn" class="btn-sm primary" onclick="pmdAdd()">Add domain</button>
      <span style="font-size:12px;color:var(--text-secondary)">Stripe will attempt validation immediately. Note: Stripe API does not support deletion — only Disable.</span>
    </div>`;

  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total Domains</div><div class="stat-value">${items.length}</div></div>
      <div class="stat-card"><div class="stat-label">Enabled</div><div class="stat-value text-green">${enabled}</div></div>
      <div class="stat-card"><div class="stat-label">Disabled</div><div class="stat-value text-red">${items.length - enabled}</div></div>
      <div class="stat-card"><div class="stat-label">Live mode</div><div class="stat-value">${livemode}</div></div>
    </div>
    <div class="panel"><div class="panel-header"><h3>Active per method</h3></div>
      <div class="summary-row" style="flex-wrap:wrap;gap:8px;padding:14px 20px">${summary}</div>
    </div>
    <div class="panel">
      <div class="panel-header"><h3>Add a domain</h3></div>
      ${addForm}
    </div>
    ${genericTable(items, 'Payment Method Domains', headers, rowFn, 'pmd')}`;
  searchable('pmd', items, list => list.map(rowFn).join(''));
}

function pmcDefaultBanner(items) {
  const ownDefault = items.find(c => c.is_default && !c.application);
  if (!ownDefault) return '';
  const onMethods = PMC_ALL_METHODS.filter(m => ownDefault[m]?.display_preference?.value === 'on');
  return `
    <div class="pmc-default-banner">
      <span class="star">*</span>
      <div>
        <div><b>Active for direct API integrations:</b> <span class="mono">${esc(ownDefault.id)}</span> &mdash; "${esc(ownDefault.name)}"</div>
        <div style="color:var(--text-secondary);margin-top:4px">When you call Stripe Checkout / Payment Element / PaymentIntents from your eshop without specifying <code>payment_method_configuration</code>, this configuration's ${onMethods.length} enabled methods are used: ${onMethods.map(m => m.replace(/_/g, ' ')).join(', ')}.</div>
        <div style="color:var(--text-secondary);margin-top:4px;font-size:12px">Connect-app-managed defaults below only apply when those installed apps make API calls on your behalf.</div>
      </div>
    </div>`;
}

async function pmcToggle(pmcId, method, currentValue, badgeEl) {
  if (badgeEl.classList.contains('locked')) {
    if (!confirm('This configuration is managed by an installed Connect app. Editing it may break that app. Continue anyway?')) return;
    pmcUnlocked.add(pmcId);
    badgeEl.classList.remove('locked');
  }
  const next = currentValue === 'on' ? 'off' : 'on';
  if (!confirm(`Set "${method.replace(/_/g, ' ')}" to ${next.toUpperCase()} on this configuration?\n\nThis is a LIVE setting that affects checkout right away.`)) return;
  badgeEl.style.opacity = '0.5';
  try {
    await apiWrite(`payment_method_configurations/${pmcId}`, {
      [method]: { display_preference: { preference: next } }
    });
    toast(`${method} set to ${next}`, 'success');
    await pmReload('payment_method_configurations');
  } catch (e) {
    toast(e.message, 'error');
    badgeEl.style.opacity = '';
  }
}

function methodToggleBadge(pmcId, method, value, locked) {
  const isOn = value === 'on';
  const cls = `method-toggle ${isOn ? 'on' : 'off'}${locked ? ' locked' : ''}`;
  const safeMethod = method.replace(/'/g, "\\'");
  return `<span class="${cls}" onclick="pmcToggle('${pmcId}', '${safeMethod}', '${value}', this)" title="Click to toggle (LIVE)">${method.replace(/_/g, ' ')}</span>`;
}

function renderPaymentMethodConfigurations(el, body) {
  const items = body.data || [];
  const defaultCount = items.filter(c => c.is_default).length;
  const connectManaged = items.filter(c => c.application).length;

  const cards = items.map(c => {
    const isLocked = !!c.application && !pmcUnlocked.has(c.id);
    const def = c.is_default ? '<span class="status active">default</span>' : '';
    const tag = c.application
      ? '<span class="status pending">connect-app</span>'
      : '<span class="status active">user</span>';
    const lockNote = c.application
      ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:6px">Managed by Connect app <span class="mono">${esc(c.application)}</span>. Editing here may break that integration.</div>`
      : '';
    const toggles = PMC_ALL_METHODS.map(m => {
      const pref = c[m]?.display_preference?.value;
      if (pref === undefined) return '';
      return methodToggleBadge(c.id, m, pref || 'off', isLocked);
    }).join('');
    return `
      <div class="panel">
        <div class="panel-header">
          <h3>${esc(c.name || '(unnamed)')} ${def} ${tag}</h3>
          <span class="count mono">${truncId(c.id)}</span>
        </div>
        <div style="padding:14px 20px">
          <div class="kv-row"><span class="kv-label">Active</span><span class="kv-value">${c.active ? 'yes' : 'no'}</span></div>
          <div class="kv-row"><span class="kv-label">Live mode</span><span class="kv-value">${c.livemode ? 'yes' : 'no'}</span></div>
          ${c.application ? `<div class="kv-row"><span class="kv-label">Application</span><span class="kv-value mono">${esc(c.application)}</span></div>` : ''}
          ${lockNote}
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-light)">
            <div style="color:var(--text-secondary);font-size:12px;margin-bottom:8px">Click any badge to toggle. Green = enabled at checkout. Grey = disabled.</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">${toggles}</div>
          </div>
        </div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Configurations</div><div class="stat-value">${items.length}</div></div>
      <div class="stat-card"><div class="stat-label">Default</div><div class="stat-value">${defaultCount}</div></div>
      <div class="stat-card"><div class="stat-label">Connect-app managed</div><div class="stat-value">${connectManaged}</div></div>
      <div class="stat-card"><div class="stat-label">User-managed</div><div class="stat-value">${items.length - connectManaged}</div></div>
    </div>
    ${pmcDefaultBanner(items)}
    ${items.length ? cards : emptyHtml('No payment method configurations')}`;
}

function renderApplePayDomains(el, body) {
  const items = body.data || [];
  const live = items.filter(d => d.livemode).length;
  const headers = ['Domain', 'Mode', 'Created', 'ID'];
  const rowFn = d => `
    <tr>
      <td><b>${esc(d.domain_name)}</b></td>
      <td>${d.livemode ? '<span class="status active">live</span>' : '<span class="status">test</span>'}</td>
      <td>${shortDate(d.created)}</td>
      <td class="mono">${truncId(d.id)}</td>
    </tr>`;

  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Apple Pay Domains</div><div class="stat-value">${items.length}</div></div>
      <div class="stat-card"><div class="stat-label">Live</div><div class="stat-value">${live}</div></div>
      <div class="stat-card"><div class="stat-label">Test</div><div class="stat-value">${items.length - live}</div></div>
    </div>
    <div class="panel">
      <div style="padding:12px 20px;color:var(--text-secondary);font-size:13px;background:#fffaf0;border-bottom:1px solid var(--border-color)">
        <b>Note:</b> This is the legacy Apple Pay Domains API. Newer Stripe accounts should use <b>Payment Method Domains</b>, which validates Google Pay, Link, PayPal, Klarna, and Amazon Pay in addition to Apple Pay.
      </div>
    </div>
    ${genericTable(items, 'Apple Pay Domains', headers, rowFn, 'apd')}`;
  searchable('apd', items, list => list.map(rowFn).join(''));
}

loaders.payment_method_domains = async () => {
  await pmSimpleLoad('payment_method_domains', 'payment_method_domains?limit=100', renderPaymentMethodDomains);
};
loaders.payment_method_configurations = async () => {
  await pmSimpleLoad('payment_method_configurations', 'payment_method_configurations?limit=100', renderPaymentMethodConfigurations);
};
loaders.apple_pay_domains = async () => {
  await pmSimpleLoad('apple_pay_domains', 'apple_pay/domains', renderApplePayDomains);
};
