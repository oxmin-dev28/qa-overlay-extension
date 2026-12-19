// Site audit: opens each page of one site in a minimized window, runs the overlay's checks headless, builds one report.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const col = s => (s >= 90 ? 'var(--li)' : s >= 60 ? 'var(--wa)' : 'var(--er)');
const path = u => { try { const x = new URL(u); return x.pathname + x.search; } catch { return u; } };
let site, results = [], prevRun, done = false;
const CONCURRENCY = 2, MAX_WAIT = 30000;

(async () => {
  ({ site } = await chrome.storage.session.get('site'));
  if (!site) { $('sub').textContent = 'Open the overlay on a site, go to Tests and press “Audit site”.'; $('start').disabled = true; return; }
  $('h').innerHTML = `${esc(new URL(site.origin).host)} <em>audit</em>`;
  $('sub').textContent = `${site.urls.length} pages · from ${site.from}${site.total > site.urls.length ? ` · ${site.total} found, Free audits the first ${site.urls.length} — Pro audits the whole site` : ''}`;
  prevRun = (await chrome.storage.local.get('site:' + site.origin))['site:' + site.origin];
  if (prevRun) $('delta').innerHTML = `Last site audit ${esc(new Date(prevRun.at).toLocaleString())} · score ${prevRun.score} · ${prevRun.total} issues`;
  results = site.urls.map(url => ({ url, state: 'waiting' }));
  renderRows();
})();

$('start').onclick = async () => {
  // asked at click time, for this one site only — the extension has no standing access to any site
  const ok = await chrome.permissions.request({ origins: [site.origin + '/*', ...variants().map(v => v + '/*')] }); // + http / www spellings for the domain check
  if (!ok) { $('sub').textContent = 'Access wasn’t granted — the audit needs to open this site’s pages.'; return; }
  $('start').disabled = true; $('start').textContent = 'Auditing…';
  const win = await chrome.windows.create({ focused: false, state: 'minimized', url: 'about:blank' });
  let i = 0;
  const worker = async () => {
    while (i < results.length) {
      const r = results[i++];
      r.state = 'running'; renderRows();
      try { r.sum = await auditUrl(r.url, win.id); r.state = 'done'; } catch (e) { r.state = 'failed'; r.err = e.message; }
      renderRows(); progress();
    }
  };
  try { await Promise.all(Array.from({ length: CONCURRENCY }, worker)); }
  finally { chrome.windows.remove(win.id).catch(() => {}); }
  await finish();
};

function waitLoad(tabId) {
  return new Promise(res => {
    const l = (id, info) => { if (id === tabId && info.status === 'complete') { clearTimeout(t); chrome.tabs.onUpdated.removeListener(l); res(); } };
    const t = setTimeout(() => { chrome.tabs.onUpdated.removeListener(l); res(); }, MAX_WAIT); // slow page: audit what's there
    chrome.tabs.onUpdated.addListener(l);
  });
}
async function auditUrl(url, windowId) {
  const tab = await chrome.tabs.create({ url, active: false, windowId });
  try {
    await waitLoad(tab.id);
    await new Promise(r => setTimeout(r, 1500)); // let scripts and fonts settle
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, func: () => { self.__QA_MODE = 'headless'; } });
    await chrome.scripting.executeScript({ target, files: ['vendor/axe.min.js', 'overlay.js'] });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: () => self.__qaScan() });
    if (!result) throw new Error('no result');
    return result;
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

