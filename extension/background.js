// Click the icon (or Alt+Shift+A) to toggle the overlay on the current tab.
// activeTab grants access to this one tab only, and only at the moment of the click.
chrome.action.onClicked.addListener(async tab => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['vendor/axe.min.js', 'overlay.js'] });
    chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch (e) {
    // chrome://, the Web Store and PDF viewers can't be scripted by any extension
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#ff5b4f' });
    chrome.action.setBadgeText({ tabId: tab.id, text: '×' });
    chrome.action.setTitle({ tabId: tab.id, title: "QA Overlay can't run on this page" });
  }
});

// Zoom: per-tab scope = only this tab, never remembered for the site, reset on navigation.
async function setTabZoom(tabId, factor) {
  await chrome.tabs.setZoomSettings(tabId, { mode: 'automatic', scope: 'per-tab' });
  await chrome.tabs.setZoom(tabId, factor); // 0 = back to the default zoom
  return chrome.tabs.getZoom(tabId);
}

// Large text and media emulation, this tab only, via the DevTools protocol:
// - Page.setFontSizes = the tab's own default font size, same as Chrome's "Font size: Large", so em media queries move too
//   (chrome.fontSettings would change every tab in the browser);
// - Emulation.setEmulatedMedia = prefers-reduced-motion, prefers-color-scheme, forced-colors, print.
// One debugger session per tab while the overlay is open: emulation set by a session can't be cleared
// by a later one, so we don't detach between toggles — only when the overlay closes.
// Settings stay on through reloads and navigation in this tab; they're also kept in storage.session,
// because MV3 stops this worker when idle and the in-memory map is lost.
const dbg = new Map(); // tabId -> { font, media }
const send = (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params);
const attaching = new Map();
async function ensure(tabId) {
  if (!dbg.has(tabId)) {
    if (!attaching.has(tabId)) attaching.set(tabId, (async () => { // two messages at once share one attach and one state object
      try { await chrome.debugger.attach({ tabId }, '1.3'); } catch (e) { if (!/already attached/i.test(e.message)) throw e; } // worker restarted, session survived
      dbg.set(tabId, { font: false, media: false, uses: 0 });
    })().finally(() => attaching.delete(tabId)));
    await attaching.get(tabId);
  }
  return dbg.get(tabId);
}
async function release(tabId) {
  const st = dbg.get(tabId);
  if (st && !st.font && !st.media && !st.logging && !st.tabbing && !(st.uses > 0)) { dbg.delete(tabId); try { await chrome.debugger.detach({ tabId }); } catch (e) { /* already detached */ } }
}
const emuKey = tabId => 'emu:' + tabId;
function saveEmu(tabId) {
  const st = dbg.get(tabId);
  return st && (st.font || st.media) ? chrome.storage.session.set({ [emuKey(tabId)]: { font: !!st.font, req: st.media ? st.req : null } }) : chrome.storage.session.remove(emuKey(tabId));
}
async function restoreEmu(tabId) { // worker was stopped: re-apply what this tab had on
  const v = (await chrome.storage.session.get(emuKey(tabId)))[emuKey(tabId)];
  if (!v) return;
  if (v.font) await setTabFont(tabId, true);
  if (v.req) await setTabMedia(tabId, v.req.features, v.req.print);
}
async function setTabFont(tabId, on) {
  if (on) { const st = await ensure(tabId); await send(tabId, 'Page.setFontSizes', { fontSizes: { standard: 20, fixed: 16 } }); st.font = true; }
  else if (dbg.has(tabId)) { try { await send(tabId, 'Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } }); } catch (e) { /* tab gone */ } dbg.get(tabId).font = false; }
  await saveEmu(tabId);
}
// Every feature is sent every time, '' = not emulated: an empty list does NOT clear earlier values in CDP.
const MEDIA_FEATURES = ['prefers-reduced-motion', 'prefers-color-scheme', 'forced-colors'];
const mediaParams = (features, print) => ({ media: print ? 'print' : '', features: MEDIA_FEATURES.map(name => ({ name, value: (features.find(f => f.name === name) || {}).value || '' })) });
async function setTabMedia(tabId, features, print) {
  if (features.length || print) { const st = await ensure(tabId); await send(tabId, 'Emulation.setEmulatedMedia', mediaParams(features, print)); st.media = true; st.req = { features, print }; }
  else if (dbg.has(tabId)) { try { await send(tabId, 'Emulation.setEmulatedMedia', mediaParams([], false)); } catch (e) { /* tab gone */ } dbg.get(tabId).media = false; }
  await saveEmu(tabId);
}
chrome.debugger.onDetach.addListener(({ tabId }) => { dbg.delete(tabId); chrome.storage.session.remove(emuKey(tabId)); }); // e.g. "Cancel" on Chrome's debugging bar
// Console errors during "Reload & scan": recorded from the first byte until the overlay is injected again.
chrome.debugger.onEvent.addListener(({ tabId }, method, p) => {
  const st = dbg.get(tabId);
  if (st && st.onLoad && method === 'Page.loadEventFired') st.onLoad();
  if (st && st.consent && method === 'Network.requestWillBeSent' && st.consent.reqs.length < 2000) st.consent.reqs.push(p.request.url);
  if (st && st.sheets && method === 'CSS.styleSheetAdded') st.sheets.set(p.header.styleSheetId, { url: p.header.sourceURL, length: p.header.length, inline: p.header.isInline });
  if (!st || !st.logging || st.logs.length >= 60) return;
  const first = t => String(t || '').split('\n')[0];
  if (method === 'Runtime.exceptionThrown') { const d = p.exceptionDetails; st.logs.push({ type: 'js', text: first((d.exception && d.exception.description) || d.text), url: d.url || '' }); }
  else if (method === 'Runtime.consoleAPICalled' && p.type === 'error') st.logs.push({ type: 'console', text: first(p.args.map(a => a.value ?? a.description ?? '').join(' ')), url: '' });
  else if (method === 'Log.entryAdded' && p.entry.level === 'error') st.logs.push({ type: p.entry.source === 'network' ? 'net' : 'console', text: first(p.entry.text), url: p.entry.url || '' });
});
async function stopLogs(tabId) {
  const st = dbg.get(tabId);
  if (!st || !st.logging) return;
  const seen = new Set(), logs = st.logs.filter(l => !seen.has(l.text + l.url) && seen.add(l.text + l.url));
  const { url } = await chrome.tabs.get(tabId).catch(() => ({}));
  await chrome.storage.session.set({ ['logs:' + tabId]: { logs, url } });
  st.logging = false;
  await send(tabId, 'Runtime.disable').catch(() => {}); await send(tabId, 'Log.disable').catch(() => {});
  await release(tabId);
}
chrome.tabs.onRemoved.addListener(tabId => { dbg.delete(tabId); chrome.storage.session.remove(emuKey(tabId)); });

// Consent check: a background tab visits the page with this site's cookies and storage cleared, like a first-time visitor.
// The debugger needs no host access, so this works with activeTab only, and the user's tab is never reloaded.
function bannerShown(cmp) { // runs in the page; mirrors consentBanner() in overlay.js
  const ok = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
  return [...document.querySelectorAll(cmp)].some(ok) || [...document.querySelectorAll('div, section, aside, dialog')].some(e => /fixed|sticky/.test(getComputedStyle(e).position) && ok(e) && /cookie|consent|gdpr/i.test((e.innerText || '').slice(0, 600)) && !!e.querySelector('button, a, [role="button"]'));
}
// A background tab loads the page from scratch with the debugger attached before the first byte; the user's tab is never reloaded.
async function freshVisit(tab, setup, collect, cleanup) {
  const t = await chrome.tabs.create({ url: 'about:blank', active: false, index: tab.index + 1, openerTabId: tab.id });
  try {
    const st = await ensure(t.id);
    const loaded = new Promise(res => { st.onLoad = res; setTimeout(res, 20000); });
    await send(t.id, 'Page.enable'); await setup(t.id, st);
    await send(t.id, 'Page.navigate', { url: tab.url });
    await loaded; await new Promise(r => setTimeout(r, 4000)); // delayed tags (GTM triggers, timers) get time to run
    return await collect(t.id, st);
  } finally { if (cleanup) await cleanup(t.id, dbg.get(t.id) || {}).catch(() => {}); dbg.delete(t.id); chrome.tabs.remove(t.id).catch(() => {}); }
}
// Clearing storage is profile-wide, not per tab: the site's cookies are saved first and restored after the visit,
// so the user isn't logged out of the site they're testing (the page script does the same for localStorage).
const consentVisit = (tab, cmp) => freshVisit(tab, async (id, st) => {
  const origin = new URL(tab.url).origin;
  await send(id, 'Network.enable');
  const { cookies = [] } = await send(id, 'Network.getCookies', { urls: [origin + '/'] });
  st.saved = { origin, cookies };
  await send(id, 'Storage.clearDataForOrigin', { origin, storageTypes: 'cookies,local_storage' });
  st.consent = { reqs: [] };
}, async (id, st) => {
  const reqs = [...new Set(st.consent.reqs)], urls = [...new Set(reqs.map(u => { try { return new URL(u).origin + '/'; } catch (e) { return ''; } }).filter(u => u.startsWith('http')))].slice(0, 300);
  const { cookies = [] } = await send(id, 'Network.getCookies', { urls }).catch(() => ({}));
  const { result } = await send(id, 'Runtime.evaluate', { expression: `(${bannerShown})(${JSON.stringify(cmp)})`, returnByValue: true }).catch(() => ({}));
  return { reqs: reqs.slice(0, 1000), cookies: cookies.map(c => ({ name: c.name, domain: c.domain })), banner: !!(result && result.value) };
}, async (id, st) => restoreSite(id, st.saved));
async function restoreSite(id, sv) { // put the user's own cookies back
  if (!sv) return;
  const { cookies: now = [] } = await send(id, 'Network.getCookies', { urls: [sv.origin + '/'] }).catch(() => ({}));
  for (const c of now) await send(id, 'Network.deleteCookies', { name: c.name, domain: c.domain, path: c.path }).catch(() => {});
  if (sv.cookies.length) await send(id, 'Network.setCookies', { cookies: sv.cookies.map(({ name, value, domain, path, secure, httpOnly, sameSite, expires, session }) => ({ name, value, domain, path, secure, httpOnly, ...(sameSite ? { sameSite } : {}), ...(session || expires < 0 ? {} : { expires }) })) }).catch(() => {});
}
// Unused code, like DevTools → Coverage: JS block coverage and CSS rule usage over a fresh load.
function usedJs(functions) { // nested block ranges → bytes that ran (the innermost range decides), as Puppeteer does
  const pts = [];
  functions.forEach(f => f.ranges.forEach(r => { pts.push({ o: r.startOffset, end: 0, r }); pts.push({ o: r.endOffset, end: 1, r }); }));
  const len = r => r.endOffset - r.startOffset;
  pts.sort((a, b) => a.o - b.o || b.end - a.end || (a.end ? len(a.r) - len(b.r) : len(b.r) - len(a.r)));
  const stack = []; let last = 0, used = 0;
  for (const p of pts) { if (stack.length && last < p.o && stack[stack.length - 1] > 0) used += p.o - last; last = p.o; if (p.end) stack.pop(); else stack.push(p.r.count); }
  return used;
}
const coverageVisit = tab => freshVisit(tab, async (id, st) => {
  st.sheets = new Map();
  await send(id, 'Profiler.enable'); await send(id, 'Profiler.startPreciseCoverage', { callCount: false, detailed: true });
  await send(id, 'DOM.enable'); await send(id, 'CSS.enable'); await send(id, 'CSS.startRuleUsageTracking');
}, async (id, st) => {
  const { result } = await send(id, 'Profiler.takePreciseCoverage'), { ruleUsage } = await send(id, 'CSS.stopRuleUsageTracking');
  const js = new Map(), css = new Map(), addTo = (m, url, total, used) => { const e = m.get(url) || { url, total: 0, used: 0 }; e.total += total; e.used += used; m.set(url, e); };
  result.forEach(sc => { if (!/^https?:/.test(sc.url)) return; let total = 0; for (const f of sc.functions) for (const r of f.ranges) if (r.endOffset > total) total = r.endOffset; if (total) addTo(js, sc.url.split('#')[0], total, usedJs(sc.functions)); });
  const usedBy = new Map(); ruleUsage.forEach(r => { if (r.used) usedBy.set(r.styleSheetId, (usedBy.get(r.styleSheetId) || 0) + r.endOffset - r.startOffset); });
  st.sheets.forEach((h, sid) => { if (h.length) addTo(css, h.inline || !h.url ? 'inline' : h.url.split('#')[0], h.length, Math.min(h.length, usedBy.get(sid) || 0)); });
  return { page: tab.url.split('#')[0], js: [...js.values()], css: [...css.values()] };
});

// Screen reader view: Chrome's accessibility tree in reading order, each node's element tagged data-qa-ax="<index>"
// so the page script can point at it (the page script removes the tags right away).
async function axTree(tabId) {
  const st0 = await ensure(tabId); st0.uses++;
  try {
    await send(tabId, 'Accessibility.enable'); await send(tabId, 'DOM.getDocument', { depth: 0 });
    const { nodes } = await send(tabId, 'Accessibility.getFullAXTree');
    const by = new Map(nodes.map(n => [n.nodeId, n])), out = [], v = x => (x && x.value != null ? String(x.value) : '');
    const prop = (n, k) => { const p = (n.properties || []).find(q => q.name === k); return p ? p.value.value : undefined; };
    const LM = new Set(['banner', 'navigation', 'main', 'contentinfo', 'complementary', 'region', 'search', 'form']);
    const LEAF = new Set(['heading', 'link', 'button', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'listbox', 'image', 'img', 'menuitem', 'tab', 'menuitemcheckbox', 'menuitemradio', 'option']);
    const walk = id => {
      const n = by.get(id); if (!n || out.length >= 700) return;
      const role = v(n.role);
      if (!n.ignored) {
        if (LM.has(role)) out.push({ role, name: v(n.name), b: n.backendDOMNodeId, lm: 1 });
        else if (LEAF.has(role)) { out.push({ role: role === 'img' ? 'image' : role, name: v(n.name), b: n.backendDOMNodeId, level: prop(n, 'level'), checked: prop(n, 'checked') }); return; }
        else if (role === 'StaticText') { const t = v(n.name).trim(); if (t) out.push({ role: 'text', name: t, b: n.backendDOMNodeId }); return; }
      }
      (n.childIds || []).forEach(walk);
    };
    if (nodes.length) walk(nodes[0].nodeId);
    const tag = `function(i){const e=this.nodeType===1?this:this.parentElement;if(!e)return false;const r=e.getRootNode();if(r.host&&r.host.id==='__qa-overlay')return true;if(r===document)e.setAttribute('data-qa-ax',((e.getAttribute('data-qa-ax')||'')+' '+i).trim());return false}`;
    const mine = await Promise.all(out.map((it, i) => it.b && send(tabId, 'DOM.resolveNode', { backendNodeId: it.b, objectGroup: 'qa-ax' }).then(({ object }) => send(tabId, 'Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: tag, arguments: [{ value: i }], returnByValue: true })).then(r => r.result.value).catch(() => false)));
    await send(tabId, 'Runtime.releaseObjectGroup', { objectGroup: 'qa-ax' }).catch(() => {});
    await send(tabId, 'Accessibility.disable').catch(() => {});
    return out.filter((x, i) => mine[i] !== true).map(({ b, ...x }) => x);
  } finally { st0.uses--; await release(tabId); }
}
async function tabCookies(tabId, urls) { // every cookie the page and its requests carry, with flags (Launch readiness)
  const st0 = await ensure(tabId); st0.uses++;
  try { const { cookies = [] } = await send(tabId, 'Network.getCookies', { urls }); return cookies.map(c => ({ name: c.name, domain: c.domain, expires: c.expires, session: c.session, secure: c.secure, httpOnly: c.httpOnly, sameSite: c.sameSite || '' })); }
  finally { st0.uses--; await release(tabId); }
}

// "Reload & scan": reload the tab, then run the overlay again on the fresh page.
// activeTab may or may not survive a reload; if it doesn't, the icon asks for one click instead.
const inject = tabId => chrome.scripting.executeScript({ target: { tabId }, files: ['vendor/axe.min.js', 'overlay.js'] });
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete') return;
  const key = 'auto:' + tabId, flag = (await chrome.storage.session.get(key))[key];
  if (!flag) return;
  await chrome.storage.session.remove(key);
  setTimeout(async () => { await stopLogs(tabId).catch(() => {}); inject(tabId).then(() => chrome.action.setBadgeText({ tabId, text: '' })).catch(() => {
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#d7ff3d' });
    chrome.action.setBadgeText({ tabId, text: '↻' });
    chrome.action.setTitle({ tabId, title: 'Page reloaded — click to finish the scan' });
  }); }, 800); // let late scripts and fonts settle, like a person would
});

// ---------- Pro licence ----------
// LICENCE_API: the licence server (server/worker.js). Empty = no server yet: only the developer key works, and only
// in an unpacked build (Web Store builds have an update_url), so a store user can't unlock Pro with it.
const LICENCE_API = '';
const DEV_KEY = 'QAO-DEV-PRO';
async function checkLicence(key) {
  if (!/^QAO-[A-Z0-9-]{6,40}$/.test(key)) return { valid: false, error: 'Keys look like QAO-XXXX-XXXX-XXXX' };
  if (!LICENCE_API) {
    const unpacked = !chrome.runtime.getManifest().update_url;
    return unpacked && key === DEV_KEY ? { valid: true, plan: 'Pro (developer)', email: '' } : { valid: false, error: 'Licences open soon — this build has no licence server yet' };
  }
  const r = await fetch(LICENCE_API + '/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key }) });
  if (!r.ok) return { valid: false, error: 'Licence server answered ' + r.status };
  return r.json(); // { valid, plan, email, error? }
}
// re-check once a week; a cancelled subscription turns Pro off, a network error keeps it on
async function recheckLicence() {
  const { 'qa-licence': l } = await chrome.storage.local.get('qa-licence');
  if (!l || !l.on || Date.now() - (l.checked || 0) < 7 * 864e5) return;
  try { const r = await checkLicence(l.key); await chrome.storage.local.set({ 'qa-licence': r.valid ? { ...l, checked: Date.now() } : { on: false } }); } catch (e) { /* offline: try next time */ }
}
chrome.runtime.onStartup.addListener(() => { recheckLicence(); });

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tab = sender.tab;
  if (!tab) return;
  (async () => {
    if (msg.type === 'licence') { try { reply(await checkLicence(msg.key)); } catch (e) { reply({ valid: false, error: 'Can\'t reach the licence server: ' + e.message }); } }
    else if (msg.type === 'zoom') reply({ factor: await setTabZoom(tab.id, msg.on ? 4 : 0) });
    else if (msg.type === 'zoomTo') reply({ factor: await setTabZoom(tab.id, msg.factor) });
    else if (msg.type === 'font') { await setTabFont(tab.id, msg.on); reply({ ok: true }); }
    else if (msg.type === 'tab') { // one real Tab key press in this tab (keyboard test)
      (await ensure(tab.id)).tabbing = true;
      const k = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 };
      await send(tab.id, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
      await send(tab.id, 'Input.dispatchKeyEvent', { type: 'keyUp', ...k });
      reply({ ok: true });
    }
    else if (msg.type === 'tabDone') { const st = dbg.get(tab.id); if (st) st.tabbing = false; await release(tab.id); reply({ ok: true }); } // detaches unless Large text / user settings are on
    else if (msg.type === 'mediaState') { if (!dbg.has(tab.id)) await restoreEmu(tab.id); const st = dbg.get(tab.id); reply({ font: !!(st && st.font), req: st && st.media ? st.req : null }); }
    else if (msg.type === 'reloadScan') {
      await chrome.storage.session.set({ ['auto:' + tab.id]: true });
      try { const st = await ensure(tab.id); st.logging = true; st.logs = []; await send(tab.id, 'Runtime.enable'); await send(tab.id, 'Log.enable'); } catch (e) { /* DevTools open on this tab: scan without logs */ }
      await chrome.tabs.reload(tab.id, { bypassCache: !!msg.hard }); reply({ ok: true });
    }
    else if (msg.type === 'axTree') reply({ items: await axTree(tab.id) });
    else if (msg.type === 'cookies') reply({ cookies: await tabCookies(tab.id, msg.urls) });
    else if (msg.type === 'coverage') reply({ res: await coverageVisit(tab) });
    else if (msg.type === 'consentRun') reply({ res: await consentVisit(tab, msg.cmp) });
    else if (msg.type === 'logs') { const k = 'logs:' + tab.id, v = (await chrome.storage.session.get(k))[k]; await chrome.storage.session.remove(k); reply({ logs: v && v.url === tab.url ? v.logs : null }); } // another page since then: those logs aren't this page's
    else if (msg.type === 'detach') {
      if (dbg.has(tab.id)) { await setTabFont(tab.id, false); await setTabMedia(tab.id, [], false); await release(tab.id); }
      else { await chrome.debugger.detach({ tabId: tab.id }).catch(() => {}); await chrome.storage.session.remove(emuKey(tab.id)); } // worker restarted: the map is empty, emulation dies with the session
      reply({ ok: true });
    }
    else if (msg.type === 'media') { await setTabMedia(tab.id, msg.features || [], !!msg.print); reply({ ok: true }); }
    else if (msg.type === 'ping') { // external link: does the domain answer at all? (no host access needed with no-cors)
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      try { await fetch(msg.url, { method: 'HEAD', mode: 'no-cors', signal: ctl.signal, credentials: 'omit' }); reply({ ok: true }); } catch (e) { reply({ ok: false }); } finally { clearTimeout(timer); }
    }
    else if (msg.type === 'capture') reply({ dataUrl: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 72 }) });
    else if (msg.type === 'siteAudit') {
      await chrome.storage.session.set({ site: { origin: msg.origin, urls: msg.urls, from: msg.from, total: msg.total || msg.urls.length, startedAt: Date.now() } });
      await chrome.tabs.create({ url: chrome.runtime.getURL('report.html'), index: tab.index + 1 });
      reply({ ok: true });
    } else reply({ error: 'unknown message' });
  })().catch(e => reply({ error: e.message }));
  return true; // async reply
});
