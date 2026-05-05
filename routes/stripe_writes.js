const express = require('express');
const axios = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');

const router = express.Router();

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

function flatten(prefix, value, out) {
  if (value === null || value === undefined) return;
  if (Array.isArray(value)) {
    value.forEach((v, i) => flatten(`${prefix}[${i}]`, v, out));
  } else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      flatten(prefix ? `${prefix}[${k}]` : k, v, out);
    }
  } else {
    out.push([prefix, String(value)]);
  }
}

async function stripePost(key, path, body = {}) {
  const params = new URLSearchParams();
  const flat = [];
  flatten('', body, flat);
  flat.forEach(([k, v]) => params.append(k, v));
  const client = createClient(key);
  return (await client.post(path, params.toString())).data;
}

function errJson(e) { return e.response?.data || { error: { message: e.message } }; }
function errStatus(e) { return e.response?.status || 500; }

router.post('/payment_method_domains', async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.domain_name) return res.status(400).json({ error: { message: 'domain_name is required' } });
    res.json(await stripePost(req.stripeKey, '/payment_method_domains', body));
  } catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.post('/payment_method_domains/:id/validate', async (req, res) => {
  try { res.json(await stripePost(req.stripeKey, `/payment_method_domains/${req.params.id}/validate`, {})); }
  catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.post('/payment_method_domains/:id', async (req, res) => {
  try { res.json(await stripePost(req.stripeKey, `/payment_method_domains/${req.params.id}`, req.body || {})); }
  catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

router.post('/payment_method_configurations/:id', async (req, res) => {
  try { res.json(await stripePost(req.stripeKey, `/payment_method_configurations/${req.params.id}`, req.body || {})); }
  catch (e) { res.status(errStatus(e)).json(errJson(e)); }
});

module.exports = router;
