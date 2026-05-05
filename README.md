# Stripe Dashboard

A self-hosted Stripe explorer dashboard. Reads your Stripe account data and lets
you manage payment method domains and configurations. **Your secret key is
entered in the UI and stored only in your browser's localStorage** &mdash; the
server keeps no key on disk.

## Run locally

```bash
npm install
npm start
```

Open `http://localhost:3456`. Paste an `sk_live_*` or `sk_test_*` key in the
setup screen.

## Deploy to Railway

```bash
railway init
railway up
railway domain
```

No `STRIPE_SECRET_KEY` env var is required &mdash; users supply their key
through the UI on first load.

Optional env vars (only if you want to route Stripe API calls via a proxy):

- `PROXY_ENABLED=true`
- `PROXY_HOST`, `PROXY_PORT`, `PROXY_USERNAME`, `PROXY_PASSWORD`
- `PORT` (Railway sets this automatically)

## What it does

Read-only views over: account, balance, charges, payment intents, customers,
payouts, disputes, refunds, subscriptions, invoices, products, prices, coupons,
events, radar, webhooks, files, terminal, climate, tax, reporting, more.

Write actions on:
- `payment_method_domains` (add, enable/disable, revalidate)
- `payment_method_configurations` (toggle individual payment methods on/off)

## Security notes

- Never share your secret key.
- Anyone who can open the dashboard URL can use the key they entered, but each
  visitor enters their own key &mdash; the server is stateless and does not
  retain any user's key.
- The `_k=` query parameter is used only for SSE streaming endpoints (because
  `EventSource` can't send custom headers). Treat your Railway logs accordingly.
- To rotate, generate a new key in Stripe, click <b>Settings</b> in the
  dashboard, and swap.
