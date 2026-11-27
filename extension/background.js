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
async function ensure(tabId) {
  if (!dbg.has(tabId)) {
    try { await chrome.debugger.attach({ tabId }, '1.3'); } catch (e) { if (!/already attached/i.test(e.message)) throw e; } // worker restarted, session survived
    dbg.set(tabId, { font: false, media: false });
  }
  return dbg.get(tabId);
}
async function release(tabId) {
  const st = dbg.get(tabId);
  if (st && !st.font && !st.media && !st.logging && !st.consent) { dbg.delete(tabId); try { await chrome.debugger.detach({ tabId }); } catch (e) { /* already detached */ } }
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
  if (st && st.consent) { if (method === 'Network.requestWillBeSent' && st.consent.reqs.length < 2000) st.consent.reqs.push(p.request.url); if (method === 'Page.loadEventFired') st.consent.loaded(); }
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
async function consentVisit(tab, cmp) {
  const t = await chrome.tabs.create({ url: 'about:blank', active: false, index: tab.index + 1, openerTabId: tab.id });
  try {
    const st = await ensure(t.id);
    await send(t.id, 'Storage.clearDataForOrigin', { origin: new URL(tab.url).origin, storageTypes: 'cookies,local_storage,indexeddb,service_workers,cache_storage' });
    const loaded = new Promise(res => { st.consent = { reqs: [], loaded: res }; setTimeout(res, 20000); });
    await send(t.id, 'Network.enable'); await send(t.id, 'Page.enable');
    await send(t.id, 'Page.navigate', { url: tab.url });
    await loaded; await new Promise(r => setTimeout(r, 4000)); // delayed tags (GTM triggers, timers) get time to fire
    const reqs = [...new Set(st.consent.reqs)], urls = [...new Set(reqs.map(u => { try { return new URL(u).origin + '/'; } catch (e) { return ''; } }).filter(u => u.startsWith('http')))].slice(0, 300);
    const { cookies = [] } = await send(t.id, 'Network.getCookies', { urls }).catch(() => ({}));
    const { result } = await send(t.id, 'Runtime.evaluate', { expression: `(${bannerShown})(${JSON.stringify(cmp)})`, returnByValue: true }).catch(() => ({}));
    return { reqs: reqs.slice(0, 1000), cookies: cookies.map(c => ({ name: c.name, domain: c.domain })), banner: !!(result && result.value) };
  } finally { dbg.delete(t.id); chrome.tabs.remove(t.id).catch(() => {}); }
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

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tab = sender.tab;
  if (!tab) return;
  (async () => {
    if (msg.type === 'zoom') reply({ factor: await setTabZoom(tab.id, msg.on ? 4 : 0) });
    else if (msg.type === 'zoomTo') reply({ factor: await setTabZoom(tab.id, msg.factor) });
    else if (msg.type === 'font') { await setTabFont(tab.id, msg.on); reply({ ok: true }); }
    else if (msg.type === 'tab') { // one real Tab key press in this tab (keyboard test)
      await ensure(tab.id);
      const k = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 };
      await send(tab.id, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
      await send(tab.id, 'Input.dispatchKeyEvent', { type: 'keyUp', ...k });
      reply({ ok: true });
    }
    else if (msg.type === 'tabDone') { await release(tab.id); reply({ ok: true }); } // detaches unless Large text / user settings are on
    else if (msg.type === 'mediaState') { if (!dbg.has(tab.id)) await restoreEmu(tab.id); const st = dbg.get(tab.id); reply({ font: !!(st && st.font), req: st && st.media ? st.req : null }); }
    else if (msg.type === 'reloadScan') {
      await chrome.storage.session.set({ ['auto:' + tab.id]: true });
      try { const st = await ensure(tab.id); st.logging = true; st.logs = []; await send(tab.id, 'Runtime.enable'); await send(tab.id, 'Log.enable'); } catch (e) { /* DevTools open on this tab: scan without logs */ }
      await chrome.tabs.reload(tab.id, { bypassCache: !!msg.hard }); reply({ ok: true });
    }
    else if (msg.type === 'consentRun') reply({ res: await consentVisit(tab, msg.cmp) });
    else if (msg.type === 'logs') { const k = 'logs:' + tab.id, v = (await chrome.storage.session.get(k))[k]; await chrome.storage.session.remove(k); reply({ logs: v && v.url === tab.url ? v.logs : null }); } // another page since then: those logs aren't this page's
    else if (msg.type === 'detach') { await setTabFont(tab.id, false); await setTabMedia(tab.id, [], false); await release(tab.id); reply({ ok: true }); }
    else if (msg.type === 'media') { await setTabMedia(tab.id, msg.features || [], !!msg.print); reply({ ok: true }); }
    else if (msg.type === 'ping') { // external link: does the domain answer at all? (no host access needed with no-cors)
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      try { await fetch(msg.url, { method: 'HEAD', mode: 'no-cors', signal: ctl.signal, credentials: 'omit' }); reply({ ok: true }); } catch (e) { reply({ ok: false }); } finally { clearTimeout(timer); }
    }
    else if (msg.type === 'capture') reply({ dataUrl: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 72 }) });
    else if (msg.type === 'siteAudit') {
      await chrome.storage.session.set({ site: { origin: msg.origin, urls: msg.urls, from: msg.from, startedAt: Date.now() } });
      await chrome.tabs.create({ url: chrome.runtime.getURL('report.html'), index: tab.index + 1 });
      reply({ ok: true });
    } else reply({ error: 'unknown message' });
  })().catch(e => reply({ error: e.message }));
  return true; // async reply
});
