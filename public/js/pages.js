// ═══ Page Loaders ═══
const loaders = {

  // ────── HOME ──────
  async home() {
    const el = document.getElementById('page-home');
    el.innerHTML = loadingHtml('Loading account...');
    try {
      const [bal, acct] = await Promise.all([api('balance'), api('account')]);
      account = acct;
      document.getElementById('accountName').textContent = acct.business_profile?.name || acct.settings?.dashboard?.display_name || 'Stripe Account';
      document.getElementById('modeBadge').className = 'topbar-badge ' + (bal.livemode ? 'live' : 'test');
      document.getElementById('modeBadge').textContent = bal.livemode ? 'LIVE' : 'TEST';

      const avail = bal.available?.reduce((s, b) => s + b.amount, 0) || 0;
      const pend = bal.pending?.reduce((s, b) => s + b.amount, 0) || 0;
      const cur = bal.available?.[0]?.currency || 'usd';
      let createdStr = '--';
      if (acct.created) createdStr = shortDate(acct.created);
      else if (acct._inferred_created) createdStr = shortDate(acct._inferred_created) + (acct._inferred_source === 'account_holder' ? '' : ' (est.)');

      const caps = acct.capabilities ? Object.entries(acct.capabilities).map(([k, v]) => `${statusBadge(v)} ${k.replace(/_/g, ' ')}`).join(' ') : '';
      const payoutSch = acct.settings?.payouts?.schedule;
      const payoutInfo = payoutSch ? `${payoutSch.interval}${payoutSch.weekly_anchor ? ' (' + payoutSch.weekly_anchor + ')' : ''}, ${payoutSch.delay_days} day delay` : '--';

      el.innerHTML = `
        <div class="stats-row">
          <div class="stat-card"><div class="stat-label">Available Balance</div><div class="stat-value text-green">${fmt(avail, cur)}</div><div class="stat-sub">${cur.toUpperCase()}</div></div>
          <div class="stat-card"><div class="stat-label">Pending Balance</div><div class="stat-value">${fmt(pend, cur)}</div><div class="stat-sub">${cur.toUpperCase()}</div></div>
          <div class="stat-card"><div class="stat-label">Status</div><div class="stat-value">${acct.charges_enabled ? '<span class="text-green">Active</span>' : '<span class="text-red">Restricted</span>'}</div><div class="stat-sub">${acct.payouts_enabled ? 'Payouts enabled' : 'Payouts disabled'}</div></div>
          <div class="stat-card"><div class="stat-label">Created</div><div class="stat-value" style="font-size:16px">${createdStr}</div><div class="stat-sub">${esc(acct.country) || '--'} &middot; ${acct.default_currency?.toUpperCase() || '--'}</div></div>
        </div>
        <div class="detail-grid">
          <div class="detail-item"><div class="detail-label">Account ID</div><div class="detail-value mono">${esc(acct.id)}</div></div>
          <div class="detail-item"><div class="detail-label">Business Name</div><div class="detail-value">${esc(acct.business_profile?.name || acct.settings?.dashboard?.display_name) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Email</div><div class="detail-value">${esc(acct.email) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Type / Business</div><div class="detail-value">${esc(acct.type)} / ${esc(acct.business_type) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Support Phone</div><div class="detail-value">${esc(acct.business_profile?.support_phone) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Statement Descriptor</div><div class="detail-value">${esc(acct.settings?.payments?.statement_descriptor) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Website</div><div class="detail-value">${esc(acct.business_profile?.url) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Payout Schedule</div><div class="detail-value">${esc(payoutInfo)}</div></div>
          <div class="detail-item"><div class="detail-label">MCC</div><div class="detail-value">${esc(acct.business_profile?.mcc) || '--'}</div></div>
          <div class="detail-item"><div class="detail-label">Dashboard Timezone</div><div class="detail-value">${esc(acct.settings?.dashboard?.timezone) || '--'}</div></div>
        </div>
        ${caps ? `<div class="panel"><div class="panel-header"><h3>Capabilities</h3></div><div class="summary-row" style="flex-wrap:wrap;gap:8px">${caps}</div></div>` : ''}
        <div style="text-align:center;padding:24px"><button class="btn btn-primary" id="home-load-btn" onclick="loadFullHomeHistory()">Load Complete Account History</button></div>
        <div id="home-full"></div>
      `;
    } catch (e) { el.innerHTML = errorHtml(e.message); }
  },

  // ────── CORE PAGES (auto-paginate all) ──────
  async payments() { await autoLoadPage('payments', 'payment_intents', 'pi', renderPayments); },
  async balances() { await autoLoadPage('balances', 'balance_transactions', 'bal', renderBalances); },
  async customers() { await autoLoadPage('customers', 'customers', 'cust', renderCustomers); },
  async payouts() { await autoLoadPage('payouts', 'payouts', 'pay', renderPayouts); },
  async disputes() { await autoLoadPage('disputes', 'disputes', 'dis', renderDisputes); },
  async refunds() { await autoLoadPage('refunds', 'refunds', 'ref', renderRefunds); },
  async subscriptions() { await autoLoadPage('subscriptions', 'subscriptions', 'sub', renderSubscriptions); },
  async invoices() { await autoLoadPage('invoices', 'invoices', 'inv', renderInvoices); },
  async events() { await autoLoadPage('events', 'events', 'evt', renderEvents); },
  async coupons() { await autoLoadPage('coupons', 'coupons', 'cpn', renderCoupons); },
  async checkout() { await autoLoadPage('checkout', 'checkout/sessions', 'cko', renderCheckout); },
  async payment_links() { await autoLoadPage('payment_links', 'payment_links', 'pl', renderPaymentLinks); },
  async setup_intents() { await autoLoadPage('setup_intents', 'setup_intents', 'si', renderSetupIntents); },
  async credit_notes() { await autoLoadPage('credit_notes', 'credit_notes', 'cn', renderCreditNotes); },
  async prices() { await autoLoadPage('prices', 'prices', 'prc', renderPrices); },
  async files() { await autoLoadPage('files', 'files', 'fil', renderFiles); },

  // ────── SIMPLE PAGES (single API call) ──────
  async products() { await simpleLoad('products', 'products?limit=100', renderProducts); },
  async team() { await simpleLoad('team', 'persons', renderTeam); },
  async bank() { await simpleLoad('bank', 'bank_accounts', renderBank); },
  async webhooks() { await simpleLoad('webhooks', 'webhook_endpoints', renderWebhooks); },
  async radar() { await simpleLoad('radar', 'radar/early_fraud_warnings', renderRadar); },
  async tax() { await simpleLoad('tax', 'tax/settings', renderTax); },
  async reporting() { await simpleLoad('reporting', 'reporting/report_types', renderReporting); },
  async terminal() { await simpleLoad('terminal', 'terminal/locations', renderTerminal); },
  async climate() { await simpleLoad('climate', 'climate/products', renderClimate); },
};

