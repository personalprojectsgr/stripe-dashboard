const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const { HttpsProxyAgent } = require('https-proxy-agent');

const router = express.Router();

const serverCache = {};
const CACHE_TTL = 5 * 60 * 1000;

function keyFingerprint(key) {
  return crypto.createHash('sha256').update(key || '').digest('hex').slice(0, 12);
}

function requireKey(req, res, next) {
  const key = req.headers['x-stripe-key'] || req.query._k || process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(401).json({ error: { message: 'Stripe key required. Open Settings and enter your sk_live_/sk_test_ key.' } });
  req.stripeKey = key;
  next();
}

router.use(requireKey);

function createClient(key) {
  const opts = {
    baseURL: 'https://api.stripe.com/v1',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    timeout: 60000
  };
  if (process.env.PROXY_ENABLED === 'true') {
    const url = `http://${process.env.PROXY_USERNAME}:${process.env.PROXY_PASSWORD}@${process.env.PROXY_HOST}:${process.env.PROXY_PORT}`;
    opts.httpsAgent = new HttpsProxyAgent(url);
    opts.proxy = false;
  }
  return axios.create(opts);
}

async function stripeGet(key, path, query = {}) {
  const client = createClient(key);
  const params = new URLSearchParams(query).toString();
  const url = params ? `${path}?${params}` : path;
  return (await client.get(url)).data;
}

async function stripeGetAll(key, apiPath, extraQuery = {}, onProgress) {
  const cacheKey = `${keyFingerprint(key)}:${apiPath}:${JSON.stringify(extraQuery)}`;
  if (serverCache[cacheKey] && Date.now() - serverCache[cacheKey].ts < CACHE_TTL) {
    const cached = serverCache[cacheKey].data;
    if (onProgress) onProgress(cached.length, 0, false);
    return cached;
  }
  const client = createClient(key);
  let all = [], hasMore = true, startingAfter = null, page = 0;
  while (hasMore) {
    const query = { limit: 100, ...extraQuery };
    if (startingAfter) query.starting_after = startingAfter;
    const params = new URLSearchParams(query).toString();
    let data;
    try {
      data = (await client.get(params ? `${apiPath}?${params}` : apiPath)).data;
    } catch (err) {
      if (err.response?.status === 429) {
        await new Promise(r => setTimeout(r, (parseInt(err.response.headers['retry-after'] || '2', 10)) * 1000));
        continue;
      }
      throw err;
    }
    const items = data.data || [];
    all = all.concat(items);
    hasMore = data.has_more === true;
    page++;
    if (items.length) startingAfter = items[items.length - 1].id; else hasMore = false;
    if (onProgress) onProgress(all.length, page, hasMore);
  }
  serverCache[cacheKey] = { data: all, ts: Date.now() };
  return all;
}

