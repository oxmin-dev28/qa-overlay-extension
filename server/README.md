# Licence server

A Cloudflare Worker that turns a paid [Paddle](https://www.paddle.com) transaction into a QA Overlay Pro key, and answers the extension's licence checks. Paddle is the seller of record, so it handles VAT and pays out to your bank account.

| Route | Who calls it | What it does |
|---|---|---|
| `POST /paddle` | Paddle webhooks | `transaction.completed` creates a key; `subscription.*` turns it on or off |
| `GET /claim?txn=txn_…` | your checkout success page | returns the key for a finished transaction (202 while the webhook is still on its way) |
| `POST /verify` | the extension | `{ key }` → `{ valid, plan, email }` |

## Set up

1. Paddle: create the products (Pro monthly, Pro yearly, lifetime), a notification destination pointing to `https://<worker>/paddle` with `transaction.completed` and the `subscription.*` events, and copy its secret.
2. `npx wrangler kv namespace create LICENCES` and put the id in `wrangler.toml`.
3. `npx wrangler secret put PADDLE_WEBHOOK_SECRET`, then `npx wrangler deploy`.
4. In `extension/background.js` set `LICENCE_API` to the Worker's URL.
5. On the checkout success page (Paddle `successUrl` with `?_ptxn={transaction_id}`), call `/claim?txn=…` until it returns the key, and show it.
6. Run a sandbox purchase end to end before switching Paddle to live.

`node server/test.mjs` checks the signature verification and the three routes with a fake KV store. It has not run against a real Paddle account yet.