// ═══ Home full history ═══
async function loadFullHomeHistory() {
  const btn = document.getElementById('home-load-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Loading...'; }
  const c = document.getElementById('home-full');
  c.innerHTML = progressHtml('home-txn');
  try {
    const items = await fetchAllSSE('balance_transactions', (n, p) => updateProgress('home-txn', n, p));
    fullCache.home_txns = items;
    const gross = items.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const fees = items.reduce((s, t) => s + Math.abs(t.fee || 0), 0);
    const net = items.reduce((s, t) => s + t.net, 0);
    const cur = items[0]?.currency || 'usd';
    c.innerHTML = `
      <div class="stats-row" style="margin-top:24px">
        <div class="stat-card"><div class="stat-label">Lifetime Gross</div><div class="stat-value text-green">${fmt(gross, cur)}</div><div class="stat-sub">${items.length.toLocaleString()} txns</div></div>
        <div class="stat-card"><div class="stat-label">Lifetime Fees</div><div class="stat-value text-red">${fmt(fees, cur)}</div></div>
        <div class="stat-card"><div class="stat-label">Lifetime Net</div><div class="stat-value">${fmt(net, cur)}</div></div>
        <div class="stat-card"><div class="stat-label">Span</div><div class="stat-value" style="font-size:15px">${items.length ? shortDate(items[items.length - 1].created) : '--'}</div><div class="stat-sub">to ${items.length ? shortDate(items[0].created) : '--'}</div></div>
      </div>
      <div class="panel"><div class="panel-header"><h3>Monthly Volume</h3></div>${buildChart(items.filter(t => t.amount > 0), 'amount', 'currency')}</div>
      <div class="panel"><div class="panel-header"><h3>Yearly</h3></div>${buildYearly(items.filter(t => t.amount > 0), 'amount', 'currency')}</div>`;
  } catch (e) { c.innerHTML = errorHtml(e.message); }
}

