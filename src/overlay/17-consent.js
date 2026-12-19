  // ---------- consent: a first visit with no cookies, every request and cookie recorded before any click ----------
  const TRACK_COOKIE = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_hj|_clck|_clsk|_uet|_ttp|_tt_|_pin_|_scid|li_|lidc$|bcookie$|bscookie$|AnalyticsSyncHistory$|IDE$|test_cookie$|MUID$|NID$|hubspotutk$|__hs|ajs_)/;
  let consent = { issues: [], ran: false };
  function consentResult(r) {
    const out = [], banner = r.banner ? consentBanner() || null : null; // r.banner: seen on the fresh visit; outline it here if it's showing
    const fired = TRACKERS.filter(([, rx]) => r.reqs.some(u => rx.test(u) && !/[?&]gcs=G100/.test(u))).map(([n]) => n);
    const cookies = [...new Set(r.cookies.filter(c => TRACK_COOKIE.test(c.name)).map(c => c.name))];
    if (fired.length) out.push({ cat: 'privacy', sev: r.banner ? 'error' : 'warn', el: banner, msg: `First visit, before any click: ${fired.join(', ')} ${r.banner ? 'fired while the banner waits' : 'fired, no cookie banner found'}`, tag: 'consent', kind: r.banner ? 'tracker-before-consent' : 'no-consent' });
    if (cookies.length) out.push({ cat: 'privacy', sev: r.banner ? 'error' : 'warn', el: banner, msg: `First visit, before any click: ${cookies.slice(0, 12).join(', ')}${cookies.length > 12 ? '…' : ''}`, tag: 'cookies', kind: 'cookie-before-consent' });
    consent = { issues: out, ran: true };
    $('cnres').textContent = `${r.reqs.length} requests · ${r.cookies.length} cookies · ${r.banner ? 'banner found' : 'no banner found'} · trackers before consent: ${fired.join(', ') || 'none'} · tracking cookies: ${cookies.join(', ') || 'none'}`;
    issues = issues.filter(i => !/^(tracker-before-consent|no-consent|cookie-before-consent)$/.test(i.kind)).concat(unignored(out));
    renderMarkers(); renderPanel();
    toast(out.length ? 'Tracking before consent — see Issues → Tracking & cookies' : 'Nothing tracks before consent on a first visit');
  }
  async function runConsent() { // a background tab visits the page with this site's cookies cleared; this tab isn't reloaded
    $('cnres').textContent = 'Visiting as a first-time visitor in a background tab…';
    let saved = []; try { saved = Object.entries(localStorage); } catch (e) { /* storage blocked */ }
    try { consentResult((await ask({ type: 'consentRun', cmp: CMP })).res); }
    finally { try { localStorage.clear(); saved.forEach(([k, v]) => localStorage.setItem(k, v)); } catch (e) { /* storage blocked */ } } // the visit cleared it profile-wide: put the user's back
  }

