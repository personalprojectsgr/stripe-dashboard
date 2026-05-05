require('dotenv').config();
const express = require('express');
const path = require('path');
const axios = require('axios');
const stripeRoutes = require('./routes/stripe');
const stripeWriteRoutes = require('./routes/stripe_writes');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    has_env_key: !!process.env.STRIPE_SECRET_KEY,
    proxy_enabled: process.env.PROXY_ENABLED === 'true'
  });
});

app.post('/api/key/validate', async (req, res) => {
  const key = req.headers['x-stripe-key'] || req.query._k || (req.body && req.body.key);
  if (!key) return res.status(400).json({ ok: false, error: { message: 'No key provided' } });
  try {
    const resp = await axios.get('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${key}` },
      timeout: 15000
    });
    const a = resp.data;
    res.json({
      ok: true,
      mode: key.startsWith('sk_live') ? 'live' : (key.startsWith('sk_test') ? 'test' : 'unknown'),
      account: {
        id: a.id, country: a.country, default_currency: a.default_currency,
        business_name: a.business_profile?.name || a.settings?.dashboard?.display_name,
        email: a.email, charges_enabled: a.charges_enabled, payouts_enabled: a.payouts_enabled
      }
    });
  } catch (e) {
    const status = e.response?.status || 500;
    const msg = e.response?.data?.error?.message || e.message;
    res.status(status).json({ ok: false, error: { message: msg } });
  }
});

app.use('/api', stripeWriteRoutes);
app.use('/api', stripeRoutes);

const PORT = process.env.PORT || 3456;
app.listen(PORT, () => {
  console.log(`Stripe Dashboard running on port ${PORT}`);
  console.log(`Has env key: ${!!process.env.STRIPE_SECRET_KEY}, Proxy: ${process.env.PROXY_ENABLED === 'true' ? 'ENABLED' : 'DISABLED'}`);
});