// ═══ Renderers ═══

function renderPayments(el, items) {
  const ok = items.filter(p => p.status === 'succeeded'), total = ok.reduce((s, p) => s + p.amount, 0), cur = items[0]?.currency || 'usd';
  const st = {}; items.forEach(p => { st[p.status] = (st[p.status] || 0) + 1; });
  const row = (list) => list.map(p => `<tr><td><strong>${fmt(p.amount, p.currency)}</strong></td><td>${statusBadge(p.status)}</td><td class="mono text-muted">${truncId(p.customer) || '--'}</td><td class="truncate">${esc(p.description) || '--'}</td><td class="text-muted">${shortDate(p.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(p.id)}</td></tr>`).join('');
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Succeeded</div><div class="stat-value text-green">${fmt(total, cur)}</div><div class="stat-sub">${ok.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Statuses</div><div class="stat-value" style="font-size:13px;line-height:1.8">${Object.entries(st).map(([k, v]) => `${statusBadge(k)} ${v.toLocaleString()}`).join(' ')}</div></div>
    </div>
    <div class="panel"><div class="panel-header"><h3>Monthly (Succeeded)</h3></div>${buildChart(ok, 'amount', 'currency')}</div>
    <div class="panel"><div class="panel-header"><h3>Yearly</h3></div>${buildYearly(ok, 'amount', 'currency')}</div>
    ${genericTable(items, 'All Payments', ['Amount', 'Status', 'Customer', 'Description', 'Created', 'ID'], p => `<tr><td><strong>${fmt(p.amount, p.currency)}</strong></td><td>${statusBadge(p.status)}</td><td class="mono text-muted">${truncId(p.customer) || '--'}</td><td class="truncate">${esc(p.description) || '--'}</td><td class="text-muted">${shortDate(p.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(p.id)}</td></tr>`, 'pi-tbl')}`;
  searchable('pi-tbl', items, row);
}

function renderBalances(el, items) {
  const gross = items.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const fees = items.reduce((s, t) => s + Math.abs(t.fee || 0), 0);
  const net = items.reduce((s, t) => s + t.net, 0);
  const cur = items[0]?.currency || 'usd';
  const types = {}; items.forEach(t => { types[t.type] = (types[t.type] || 0) + 1; });
  const row = (list) => list.map(t => `<tr><td><strong>${fmt(t.amount, t.currency)}</strong></td><td class="text-muted">${fmt(t.fee, t.currency)}</td><td>${fmt(t.net, t.currency)}</td><td>${statusBadge(t.type)}</td><td class="truncate">${esc(t.description) || '--'}</td><td class="text-muted">${shortDate(t.created)}</td></tr>`).join('');
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Transactions</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Gross</div><div class="stat-value text-green">${fmt(gross, cur)}</div></div>
      <div class="stat-card"><div class="stat-label">Fees</div><div class="stat-value text-red">${fmt(fees, cur)}</div></div>
      <div class="stat-card"><div class="stat-label">Net</div><div class="stat-value">${fmt(net, cur)}</div></div>
    </div>
    <div class="panel"><div class="panel-header"><h3>Monthly Gross</h3></div>${buildChart(items.filter(t => t.amount > 0), 'amount', 'currency')}</div>
    <div class="panel"><div class="panel-header"><h3>Yearly</h3></div>${buildYearly(items.filter(t => t.amount > 0), 'amount', 'currency')}</div>
    <div class="panel"><div class="panel-header"><h3>Types</h3></div><div class="summary-row">${Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="item">${statusBadge(k)} <strong>${v.toLocaleString()}</strong></div>`).join('')}</div></div>
    ${genericTable(items, 'All Transactions', ['Amount', 'Fee', 'Net', 'Type', 'Description', 'Date'], t => `<tr><td><strong>${fmt(t.amount, t.currency)}</strong></td><td class="text-muted">${fmt(t.fee, t.currency)}</td><td>${fmt(t.net, t.currency)}</td><td>${statusBadge(t.type)}</td><td class="truncate">${esc(t.description) || '--'}</td><td class="text-muted">${shortDate(t.created)}</td></tr>`, 'bal-tbl')}`;
  searchable('bal-tbl', items, row);
}

function renderCustomers(el, items) {
  const row = (list) => list.map(c => `<tr><td><strong>${esc(c.name) || '--'}</strong></td><td>${esc(c.email) || '--'}</td><td class="text-muted">${esc(c.phone) || '--'}</td><td class="text-muted">${shortDate(c.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(c.id)}</td></tr>`).join('');
  el.innerHTML = `
    <div class="stats-row"><div class="stat-card"><div class="stat-label">Total Customers</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    <div class="panel"><div class="panel-header"><h3>Monthly New</h3></div>${buildChart(items.map(c => ({ ...c, amount: 100 })), 'amount', 'currency')}</div>
    ${genericTable(items, 'All Customers', ['Name', 'Email', 'Phone', 'Created', 'ID'], c => `<tr><td><strong>${esc(c.name) || '--'}</strong></td><td>${esc(c.email) || '--'}</td><td class="text-muted">${esc(c.phone) || '--'}</td><td class="text-muted">${shortDate(c.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(c.id)}</td></tr>`, 'cust-tbl')}`;
  searchable('cust-tbl', items, row);
}

function renderPayouts(el, items) {
  const paid = items.filter(p => p.status === 'paid'), total = paid.reduce((s, p) => s + p.amount, 0), cur = items[0]?.currency || 'usd';
  const row = (list) => list.map(p => `<tr><td><strong>${fmt(p.amount, p.currency)}</strong></td><td>${statusBadge(p.status)}</td><td>${p.method || '--'}</td><td class="mono text-muted">${truncId(p.destination) || '--'}</td><td class="text-muted">${shortDate(p.arrival_date)}</td><td class="text-muted">${shortDate(p.created)}</td></tr>`).join('');
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Paid Out</div><div class="stat-value text-green">${fmt(total, cur)}</div></div>
    </div>
    <div class="panel"><div class="panel-header"><h3>Monthly</h3></div>${buildChart(paid, 'amount', 'currency')}</div>
    <div class="panel"><div class="panel-header"><h3>Yearly</h3></div>${buildYearly(paid, 'amount', 'currency')}</div>
    ${genericTable(items, 'All Payouts', ['Amount', 'Status', 'Method', 'Destination', 'Arrival', 'Created'], p => `<tr><td><strong>${fmt(p.amount, p.currency)}</strong></td><td>${statusBadge(p.status)}</td><td>${p.method || '--'}</td><td class="mono text-muted">${truncId(p.destination) || '--'}</td><td class="text-muted">${shortDate(p.arrival_date)}</td><td class="text-muted">${shortDate(p.created)}</td></tr>`, 'pay-tbl')}`;
  searchable('pay-tbl', items, row);
}

