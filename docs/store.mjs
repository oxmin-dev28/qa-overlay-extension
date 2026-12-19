// Chrome Web Store images: five 1280×800 screenshots and the 440×280 promo tile, into store/.
//   npm ci && npx playwright install chromium && node docs/store.mjs   (CHROME_PATH=… to use another Chromium)
import { chromium } from 'playwright';
import { cpSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = new URL('..', import.meta.url).pathname, out = join(repo, 'store');
mkdirSync(out, { recursive: true });
const ext = mkdtempSync(join(tmpdir(), 'qa-ext-'));
cpSync(join(repo, 'extension'), ext, { recursive: true });
const mf = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
mf.host_permissions = ['<all_urls>'];
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(mf));

const launch = scheme => chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'qa-prof-')), {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: scheme,
  args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
async function session(scheme, steps) {
  const ctx = await launch(scheme);
  await ctx.route('**/*', r => r.abort());
  await ctx.route('http://fieldnote.test/**', r => (new URL(r.request().url()).pathname === '/' ? r.fulfill({ path: join(repo, 'docs/demo/index.html') }) : r.fulfill({ status: 404, body: 'Not found' })));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('http://fieldnote.test/'); await page.waitForTimeout(600);
  await sw.evaluate(async () => { await chrome.storage.local.set({ 'qa-seen': 1 }); const [t] = await chrome.tabs.query({ active: true }); await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['vendor/axe.min.js', 'overlay.js'] }); });
  const P = s => page.locator('#__qa-overlay').locator(s);
  await P('#t-overview').waitFor(); await page.waitForTimeout(3500);
  const shot = async name => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, name + '.png') }); console.log(name); };
  await steps(page, P, shot);
  await ctx.close();
}

await session('light', async (page, P, shot) => {
  await P('#t-issues').click(); await P('#showall').click(); await shot('1-every-problem-on-the-page');
  await P('#showall').click(); await P('#groups button.nav').first().click(); await P('#d-occ .nav').first().hover(); await shot('2-why-how-where');
  await page.keyboard.press('Escape'); await P('#t-tools').click(); await P('#kbrun').click(); await page.waitForTimeout(6000); await page.mouse.move(640, 790); await shot('3-real-keyboard-test');
  await P('#t-tools').click(); await P('#openpro').click(); await shot('4-pro');
});
await session('dark', async (page, P, shot) => { await P('#t-overview').click(); await shot('5-dark-theme'); });

// promo tile 440×280
const ctx = await launch('light'); const page = ctx.pages()[0] || await ctx.newPage();
await page.setViewportSize({ width: 440, height: 280 });
await page.setContent(`<body style="margin:0;width:440px;height:280px;display:grid;place-items:center;background:#111113;color:#ededef;font:600 15px/1.3 Inter,-apple-system,system-ui,sans-serif">
<div style="display:grid;gap:14px;justify-items:center;text-align:center">
<div style="width:44px;height:44px;border-radius:12px;background:#ededef;display:grid;place-items:center"><div style="width:22px;height:22px;border:3px solid #111113;border-radius:6px;display:grid;place-items:center"><div style="width:6px;height:6px;border-radius:50%;background:#111113"></div></div></div>
<div style="font-size:26px;letter-spacing:-.02em">QA Overlay</div>
<div style="font-weight:500;color:#a1a1aa;max-width:340px">Launch QA for any website: accessibility, privacy, SEO, performance</div>
<div style="display:flex;gap:8px;font-size:12px;font-weight:500">
<span style="padding:4px 8px;border-radius:6px;background:#2a1514;color:#ff6b63">▲ Blockers</span><span style="padding:4px 8px;border-radius:6px;background:#2a2110;color:#f2b23e">◆ Should fix</span><span style="padding:4px 8px;border-radius:6px;background:#122036;color:#5ea1ff">○ Polish</span></div></div></body>`);
await page.screenshot({ path: join(out, 'promo-tile-440x280.png') }); console.log('promo-tile-440x280');
await ctx.close();
