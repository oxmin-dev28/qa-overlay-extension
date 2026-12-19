// node server/test.mjs — the parts that don't need Paddle: signature check, key format, the HTTP routes with a fake KV
import { createHmac } from 'node:crypto';
import assert from 'node:assert';
import worker, { verifyPaddle, newKey } from './worker.js';

const secret = 'pdl_ntfset_test', body = JSON.stringify({ event_type: 'transaction.completed', data: { id: 'txn_01hv8wptq8987qeep44cyrewp9', customer: { email: 'a@b.co' }, subscription_id: 'sub_01abcdefghij' } });
const ts = Math.floor(Date.now() / 1000), h1 = createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex');
assert(await verifyPaddle(body, `ts=${ts};h1=${h1}`, secret), 'valid signature');
assert(!(await verifyPaddle(body + ' ', `ts=${ts};h1=${h1}`, secret)), 'changed body');
assert(!(await verifyPaddle(body, `ts=${ts - 3600};h1=${h1}`, secret)), 'stale timestamp');
assert.match(newKey(), /^QAO-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

const kv = new Map(), env = { PADDLE_WEBHOOK_SECRET: secret, LICENCES: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
const call = (path, init) => worker.fetch(new Request('https://lic.test' + path, init), env);
let r = await call('/paddle', { method: 'POST', body, headers: { 'paddle-signature': `ts=${ts};h1=${h1}` } });
assert.equal(r.status, 200);
r = await call('/claim?txn=txn_01hv8wptq8987qeep44cyrewp9'); const { key } = await r.json(); assert.match(key, /^QAO-/);
r = await call('/verify', { method: 'POST', body: JSON.stringify({ key }) }); assert.deepEqual(await r.json(), { valid: true, plan: 'Pro', email: 'a@b.co' });
const cancel = JSON.stringify({ event_type: 'subscription.canceled', data: { id: 'sub_01abcdefghij', status: 'canceled' } });
const h2 = createHmac('sha256', secret).update(`${ts}:${cancel}`).digest('hex');
await call('/paddle', { method: 'POST', body: cancel, headers: { 'paddle-signature': `ts=${ts};h1=${h2}` } });
r = await call('/verify', { method: 'POST', body: JSON.stringify({ key }) }); assert.equal((await r.json()).valid, false);
r = await call('/paddle', { method: 'POST', body, headers: { 'paddle-signature': 'ts=1;h1=00' } }); assert.equal(r.status, 401);
console.log('licence server ok');
