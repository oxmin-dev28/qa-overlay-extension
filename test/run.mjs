// End-to-end checks: loads the built extension into Chromium, scans each fixture page and compares
// the problem types found with test/snapshots/<fixture>.json. Also opens the panel once to make sure the UI renders.
//   npm i -D playwright && npx playwright install chromium
//   node test/run.mjs            # compare
//   node test/run.mjs --update   # rewrite the snapshots after an intended change
// CHROME_PATH=/path/to/chrome uses that browser instead of Playwright's own.
import { chromium } from 'playwright';
import { cpSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = new URL('..', import.meta.url).pathname;
const UPDATE = process.argv.includes('--update');
const ext = mkdtempSync(join(tmpdir(), 'qa-ext-'));
cpSync(join(repo, 'extension'), ext, { recursive: true });
const mf = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
mf.host_permissions = ['<all_urls>']; // inject without a toolbar click (activeTab)
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(mf));

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'qa-prof-')), {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  headless: true, viewport: { width: 1440, height: 900 },
  args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
const fixtures = readdirSync(join(repo, 'test/fixtures')).filter(f => f.endsWith('.html')).sort();
await ctx.route('**/*', r => r.abort()); // hermetic: nothing leaves the machine
await ctx.route('http://fixture.test/**', r => {
  const p = new URL(r.request().url()).pathname.slice(1) || 'index.html';
  const f = join(repo, 'test/fixtures', p);
  return existsSync(f) && p.endsWith('.html') ? r.fulfill({ path: f, contentType: 'text/html' }) : r.fulfill({ status: 404, body: 'Not found' });
});
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const page = ctx.pages()[0] || await ctx.newPage();
const inject = (files, headless) => sw.evaluate(async ({ files, headless }) => {
  const [t] = await chrome.tabs.query({ active: true });
  const target = { tabId: t.id };
  if (headless) await chrome.scripting.executeScript({ target, func: () => { self.__QA_MODE = 'headless'; } });
  await chrome.scripting.executeScript({ target, files });
  if (!headless) return null;
  const [{ result }] = await chrome.scripting.executeScript({ target, func: () => self.__qaScan() });
  return result;
}, { files, headless });

// depend on the fonts the machine has (text width decides tap-target sizes): not compared
const VARIES = new Set(['target-size']);
let failed = 0;
const fail = m => { failed++; console.error('  ✗ ' + m); };
mkdirSync(join(repo, 'test/snapshots'), { recursive: true });

for (const f of fixtures) {
  await page.goto('http://fixture.test/' + f); await page.waitForTimeout(800);
  const sum = await inject(['vendor/axe.min.js', 'overlay.js'], true);
  const got = Object.fromEntries(Object.entries(sum.kinds).filter(([k]) => !VARIES.has(k)).map(([k, v]) => [k, v.sev]).sort());
  const snap = join(repo, 'test/snapshots', f.replace(/\.html$/, '.json'));
  console.log(`${f}: ${Object.keys(got).length} problem types, platform ${sum.platform || '—'}`);
  if (UPDATE || !existsSync(snap)) { writeFileSync(snap, JSON.stringify({ platform: sum.platform || null, kinds: got }, null, 2) + '\n'); console.log('  snapshot written'); continue; }
  const want = JSON.parse(readFileSync(snap, 'utf8'));
  if ((want.platform || null) !== (sum.platform || null)) fail(`platform ${sum.platform} ≠ ${want.platform}`);
  for (const k of Object.keys(want.kinds)) if (!(k in got)) fail(`missing: ${k}`); else if (got[k] !== want.kinds[k]) fail(`${k}: ${got[k]} ≠ ${want.kinds[k]}`);
  for (const k of Object.keys(got)) if (!(k in want.kinds)) fail(`new: ${k} (${got[k]}) — run with --update if intended`);
}

// UI smoke test: the panel opens, the tabs work, an issue opens, Esc goes back
await page.goto('http://fixture.test/' + fixtures[0]); await page.waitForTimeout(800);
await inject(['vendor/axe.min.js', 'overlay.js'], false);
const P = s => page.locator('#__qa-overlay').locator(s);
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && /qa|overlay/i.test(m.text())) errs.push(m.text()); });
try {
  await P('#t-issues').waitFor({ timeout: 10000 }); await page.waitForTimeout(3000);
  await P('#t-issues').click();
  const rows = await P('#groups button.nav').count();
  if (!rows) fail('UI: no issue rows'); else console.log(`UI: ${rows} issue rows`);
  await P('#groups button.nav').first().click();
  await P('#d-occ').waitFor({ timeout: 3000 });
  await page.keyboard.press('Escape');
  for (const t of ['#t-overview', '#t-tools', '#t-page']) await P(t).click();
  let step = 'Pro view'; const at = s => { step = s; };
  try {
    await P('#t-tools').click(); await P('#openpro').click(); await P('#lic-k').waitFor({ timeout: 3000 }); // Pro view with the licence form
    at('activate'); await P('#lic-k').fill('QAO-DEV-PRO'); await P('#lic button[type=submit]').click(); await P('#pro-off').waitFor({ timeout: 5000 }); // unpacked build: the developer key works
    at('history'); await P('[data-back]:visible').first().click(); await P('#openhist').click(); await P('#h-body .spark, #h-body .empty').first().waitFor({ timeout: 5000 });
    at('branding'); await P('[data-back]:visible').first().click(); await P('#openbrand').click(); await P('#b-name').waitFor({ timeout: 3000 });
    at('export menu'); await P('[data-back]:visible').first().click(); await P('#export').click(); await P('#x-ai').waitFor({ timeout: 3000 }); await P('#x-ai').click();
    at('shortcuts'); await P('#t-issues').focus(); await page.keyboard.press('?'); await P('.keys').waitFor({ timeout: 3000 });
  } catch (e) { throw new Error(step + ': ' + e.message.split('\n')[0]); }
  console.log('UI: Pro, history, branding, export menu and shortcuts open');

} catch (e) { fail('UI: ' + e.message.split('\n')[0]); }
if (errs.length) fail('UI errors: ' + errs.join('; '));

await ctx.close();
if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nall ok');