function sseEndpoint(apiPath, extraQuery = {}) {
  return async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const keepAlive = setInterval(() => res.write(': keepalive\n\n'), 15000);
    try {
      const all = await stripeGetAll(req.stripeKey, apiPath, extraQuery, (count, page, more) => {
        res.write(`data: ${JSON.stringify({ type: 'progress', count, page, hasMore: more })}\n\n`);
      });
      res.write(`data: ${JSON.stringify({ type: 'done', count: all.length, data: all })}\n\n`);
    } catch (e) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: e.response?.data?.error?.message || e.message })}\n\n`);
    }
    clearInterval(keepAlive);
    res.end();
  };
}

function errJson(e) { return e.response?.data || { error: { message: e.message } }; }
function errStatus(e) { return e.response?.status || 500; }

router.get('/account', async (req, res) => {
  try {
    const data = await stripeGet(req.stripeKey, '/account');
    if (!data.created) {
      const pc = data.individual?.created || data.company?.created;
      if (pc) { data._inferred_created = pc; data._inferred_source = 'account_holder'; }
      else {
        try {
          const events = await stripeGet(req.stripeKey, '/events', { limit: 100 });
          if (events.data?.length) { data._inferred_created = events.data[events.data.length - 1].created; data._inferred_source = 'oldest_event'; }
        } catch (_) {}
      }
    }
    res.json(data);
  } catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.get('/balance', async (req, res) => {
  try { res.json(await stripeGet(req.stripeKey, '/balance')); }
  catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

const SSE_ENDPOINTS = [
  ['balance_transactions'], ['charges'], ['payment_intents'], ['customers'], ['payouts'],
  ['subscriptions', { status: 'all' }], ['invoices'], ['disputes'], ['events'], ['refunds'],
  ['coupons'], ['promotion_codes'], ['prices'], ['setup_intents'], ['credit_notes'],
  ['subscription_schedules'], ['quotes'], ['checkout/sessions'], ['payment_links'],
  ['application_fees'], ['transfers'], ['topups'], ['reviews'],
  ['radar/early_fraud_warnings'], ['files'], ['tax_rates'], ['shipping_rates']
];
SSE_ENDPOINTS.forEach(([name, extra]) => {
  router.get(`/${name}/all`, sseEndpoint(`/${name}`, extra || {}));
});

const LIST_ENDPOINTS = [
  'balance_transactions', 'charges', 'payment_intents', 'customers', 'payouts',
  'products', 'subscriptions', 'invoices', 'disputes', 'events', 'refunds',
  'topups', 'transfers', 'coupons', 'promotion_codes', 'tax_rates', 'shipping_rates',
  'prices', 'plans', 'setup_intents', 'credit_notes', 'subscription_schedules',
  'quotes', 'application_fees', 'files', 'file_links', 'reviews',
  'payment_links', 'billing/meters', 'invoice_rendering_templates',
  'payment_method_domains', 'payment_method_configurations'
];
LIST_ENDPOINTS.forEach(name => {
  router.get(`/${name}`, async (req, res) => {
    try { res.json(await stripeGet(req.stripeKey, `/${name}`, { limit: req.query.limit || 25, ...req.query })); }
    catch (e) { res.status(errStatus(e)).json(errJson(e)); }
  });
});

router.get('/checkout/sessions', async (req, res) => {
  try { res.json(await stripeGet(req.stripeKey, '/checkout/sessions', { limit: req.query.limit || 25, ...req.query })); }
  catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

const SIMPLE_ENDPOINTS = [
  ['radar/early_fraud_warnings', { limit: 25 }],
  ['radar/value_lists', { limit: 25 }],
  ['reporting/report_types', null],
  ['reporting/report_runs', { limit: 25 }],
  ['tax/settings', null],
  ['tax/registrations', { limit: 25 }],
  ['identity/verification_sessions', { limit: 25 }],
  ['terminal/locations', { limit: 25 }],
  ['terminal/readers', { limit: 25 }],
  ['terminal/configurations', { limit: 25 }],
  ['climate/orders', { limit: 25 }],
  ['climate/products', { limit: 25 }],
  ['climate/suppliers', { limit: 25 }],
  ['country_specs', { limit: 100 }],
  ['webhook_endpoints', { limit: 25 }],
  ['apple_pay/domains', null],
  ['sigma/scheduled_query_runs', { limit: 25 }]
];
SIMPLE_ENDPOINTS.forEach(([path, query]) => {
  router.get(`/${path}`, async (req, res) => {
    try { res.json(await stripeGet(req.stripeKey, `/${path}`, query || {})); }
    catch (e) { res.status(errStatus(e)).json(errJson(e)); }
  });
});

router.get('/connected_accounts', async (req, res) => {
  try { res.json(await stripeGet(req.stripeKey, '/accounts', { limit: 25 })); }
  catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.get('/bank_accounts', async (req, res) => {
  try {
    const acct = await stripeGet(req.stripeKey, '/account');
    res.json(await stripeGet(req.stripeKey, `/accounts/${acct.id}/external_accounts`, { object: 'bank_account', limit: 25 }));
  } catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.get('/persons', async (req, res) => {
  try {
    const acct = await stripeGet(req.stripeKey, '/account');
    res.json(await stripeGet(req.stripeKey, `/accounts/${acct.id}/persons`, { limit: 25 }));
  } catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.get('/export/:type', (req, res) => {
  const cacheKey = `${keyFingerprint(req.stripeKey)}:/${req.params.type}:{}`;
  const cached = serverCache[cacheKey];
  if (!cached?.data?.length) return res.status(404).json({ error: { message: 'Load data from dashboard first' } });
  const items = cached.data;
  const headers = Object.keys(items[0]).filter(k => typeof items[0][k] !== 'object');
  let csv = headers.join(',') + '\n';
  items.forEach(item => {
    csv += headers.map(h => { let v = item[h]; if (v == null) return ''; return `"${String(v).replace(/"/g, '""')}"`; }).join(',') + '\n';
  });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=stripe_${req.params.type}_${Date.now()}.csv`);
  res.send(csv);
});

module.exports = router;