function progress() {
  const n = results.filter(r => r.state === 'done' || r.state === 'failed').length;
  $('prog').style.width = (n / results.length) * 100 + '%';
  const ok = results.filter(r => r.sum);
  if (ok.length) { const s = Math.round(ok.reduce((a, r) => a + r.sum.score, 0) / ok.length); $('big').innerHTML = `${s}<small>/100</small>`; $('big').style.setProperty('--sc', col(s)); }
  stats();
}
function stats() {
  const ok = results.filter(r => r.sum), e = ok.reduce((a, r) => a + r.sum.errors, 0), w = ok.reduce((a, r) => a + r.sum.warns, 0);
  $('stat').innerHTML = `<div><b>${ok.length}/${results.length}</b><span>Pages</span></div><div><b class="e">${e}</b><span>Errors</span></div><div><b class="wn">${w}</b><span>Warnings</span></div><div><b>${results.filter(r => r.state === 'failed').length}</b><span>Failed</span></div>`;
}
const topOf = sum => Object.values(sum.kinds).sort((a, b) => (b.sev === 'error') - (a.sev === 'error') || b.n - a.n).slice(0, 3).map(k => `${k.t} ×${k.n}`).join(' · ');
function renderRows() {
  const prevPages = (prevRun && prevRun.pages) || {};
  $('rows').innerHTML = results.map(r => {
    const p = prevPages[r.url];
    const change = r.sum && p ? (r.sum.score - p.score) : null;
    const scoreCell = r.sum ? `<span class="sc" style="color:${col(r.sum.score)}">${r.sum.score}</span>${change ? ` <span class="chg ${change > 0 ? 'ok' : 'e'}">${change > 0 ? '+' : ''}${change}</span>` : ''}` : `<span class="mu">${r.state === 'running' ? '…' : r.state === 'failed' ? 'failed' : '—'}</span>`;
    return `<tr><td class="p"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(path(r.url))}</a><small>${esc(r.sum ? r.sum.title : r.err || '')}</small></td><td>${scoreCell}</td><td>${r.sum ? `<span class="e">${r.sum.errors}</span> / <span class="wn">${r.sum.warns}</span>` : ''}</td><td class="top3">${r.sum ? esc(topOf(r.sum) || 'clean') : ''}</td></tr>`;
  }).join('');
}

// http://, www and bare-domain spellings of the audited site (staging has no www)
function variants() {
  const u = new URL(site.origin), bare = u.host.replace(/^www\./, ''), hosts = /\.webflow\.io$/.test(bare) || /^(localhost|[\d.]+|\[.*\])$/.test(u.hostname) ? [u.host] : [bare, 'www.' + bare]; // staging, localhost and IPs have no www
  return hosts.flatMap(h => ['https://' + h, 'http://' + h]).filter(o => o !== site.origin);
}
// Each spelling must land on one https host. Extension pages with host access see where redirects end.
async function domainChecks() {
  const out = [], end = {};
  for (const o of variants()) { try { const r = await fetch(o + '/', { credentials: 'omit', cache: 'no-store' }); end[o] = new URL(r.url).origin; } catch (e) { end[o] = null; } }
  const home = await fetch(site.origin + '/', { credentials: 'omit', cache: 'no-store' }).then(r => new URL(r.url).origin, () => site.origin);
  Object.entries(end).forEach(([o, f]) => {
    if (!f) { if (o.startsWith('http://') && o.replace('http://', 'https://') === site.origin) out.push(['e', `${o} doesn't answer`]); return; } // a missing www is fine
    if (f.startsWith('http://')) out.push(['e', `${o} stays on http — no redirect to https`]);
    else if (f !== home) out.push(['e', `${o} serves the site without redirecting to ${home} — two copies of the site`]);
  });
  const miss = await fetch(site.origin + '/qa-overlay-missing-' + Date.now(), { credentials: 'omit' }).catch(() => null);
  if (miss && miss.ok) out.push(['e', `Missing pages answer ${miss.status} instead of 404 (soft 404)`]);
  return out;
}
const norm = p => p.replace(/\/$/, '') || '/';
function siteChecks(ok) {
  const out = [];
  const dupes = (key, label) => {
    const by = {}; ok.forEach(r => { const v = (r.sum[key] || '').trim().toLowerCase(); if (v) (by[v] = by[v] || []).push(path(r.url)); });
    Object.values(by).filter(p => p.length > 1).forEach(p => out.push(['w', `Same ${label} on ${p.length} pages: ${p.slice(0, 4).join(', ')}${p.length > 4 ? '…' : ''}`]));
  };
  dupes('title', 'title'); dupes('desc', 'meta description');
  const ogs = {}; ok.forEach(r => { if (r.sum.og) ogs[r.sum.og] = (ogs[r.sum.og] || 0) + 1; }); // one share image everywhere = CMS templates not bound
  Object.entries(ogs).forEach(([img, n]) => { if (n > 2 && n >= ok.length / 2) out.push(['w', `Same share image on ${n} of ${ok.length} pages: ${img.split('/').pop().slice(0, 50)} — bind CMS templates to an image field`]); });
  if (site.from === 'sitemap.xml') { // orphans: in the sitemap, but no audited page links to them
    const linked = new Set(); ok.forEach(r => (r.sum.links || []).forEach(l => { if (norm(l) !== norm(new URL(r.url).pathname)) linked.add(norm(l)); }));
    const orphans = ok.map(r => norm(new URL(r.url).pathname)).filter(p => p !== '/' && !linked.has(p));
    if (orphans.length) out.push(['w', `${orphans.length} page${orphans.length > 1 ? 's' : ''} no other page links to: ${orphans.slice(0, 6).join(', ')}${orphans.length > 6 ? '…' : ''}`]);
  }
  return out;
}

