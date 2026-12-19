  // ---------- launch readiness: security headers, cookies, third parties (what enterprise security and legal ask for) ----------
  const CONSENT_COOKIE = /^(CookieConsent|OptanonConsent|OptanonAlertBoxClosed|fs-cc|cookieyes-consent|cmplz_|CookieScriptConsent|didomi_token|euconsent|axeptio|usercentrics|uc_|osano|termly|cookie_?consent)/i;
  const VENDORS = [[/google|gstatic|doubleclick|googleapis|youtube|ytimg/, 'Google'], [/facebook|fbcdn|instagram/, 'Meta'], [/webflow|website-files|wdfl\.co/, 'Webflow'], [/jsdelivr|unpkg|cdnjs|jquery\.com|skypack|esm\.sh/, 'Public CDN'],
    [/hotjar/, 'Hotjar'], [/clarity\.ms|bing\.com|microsoft/, 'Microsoft'], [/linkedin|licdn/, 'LinkedIn'], [/hubspot|hs-scripts|hs-analytics|hsforms/, 'HubSpot'], [/intercom/, 'Intercom'], [/vimeo/, 'Vimeo'], [/typekit|adobe/, 'Adobe'], [/cloudflare/, 'Cloudflare'],
    [/tiktok/, 'TikTok'], [/twitter|twimg|x\.com/, 'X'], [/stripe/, 'Stripe'], [/segment/, 'Segment'], [/cookiebot|onetrust|cookielaw|cookieyes|usercentrics|osano|termly|iubenda/, 'Consent tool'], [/finsweet/, 'Finsweet'], [/fonts\.|typography|fontawesome/, 'Fonts']];
  const vendorOf = h => (VENDORS.find(([rx]) => rx.test(h)) || [0, ''])[1];
  function thirdParties() {
    const base = location.hostname.replace(/^www\./, ''), m = new Map();
    performance.getEntriesByType('resource').forEach(r => {
      let u; try { u = new URL(r.name); } catch (e) { return; }
      if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname || u.hostname === base || u.hostname.endsWith('.' + base)) return;
      const e = m.get(u.hostname) || { host: u.hostname, vendor: vendorOf(u.hostname), n: 0, bytes: 0, types: new Set() };
      e.n++; e.bytes += r.transferSize || r.encodedBodySize || 0; e.types.add(r.initiatorType === 'xmlhttprequest' || r.initiatorType === 'fetch' || r.initiatorType === 'beacon' ? 'data' : r.initiatorType === 'link' ? 'css' : r.initiatorType); m.set(u.hostname, e);
    });
    return [...m.values()].sort((a, b) => b.n - a.n);
  }
  let ent = { issues: [], ran: false, headers: null, cookies: null };
  async function entTest() {
    const out = [], rows = [];
    let h = null;
    try { h = (await fetch(location.href, { cache: 'no-store', credentials: 'same-origin' })).headers; } catch (e) { /* blocked: headers stay unknown */ }
    if (h && LOCAL) rows.push({ k: 'Headers', v: 'not checked on a local dev server — run on the live domain', st: 'ok' });
    else if (h) {
      const hv = n => h.get(n) || '', check = (k, ok, good, bad, sev = 'warn') => { rows.push({ k, v: ok ? good : bad, st: ok ? 'ok' : 'warn' }); if (!ok) out.push({ cat: 'security', sev, el: null, msg: `${k}: ${bad}`, kind: 'sec-header' }); };
      const hsts = hv('strict-transport-security'), age = +((/max-age=(\d+)/i.exec(hsts) || [])[1] || 0), csp = hv('content-security-policy');
      check('HSTS', location.protocol === 'https:' && age >= 15552000, `max-age ${Math.round(age / 86400)} days`, location.protocol !== 'https:' ? 'the page is on http' : hsts ? `max-age only ${Math.round(age / 86400)} days (6 months or more expected)` : 'missing — the first visit can be downgraded to http');
      check('Content-Security-Policy', !!csp, short(csp, 60), hv('content-security-policy-report-only') ? 'report-only — nothing is blocked yet' : 'missing — injected scripts would run freely');
      check('Clickjacking', /frame-ancestors/i.test(csp) || /deny|sameorigin/i.test(hv('x-frame-options')), /frame-ancestors/i.test(csp) ? 'CSP frame-ancestors' : 'X-Frame-Options ' + hv('x-frame-options'), 'no X-Frame-Options or frame-ancestors — any site can frame this one');
      check('X-Content-Type-Options', /nosniff/i.test(hv('x-content-type-options')), 'nosniff', 'missing nosniff');
      check('Referrer-Policy', !!hv('referrer-policy'), hv('referrer-policy'), 'not set — full URLs can leak to other sites');
      check('Permissions-Policy', !!hv('permissions-policy'), short(hv('permissions-policy'), 50), 'not set — camera, microphone and location aren\'t locked down');
      const pw = hv('x-powered-by'), srv = /\d/.test(hv('server')) ? hv('server') : '';
      if (pw || srv) { const v = [pw && 'X-Powered-By: ' + pw, srv && 'Server: ' + srv].filter(Boolean).join(' · '); rows.push({ k: 'Server details', v, st: 'warn' }); out.push({ cat: 'security', sev: 'warn', el: null, msg: v, kind: 'sec-exposed' }); }
    }
    let cookies = [];
    if (EXT) {
      const urls = [...new Set(performance.getEntriesByType('resource').map(r => { try { return new URL(r.name).origin + '/'; } catch (e) { return ''; } }).concat(location.origin + '/').filter(u => u.startsWith('http')))].slice(0, 300);
      try { cookies = (await ask({ type: 'cookies', urls })).cookies || []; } catch (e) { /* no debugger: cookies unknown */ }
      cookies.forEach(c => { c.cat = TRACK_COOKIE.test(c.name) ? 'Analytics / ads' : CONSENT_COOKIE.test(c.name) ? 'Consent' : ''; c.first = ('.' + location.hostname).endsWith('.' + c.domain.replace(/^\./, '')); });
      const bad = cookies.filter(c => c.first && location.protocol === 'https:' && !c.secure);
      if (bad.length) out.push({ cat: 'privacy', sev: 'warn', el: null, msg: `${bad.length} cookie${bad.length > 1 ? 's' : ''} without Secure: ${bad.slice(0, 8).map(c => c.name).join(', ')}`, kind: 'cookie-insecure' });
    }
    return { issues: out, ran: true, headers: h ? rows : null, cookies: EXT ? cookies : null };
  }
  async function runEnt() {
    $('entres').textContent = 'Reading headers and cookies…';
    ent = await entTest();
    issues = issues.filter(i => !/^(sec-header|sec-exposed|cookie-insecure)$/.test(i.kind)).concat(unignored(ent.issues));
    $('entres').textContent = `${ent.headers ? `${ent.headers.filter(r => r.st === 'ok').length} of ${ent.headers.length} security headers` : 'headers not readable'} · ${ent.cookies ? ent.cookies.length + ' cookies' : 'cookies need the extension'} · ${thirdParties().length} third-party domains — details in the Page tab`;
    renderMarkers(); renderPanel();
    toast(ent.issues.length ? 'Launch problems added under Security and Tracking & cookies' : 'Headers and cookies look right');
  }
  const csv = rows => rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const cookieExp = c => (c.session || c.expires < 0 ? 'session' : Math.max(0, Math.round((c.expires * 1000 - Date.now()) / 86400000)) + ' days');
  function renderEnt(pane) { // Page tab: security headers, third parties, cookies
    const sec = (title, n, btn, body) => { const d = document.createElement('div'); d.className = 'grp'; d.innerHTML = `<div class="gh"><span>${title}</span><span class="n">${n}</span>${btn ? `<button class="ref link">${btn}</button>` : ''}</div><div class="gl">${body}</div>`; pane.append(d); return d; };
    const row = (k, v, st, hint) => `<div class="row"><span class="k2">${esc(k)}</span><span class="v"><span class="st ${st}"></span>${esc(v)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></div>`;
    const tp = thirdParties();
    const t = sec('Third parties', tp.length + ' domains', tp.length ? 'Copy CSV' : '', tp.length ? tp.slice(0, 40).map(e => row(e.vendor || e.host, `${e.n} request${e.n > 1 ? 's' : ''} · ${[...e.types].join(', ')}${e.bytes ? ' · ' + kb(e.bytes) : ''}`, 'info', e.vendor ? e.host : '')).join('') : '<p class="empty">Nothing loads from other domains.</p>');
    if (tp.length) t.querySelector('button').onclick = () => clip(csv([['Domain', 'Vendor', 'Requests', 'Types', 'Bytes']].concat(tp.map(e => [e.host, e.vendor, e.n, [...e.types].join(' '), e.bytes]))), 'Third parties copied as CSV — paste into a sheet');
    if (!ent.ran) { sec('Security & cookies', '', '', '<p class="empty">Run Checks → Launch readiness to read the security headers and list the cookies.</p>'); return; }
    if (ent.headers) sec('Security headers', `${ent.headers.filter(r => r.st === 'ok').length} / ${ent.headers.length}`, '', ent.headers.map(r => row(r.k, r.v, r.st)).join(''));
    if (ent.cookies) {
      const c = sec('Cookies', ent.cookies.length, ent.cookies.length ? 'Copy CSV' : '', ent.cookies.length ? ent.cookies.slice(0, 80).map(k => row(k.name, `${k.domain} · ${cookieExp(k)}`, k.cat === 'Analytics / ads' ? 'warn' : 'info', [k.cat, k.secure ? 'Secure' : 'not Secure', k.httpOnly ? 'HttpOnly' : '', k.sameSite ? 'SameSite=' + k.sameSite : ''].filter(Boolean).join(' · '))).join('') : '<p class="empty">No cookies for this page and its requests.</p>');
      if (ent.cookies.length) c.querySelector('button').onclick = () => clip(csv([['Name', 'Domain', 'Category', 'Expires', 'Secure', 'HttpOnly', 'SameSite', 'First party']].concat(ent.cookies.map(k => [k.name, k.domain, k.cat || 'Unknown', cookieExp(k), k.secure, k.httpOnly, k.sameSite || '', k.first]))), 'Cookies copied as CSV — a start for the cookie policy');
    }
  }

