// QA Overlay licence server — a Cloudflare Worker with one KV namespace (LICENCES).
// Paddle sells Pro; this Worker turns a paid Paddle transaction into a key and answers the extension's checks.
//   POST /paddle    Paddle webhook (transaction.completed, subscription.updated / canceled / past_due)
//   GET  /claim?txn=txn_…   the checkout success page asks for the key of a finished transaction
//   POST /verify    { key } → { valid, plan, email }   called by the extension (background.js)
// Secrets: PADDLE_WEBHOOK_SECRET (Paddle → Developer tools → Notifications → the destination's secret key).
// Not tested against a live Paddle account yet: run a sandbox purchase before launch (see README.md).

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });

// Paddle-Signature: ts=1671552777;h1=hex(HMAC-SHA256(secret, `${ts}:${rawBody}`))
export async function verifyPaddle(raw, header, secret, now = Date.now()) {
  const parts = Object.fromEntries((header || '').split(';').map(p => p.split('=')));
  if (!parts.ts || !parts.h1) return false;
  if (Math.abs(now / 1000 - Number(parts.ts)) > 300) return false; // replayed or stale
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${parts.ts}:${raw}`));
  const hex = [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== parts.h1.length) return false;
  let diff = 0; for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ parts.h1.charCodeAt(i); // constant time
  return diff === 0;
}

export function newKey() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
  const b = crypto.getRandomValues(new Uint8Array(12));
  const s = [...b].map(x => A[x % A.length]).join('');
  return `QAO-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

    if (url.pathname === '/paddle' && req.method === 'POST') {
      const raw = await req.text();
      if (!(await verifyPaddle(raw, req.headers.get('paddle-signature'), env.PADDLE_WEBHOOK_SECRET))) return json({ error: 'bad signature' }, 401);
      const ev = JSON.parse(raw), d = ev.data || {};
      if (ev.event_type === 'transaction.completed') {
        if (await env.LICENCES.get('txn:' + d.id)) return json({ ok: true }); // Paddle retries: one key per transaction
        const key = newKey();
        const lic = { key, status: 'active', plan: d.subscription_id ? 'Pro' : 'Pro lifetime', email: (d.customer && d.customer.email) || '', customer: d.customer_id || '', subscription: d.subscription_id || '', created: Date.now() };
        await env.LICENCES.put('key:' + key, JSON.stringify(lic));
        await env.LICENCES.put('txn:' + d.id, key);
        if (lic.subscription) await env.LICENCES.put('sub:' + lic.subscription, key);
      }
      if (/^subscription\.(updated|canceled|past_due|paused|activated|resumed)$/.test(ev.event_type)) {
        const key = await env.LICENCES.get('sub:' + d.id);
        if (key) {
          const lic = JSON.parse(await env.LICENCES.get('key:' + key));
          lic.status = d.status === 'active' || d.status === 'trialing' || d.status === 'past_due' ? 'active' : 'inactive'; // past_due: Paddle is still retrying the card
          await env.LICENCES.put('key:' + key, JSON.stringify(lic));
        }
      }
      return json({ ok: true });
    }

    if (url.pathname === '/claim' && req.method === 'GET') {
      const txn = url.searchParams.get('txn') || '';
      if (!/^txn_[a-z0-9]{10,40}$/.test(txn)) return json({ error: 'bad transaction id' }, 400);
      const key = await env.LICENCES.get('txn:' + txn);
      return key ? json({ key }) : json({ pending: true }, 202); // the webhook can arrive a few seconds after the redirect
    }

    if (url.pathname === '/verify' && req.method === 'POST') {
      const { key } = await req.json().catch(() => ({}));
      if (typeof key !== 'string' || !/^QAO-[A-Z0-9-]{6,40}$/.test(key)) return json({ valid: false, error: 'Keys look like QAO-XXXX-XXXX-XXXX' });
      const raw = await env.LICENCES.get('key:' + key);
      if (!raw) return json({ valid: false, error: 'Unknown key' });
      const lic = JSON.parse(raw);
      return lic.status === 'active' ? json({ valid: true, plan: lic.plan, email: lic.email }) : json({ valid: false, error: 'This subscription has ended' });
    }

    return json({ error: 'not found' }, 404);
  },
};