function renderDisputes(el, items) {
  const total = items.reduce((s, d) => s + Math.abs(d.amount || 0), 0), cur = items[0]?.currency || 'usd';
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total Disputes</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Disputed</div><div class="stat-value text-red">${fmt(total, cur)}</div></div>
    </div>
    ${genericTable(items, 'All Disputes', ['Amount', 'Status', 'Reason', 'Charge', 'Created', 'ID'], d => `<tr><td><strong>${fmt(d.amount, d.currency)}</strong></td><td>${statusBadge(d.status)}</td><td>${esc(d.reason) || '--'}</td><td class="mono text-muted">${truncId(d.charge) || '--'}</td><td class="text-muted">${shortDate(d.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(d.id)}</td></tr>`, 'dis-tbl')}`;
}

function renderRefunds(el, items) {
  const total = items.reduce((s, r) => s + (r.amount || 0), 0), cur = items[0]?.currency || 'usd';
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total Refunds</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Refunded</div><div class="stat-value text-red">${fmt(total, cur)}</div></div>
    </div>
    ${genericTable(items, 'All Refunds', ['Amount', 'Status', 'Reason', 'Charge', 'Created'], r => `<tr><td><strong>${fmt(r.amount, r.currency)}</strong></td><td>${statusBadge(r.status)}</td><td>${esc(r.reason) || '--'}</td><td class="mono text-muted">${truncId(r.charge) || '--'}</td><td class="text-muted">${shortDate(r.created)}</td></tr>`, 'ref-tbl')}`;
}

