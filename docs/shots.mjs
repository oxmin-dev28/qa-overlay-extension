// Retakes the README screenshots: loads the extension into Chromium, opens docs/demo/index.html and walks the panel.
// npm ci && npx playwright install chromium && node docs/shots.mjs   (CHROME_PATH=… to use another Chromium)
// The extension copy gets <all_urls> so the script can inject it without a toolbar click (activeTab).
import { chromium } from 'playwright';
import { cpSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = new URL('..', import.meta.url).pathname, out = join(repo, 'docs/img');
const ext = mkdtempSync(join(tmpdir(), 'qa-ext-'));
cpSync(join(repo, 'extension'), ext, { recursive: true });
const mf = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
mf.host_permissions = ['<all_urls>'];
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(mf));

const URL_ = 'http://fieldnote.test/';
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'qa-prof-')), {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }), headless: true, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
await ctx.route('http://fieldnote.test/**', r => (new URL(r.request().url()).pathname === '/' ? r.fulfill({ path: join(repo, 'docs/demo/index.html') }) : r.fulfill({ status: 404, body: 'Not found' })));
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const page = ctx.pages()[0] || await ctx.newPage();
const P = s => page.locator('#__qa-overlay').locator(s); // open shadow root: CSS pierces it

async function open() {
  await page.goto(URL_); await page.waitForTimeout(600);
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true }); await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['vendor/axe.min.js', 'overlay.js'] }); });
  await P('#t-overview').waitFor(); await page.waitForTimeout(3500); // axe + async checks
}
const shot = async (name, clip) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, name + '.png'), clip }); console.log(name); };
const panel = async () => { const b = await P('section.p').first().boundingBox().catch(() => null); return b && { x: b.x - 16, y: b.y - 16, width: b.width + 32, height: b.height + 32 }; };
const row = t => P('#groups button.nav').filter({ hasText: t }).first();

await open();
// 1. hero: everything outlined
await P('#t-issues').click(); await P('#showall').click(); await shot('hero');
await P('#showall').click();
// 2. overview
await P('#t-overview').click(); await shot('overview', await panel());
// 3. issue detail + hover dims the page
await P('#t-issues').click(); await row(/contrast/i).click(); await P('#d-occ .nav').first().hover(); await shot('detail');
// 4. inspector
await page.keyboard.press('Escape'); await P('#insp').click(); await page.mouse.move(400, 255); await shot('inspector');
await P('#insp').click();
// 5. checks: run keyboard, links, forms; tab order on the page
await P('#t-tools').click(); await P('#kbrun').click(); await page.waitForTimeout(6000);
await shot('keyboard'); // Tab order is shown right after the run
for (const b of ['#poprun', '#lkrun', '#fmrun', '#seorun']) { await P(b).click(); await page.waitForTimeout(2500); }
await P('#kbshow').click(); await page.mouse.move(700, 880);
await shot('checks', await panel());
// 6. simulate: reduced motion (real emulation via the extension)
await P('#m-motion').click(); await page.waitForTimeout(2500); await P('#t-issues').click(); await P('#q').fill('motion'); await P('#showall').click(); await shot('motion');
await P('#showall').click(); await P('#q').fill('');
await P('#t-tools').click(); await P('#m-motion').click(); await page.waitForTimeout(800);
// 7. page tab
await P('#t-page').click(); await shot('page', await panel());
// 8. collapsed bar
await P('#min').click(); await shot('collapsed', { x: 0, y: 0, width: 1440, height: 180 }); await P('#min').click();
// 9. screen reader view (Chrome's accessibility tree) with the third row selected
await P('#t-tools').click(); await P('#openreader').click();
await page.waitForFunction(() => /From Chrome|Approximation/.test(document.getElementById('__qa-overlay').shadowRoot.getElementById('reader-body').textContent), null, { timeout: 20000 });
await page.emulateMedia({ colorScheme: 'light' }); await P('#rl .rd').nth(3).click(); await shot('reader'); await page.keyboard.press('Escape');
// 10. dark theme
await page.emulateMedia({ colorScheme: 'dark' }); await P('#t-issues').click(); await shot('dark', await panel());

await ctx.close();