async function finish() {
  const ok = results.filter(r => r.sum);
  done = true; $('start').textContent = 'Done'; $('export').disabled = !ok.length;
  if (!ok.length) return;
  // most common problem types, by how many pages they appear on
  const common = {};
  ok.forEach(r => Object.entries(r.sum.kinds).forEach(([k, v]) => { const c = common[k] || (common[k] = { t: v.t, sev: v.sev, pages: 0, n: 0, where: [] }); c.pages++; c.n += v.n; if (v.sev === 'error') c.sev = 'error'; c.where.push({ url: r.url, n: v.n, occ: v.occ || [] }); }));
  const list = Object.values(common).sort((a, b) => b.pages - a.pages || b.n - a.n);
  const places = c => c.where.map(w => `<li><a href="${esc(w.url)}" target="_blank" rel="noopener">${esc(path(w.url))}</a>${w.occ.map(o => `<span>${esc(o.msg)}${o.sel ? `<code>${esc(o.sel)}</code>` : ''}</span>`).join('')}${w.n > w.occ.length ? `<span class="more">+${w.n - w.occ.length} more on this page — open it with the overlay</span>` : ''}</li>`).join('');
  $('common').innerHTML = list.map(c => `<details class="row" style="--c:${c.sev === 'error' ? 'var(--er)' : 'var(--wa)'}"><summary><div>${esc(c.t)}<small>${c.n} times on ${c.pages} of ${ok.length} pages${c.pages === ok.length && ok.length > 2 ? ' — probably a shared component: fix once' : ''}</small></div><span class="pill">${c.pages}</span></summary><ul class="where">${places(c)}</ul></details>`).join('') || '<p class="empty">Nothing common.</p>';
  const checks = siteChecks(ok).concat(await domainChecks().catch(() => []));
  $('site').innerHTML = checks.map(([sev, t]) => `<div class="row" style="--c:${sev === 'e' ? 'var(--er)' : 'var(--wa)'}"><div>${esc(t)}</div><span class="pill">${sev === 'e' ? 'error' : 'warn'}</span></div>`).join('') || '<p class="empty">Titles, descriptions, internal links, http/www redirects and 404 look fine.</p>';
  const seo = ok.filter(r => r.sum.seo.length);
  $('seo').innerHTML = seo.map(r => `<div class="row"><div>${esc(path(r.url))}<small>${esc(r.sum.seo.join(' · '))}</small></div></div>`).join('') || '<p class="empty">No SEO warnings.</p>';
  const score = Math.round(ok.reduce((a, r) => a + r.sum.score, 0) / ok.length), total = ok.reduce((a, r) => a + r.sum.errors + r.sum.warns, 0);
  if (prevRun) $('delta').innerHTML = `Since ${esc(new Date(prevRun.at).toLocaleString())}: score ${prevRun.score} → <b>${score}</b> · issues ${prevRun.total} → <b>${total}</b>`;
  const pages = {}; ok.forEach(r => (pages[r.url] = { score: r.sum.score, errors: r.sum.errors, warns: r.sum.warns }));
  await chrome.storage.local.set({ ['site:' + site.origin]: { at: Date.now(), score, total, pages } });
  window.__report = { score, total, list, seo, ok, checks };
}