function renderSubscriptions(el, items) {
  const active = items.filter(s => s.status === 'active'), st = {};
  items.forEach(s => { st[s.status] = (st[s.status] || 0) + 1; });
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Active</div><div class="stat-value text-green">${active.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Statuses</div><div class="stat-value" style="font-size:13px;line-height:1.8">${Object.entries(st).map(([k, v]) => `${statusBadge(k)} ${v}`).join(' ')}</div></div>
    </div>
    ${genericTable(items, 'All Subscriptions', ['Status', 'Customer', 'Amount', 'Interval', 'Period', 'Created'], s => { const p = s.items?.data?.[0]?.price; return `<tr><td>${statusBadge(s.status)}</td><td class="mono text-muted">${truncId(s.customer)}</td><td>${p ? fmt(p.unit_amount, p.currency) : '--'}</td><td>${p?.recurring?.interval || '--'}</td><td class="text-muted">${shortDate(s.current_period_start)} — ${shortDate(s.current_period_end)}</td><td class="text-muted">${shortDate(s.created)}</td></tr>`; }, 'sub-tbl')}`;
  searchable('sub-tbl', items, (list) => list.map(s => { const p = s.items?.data?.[0]?.price; return `<tr><td>${statusBadge(s.status)}</td><td class="mono text-muted">${truncId(s.customer)}</td><td>${p ? fmt(p.unit_amount, p.currency) : '--'}</td><td>${p?.recurring?.interval || '--'}</td><td class="text-muted">${shortDate(s.current_period_start)} — ${shortDate(s.current_period_end)}</td><td class="text-muted">${shortDate(s.created)}</td></tr>`; }).join(''));
}

function renderInvoices(el, items) {
  const totalDue = items.reduce((s, i) => s + (i.amount_due || 0), 0), totalPaid = items.reduce((s, i) => s + (i.amount_paid || 0), 0), cur = items[0]?.currency || 'usd';
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Invoiced</div><div class="stat-value">${fmt(totalDue, cur)}</div></div>
      <div class="stat-card"><div class="stat-label">Collected</div><div class="stat-value text-green">${fmt(totalPaid, cur)}</div></div>
    </div>
    ${genericTable(items, 'All Invoices', ['Number', 'Status', 'Customer', 'Due', 'Paid', 'Date'], i => `<tr><td class="mono">${esc(i.number) || '--'}</td><td>${statusBadge(i.status)}</td><td class="mono text-muted">${truncId(i.customer)}</td><td><strong>${fmt(i.amount_due, i.currency)}</strong></td><td class="text-green">${fmt(i.amount_paid, i.currency)}</td><td class="text-muted">${shortDate(i.created)}</td></tr>`, 'inv-tbl')}`;
  searchable('inv-tbl', items, (list) => list.map(i => `<tr><td class="mono">${esc(i.number) || '--'}</td><td>${statusBadge(i.status)}</td><td class="mono text-muted">${truncId(i.customer)}</td><td><strong>${fmt(i.amount_due, i.currency)}</strong></td><td class="text-green">${fmt(i.amount_paid, i.currency)}</td><td class="text-muted">${shortDate(i.created)}</td></tr>`).join(''));
}

function renderEvents(el, items) {
  const types = {}; items.forEach(e => { types[e.type] = (types[e.type] || 0) + 1; });
  const top = Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 15);
  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total Events</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Types</div><div class="stat-value">${Object.keys(types).length}</div></div>
    </div>
    <div class="panel"><div class="panel-header"><h3>Top Event Types</h3></div><div class="summary-row">${top.map(([k, v]) => `<div class="item"><strong>${v}</strong> <span class="text-muted mono">${k}</span></div>`).join('')}</div></div>
    ${genericTable(items, 'All Events', ['Type', 'Object', 'Created', 'ID'], e => `<tr><td class="mono" style="font-size:12px"><strong>${esc(e.type)}</strong></td><td class="text-muted">${e.data?.object?.object || '--'}</td><td class="text-muted">${fmtDate(e.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(e.id)}</td></tr>`, 'evt-tbl')}`;
  searchable('evt-tbl', items, (list) => list.map(e => `<tr><td class="mono" style="font-size:12px"><strong>${esc(e.type)}</strong></td><td class="text-muted">${e.data?.object?.object || '--'}</td><td class="text-muted">${fmtDate(e.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(e.id)}</td></tr>`).join(''));
}

function renderCoupons(el, items) {
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Total Coupons</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'Coupons', ['Name', 'Discount', 'Duration', 'Times Used', 'Created', 'ID'], c => `<tr><td><strong>${esc(c.name) || '--'}</strong></td><td>${c.percent_off ? c.percent_off + '%' : fmt(c.amount_off, c.currency)}</td><td>${c.duration}${c.duration_in_months ? ' (' + c.duration_in_months + 'mo)' : ''}</td><td>${c.times_redeemed || 0}</td><td class="text-muted">${shortDate(c.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(c.id)}</td></tr>`, null)}`;
}

function renderCheckout(el, items) {
  const st = {}; items.forEach(s => { st[s.status] = (st[s.status] || 0) + 1; });
  el.innerHTML = `<div class="stats-row">
      <div class="stat-card"><div class="stat-label">Sessions</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Statuses</div><div class="stat-value" style="font-size:13px">${Object.entries(st).map(([k, v]) => `${statusBadge(k)} ${v}`).join(' ')}</div></div>
    </div>
    ${genericTable(items, 'Checkout Sessions', ['Amount', 'Status', 'Mode', 'Customer Email', 'Created', 'ID'], s => `<tr><td><strong>${fmt(s.amount_total, s.currency)}</strong></td><td>${statusBadge(s.status)}</td><td>${s.mode || '--'}</td><td>${esc(s.customer_email || s.customer_details?.email) || '--'}</td><td class="text-muted">${shortDate(s.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(s.id)}</td></tr>`, 'cko-tbl')}`;
  searchable('cko-tbl', items, (list) => list.map(s => `<tr><td><strong>${fmt(s.amount_total, s.currency)}</strong></td><td>${statusBadge(s.status)}</td><td>${s.mode || '--'}</td><td>${esc(s.customer_email || s.customer_details?.email) || '--'}</td><td class="text-muted">${shortDate(s.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(s.id)}</td></tr>`).join(''));
}

function renderPaymentLinks(el, items) {
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Payment Links</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'Payment Links', ['Active', 'URL', 'Created', 'ID'], l => `<tr><td>${statusBadge(l.active ? 'active' : 'disabled')}</td><td><a href="${esc(l.url)}" target="_blank" style="color:var(--accent);font-size:12px">${esc(l.url)?.substring(0, 50)}...</a></td><td class="text-muted">${shortDate(l.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(l.id)}</td></tr>`, null)}`;
}

function renderSetupIntents(el, items) {
  const st = {}; items.forEach(s => { st[s.status] = (st[s.status] || 0) + 1; });
  el.innerHTML = `<div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total</div><div class="stat-value">${items.length.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Statuses</div><div class="stat-value" style="font-size:13px">${Object.entries(st).map(([k, v]) => `${statusBadge(k)} ${v}`).join(' ')}</div></div>
    </div>
    ${genericTable(items, 'Setup Intents', ['Status', 'Customer', 'Payment Method', 'Usage', 'Created', 'ID'], s => `<tr><td>${statusBadge(s.status)}</td><td class="mono text-muted">${truncId(s.customer) || '--'}</td><td class="mono text-muted">${truncId(s.payment_method) || '--'}</td><td>${s.usage || '--'}</td><td class="text-muted">${shortDate(s.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(s.id)}</td></tr>`, null)}`;
}

function renderCreditNotes(el, items) {
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Credit Notes</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'Credit Notes', ['Number', 'Status', 'Amount', 'Invoice', 'Created'], c => `<tr><td class="mono">${esc(c.number) || '--'}</td><td>${statusBadge(c.status)}</td><td><strong>${fmt(c.amount, c.currency)}</strong></td><td class="mono text-muted">${truncId(c.invoice) || '--'}</td><td class="text-muted">${shortDate(c.created)}</td></tr>`, null)}`;
}

function renderPrices(el, items) {
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Total Prices</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'All Prices', ['Amount', 'Currency', 'Type', 'Recurring', 'Product', 'Active', 'Created'], p => `<tr><td><strong>${p.unit_amount != null ? fmt(p.unit_amount, p.currency) : (p.billing_scheme || '--')}</strong></td><td>${p.currency?.toUpperCase() || '--'}</td><td>${p.type || '--'}</td><td>${p.recurring ? p.recurring.interval + (p.recurring.interval_count > 1 ? 'x' + p.recurring.interval_count : '') : '--'}</td><td class="mono text-muted">${truncId(p.product)}</td><td>${statusBadge(p.active ? 'active' : 'disabled')}</td><td class="text-muted">${shortDate(p.created)}</td></tr>`, 'prc-tbl')}`;
  searchable('prc-tbl', items, (list) => list.map(p => `<tr><td><strong>${p.unit_amount != null ? fmt(p.unit_amount, p.currency) : '--'}</strong></td><td>${p.currency?.toUpperCase() || '--'}</td><td>${p.type || '--'}</td><td>${p.recurring ? p.recurring.interval : '--'}</td><td class="mono text-muted">${truncId(p.product)}</td><td>${statusBadge(p.active ? 'active' : 'disabled')}</td><td class="text-muted">${shortDate(p.created)}</td></tr>`).join(''));
}

function renderFiles(el, items) {
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Files</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'All Files', ['Purpose', 'Filename', 'Size', 'Type', 'Created', 'ID'], f => `<tr><td>${statusBadge(f.purpose)}</td><td>${esc(f.filename) || '--'}</td><td>${f.size ? (f.size / 1024).toFixed(1) + ' KB' : '--'}</td><td>${f.type || '--'}</td><td class="text-muted">${shortDate(f.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(f.id)}</td></tr>`, null)}`;
}

function renderProducts(el, data) {
  const items = data.data || [];
  el.innerHTML = genericTable(items, 'Products', ['Name', 'Active', 'Type', 'Description', 'Created', 'ID'], p => `<tr><td><strong>${esc(p.name) || '--'}</strong></td><td>${statusBadge(p.active ? 'active' : 'disabled')}</td><td>${p.type || '--'}</td><td class="truncate text-muted">${esc(p.description) || '--'}</td><td class="text-muted">${shortDate(p.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(p.id)}</td></tr>`, null);
}

function renderTeam(el, data) {
  const items = data.data || [];
  el.innerHTML = genericTable(items, 'Team Members', ['Name', 'Email', 'Phone', 'DOB', 'Role', 'Verification', 'Created'], p => {
    const dob = p.dob ? `${p.dob.month}/${p.dob.day}/${p.dob.year}` : '--';
    const roles = [];
    if (p.relationship?.representative) roles.push('Representative');
    if (p.relationship?.owner) roles.push('Owner' + (p.relationship.percent_ownership ? ' (' + p.relationship.percent_ownership + '%)' : ''));
    if (p.relationship?.director) roles.push('Director');
    if (p.relationship?.executive) roles.push('Executive');
    return `<tr><td><strong>${esc([p.first_name, p.last_name].filter(Boolean).join(' ')) || '--'}</strong></td><td>${esc(p.email) || '--'}</td><td class="text-muted">${esc(p.phone) || '--'}</td><td class="text-muted">${dob}</td><td>${roles.join(', ') || '--'}</td><td>${statusBadge(p.verification?.status || 'unverified')}</td><td class="text-muted">${shortDate(p.created)}</td></tr>`;
  }, null);
}

function renderBank(el, data) {
  const items = data.data || [];
  el.innerHTML = genericTable(items, 'Bank Accounts', ['Bank', 'Holder', 'Last 4', 'Currency', 'Status', 'Country', 'Routing', 'Default'], b =>
    `<tr><td><strong>${esc(b.bank_name) || '--'}</strong></td><td>${esc(b.account_holder_name) || '--'}</td><td class="mono">****${b.last4 || '----'}</td><td>${b.currency?.toUpperCase() || '--'}</td><td>${statusBadge(b.status || 'unknown')}</td><td>${b.country || '--'}</td><td class="mono">${b.routing_number || '--'}</td><td>${b.default_for_currency ? '<span class="text-green">Default</span>' : '--'}</td></tr>`, null);
}

function renderWebhooks(el, data) {
  const items = data.data || [];
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Webhook Endpoints</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'Webhooks', ['URL', 'Status', 'API Version', 'Events', 'Created'], w =>
    `<tr><td style="font-size:12px;word-break:break-all">${esc(w.url)}</td><td>${statusBadge(w.status)}</td><td class="mono text-muted">${w.api_version || '--'}</td><td class="text-muted">${w.enabled_events?.length === 1 && w.enabled_events[0] === '*' ? 'All' : (w.enabled_events?.length || 0)}</td><td class="text-muted">${shortDate(w.created)}</td></tr>`, null)}`;
}

function renderRadar(el, data) {
  const items = data.data || [];
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Early Fraud Warnings</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${items.length ? genericTable(items, 'Fraud Warnings', ['Fraud Type', 'Charge', 'Actionable', 'Created', 'ID'], w =>
    `<tr><td><strong>${esc(w.fraud_type)}</strong></td><td class="mono text-muted">${truncId(w.charge)}</td><td>${w.actionable ? '<span class="text-red">Yes</span>' : 'No'}</td><td class="text-muted">${shortDate(w.created)}</td><td class="mono text-muted" style="font-size:11px">${truncId(w.id)}</td></tr>`, null) : emptyHtml('No fraud warnings — good!')}`;
}