$('export').onclick = () => {
  const { score, total, list, seo, ok, checks } = window.__report || {};
  if (!ok) return;
  const host = new URL(site.origin).host;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Site audit · ${esc(host)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f8f8f9;color:#1b1b1f;font:15px/1.55 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}.w{max-width:980px;margin:0 auto;padding:40px 24px 64px}
.k{font-size:13px;font-weight:500;color:#6f6f7a}h1{font-size:30px;font-weight:600;letter-spacing:-.025em;margin:8px 0 4px}
.hero{display:flex;gap:20px;align-items:center;flex-wrap:wrap;margin:24px 0;padding:20px 24px;background:#fff;color:#1b1b1f;border-radius:12px;box-shadow:0 0 0 1px rgb(0 0 0 / .07)}.hero b{font-size:48px;line-height:1;font-weight:600;letter-spacing:-.03em;color:${score >= 90 ? '#2b8a5e' : score >= 60 ? '#b86e00' : '#d93d42'}}.hero p{margin:0;color:#6f6f7a;font-size:13px}
button{margin-left:auto;font:500 13px inherit;padding:9px 14px;border-radius:7px;border:0;background:#1b1b1f;color:#fff;cursor:pointer}
h2{font-size:17px;font-weight:600;border-bottom:1px solid #e6e6ea;padding-bottom:8px;margin-top:32px}h3{font-size:14px;font-weight:600;margin:18px 0 6px}code{font:12px ui-monospace,Menlo,monospace;color:#6f6f7a;word-break:break-all}table{width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden;font-size:14px;box-shadow:0 0 0 1px rgb(0 0 0 / .07)}td,th{padding:9px 12px;border-bottom:1px solid #efeff2;text-align:left;vertical-align:top}th{font-size:12px;font-weight:500;color:#6f6f7a}
.e{color:#d93d42}.w2{color:#b86e00}small{color:#6f6f7a}@media print{body{background:#fff}button{display:none}.hero{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="w"><p class="k">Site accessibility &amp; quality audit</p><h1>${esc(host)}</h1><p><small>${esc(new Date().toLocaleString())} · ${ok.length} pages · WCAG 2.2 A/AA via axe-core + quality checks</small></p>
<div class="hero"><b>${score}</b><div><p style="color:#1b1b1f;font-size:17px;font-weight:600">Average score</p><p>${total} issues across ${ok.length} pages</p></div><button onclick="print()">Save as PDF</button></div>
<h2>Most common problems</h2><table><tr><th>Problem</th><th>Pages</th><th>Times</th></tr>${list.map(c => `<tr><td class="${c.sev === 'error' ? 'e' : 'w2'}">${esc(c.t)}</td><td>${c.pages} / ${ok.length}</td><td>${c.n}</td></tr>`).join('')}</table>
<h2>Where</h2>${list.map(c => `<h3 class="${c.sev === 'error' ? 'e' : 'w2'}">${esc(c.t)} <small>· ${c.n} on ${c.pages} pages</small></h3><table>${c.where.flatMap(w => (w.occ.length ? w.occ : [{ msg: '', sel: '' }]).map((o, i) => `<tr><td style="width:28%">${i ? '' : `<a href="${esc(w.url)}">${esc(path(w.url))}</a>`}</td><td>${esc(o.msg)}${o.sel ? `<br><code>${esc(o.sel)}</code>` : ''}</td></tr>`).concat(w.n > w.occ.length ? [`<tr><td></td><td><small>+${w.n - w.occ.length} more on this page</small></td></tr>`] : [])).join('')}</table>`).join('')}
${checks.length ? `<h2>Site checks</h2><table>${checks.map(([sev, t]) => `<tr><td class="${sev === 'e' ? 'e' : 'w2'}">${esc(t)}</td></tr>`).join('')}</table>` : ''}
<h2>Pages</h2><table><tr><th>Page</th><th>Score</th><th>Errors</th><th>Warnings</th><th>Top problems</th></tr>${ok.map(r => `<tr><td>${esc(path(r.url))}<br><small>${esc(r.sum.title)}</small></td><td><b>${r.sum.score}</b></td><td class="e">${r.sum.errors}</td><td class="w2">${r.sum.warns}</td><td><small>${esc(topOf(r.sum) || 'clean')}</small></td></tr>`).join('')}</table>
${seo.length ? `<h2>SEO warnings</h2><table>${seo.map(r => `<tr><td>${esc(path(r.url))}</td><td><small>${esc(r.sum.seo.join(' · '))}</small></td></tr>`).join('')}</table>` : ''}
<p><small>Automated checks catch part of WCAG problems; keyboard and screen reader passes are still needed. Generated by QA Overlay.</small></p></div></body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = `site-audit-${host}-${new Date().toISOString().slice(0, 10)}.html`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