function renderTax(el, data) {
  const pairs = [
    ['Status', statusBadge(data.status || '--')],
    ['Head Office', data.head_office ? `${data.head_office.address?.city || ''}, ${data.head_office.address?.country || ''}` : '--'],
    ['Preset Amounts', data.defaults?.tax_behavior || '--'],
    ['Tax Code', data.defaults?.tax_code || '--'],
  ];
  el.innerHTML = kvPanel('Tax Settings', pairs);
}

function renderReporting(el, data) {
  const items = data.data || [];
  const cats = {}; items.forEach(r => { const c = r.id.split('.')[0]; cats[c] = (cats[c] || 0) + 1; });
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Available Report Types</div><div class="stat-value">${items.length}</div></div></div>
    <div class="panel"><div class="panel-header"><h3>Categories</h3></div><div class="summary-row">${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="item"><strong>${v}</strong> <span class="text-muted">${k}</span></div>`).join('')}</div></div>
    ${genericTable(items, 'Report Types', ['ID', 'Name', 'Version'], r => `<tr><td class="mono" style="font-size:12px">${esc(r.id)}</td><td>${esc(r.name) || '--'}</td><td class="text-muted">${r.data_available_end ? shortDate(r.data_available_end) : r.version || '--'}</td></tr>`, null)}`;
}

function renderTerminal(el, data) {
  const items = data.data || [];
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Locations</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'Terminal Locations', ['Display Name', 'Address', 'ID'], l =>
    `<tr><td><strong>${esc(l.display_name) || '--'}</strong></td><td class="text-muted">${l.address ? [l.address.line1, l.address.city, l.address.country].filter(Boolean).join(', ') : '--'}</td><td class="mono text-muted" style="font-size:11px">${truncId(l.id)}</td></tr>`, null)}`;
}

function renderClimate(el, data) {
  const items = data.data || [];
  el.innerHTML = `<div class="stats-row"><div class="stat-card"><div class="stat-label">Climate Products</div><div class="stat-value">${items.length.toLocaleString()}</div></div></div>
    ${genericTable(items, 'Climate Products', ['Name', 'Current Price/ton', 'Delivery Year', 'ID'], p =>
    `<tr><td><strong>${esc(p.name) || '--'}</strong></td><td>${p.current_prices_per_metric_ton ? Object.entries(p.current_prices_per_metric_ton).map(([c, v]) => fmt(v, c)).join(', ') : '--'}</td><td class="text-muted">${p.delivery_year || '--'}</td><td class="mono text-muted" style="font-size:11px">${truncId(p.id)}</td></tr>`, null)}`;
}
