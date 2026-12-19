  // ---------- broken links ----------
  // same-origin URL → { status } or { redirect: true, status of the final page, to }
  async function headStatus(u) {
    let r = await fetch(u, { method: 'HEAD', redirect: 'manual', credentials: 'same-origin' });
    if (r.status === 405 || r.status === 501) r = await fetch(u, { redirect: 'manual', credentials: 'same-origin' }); // server refuses HEAD
    if (r.type !== 'opaqueredirect') return { status: r.status };
    const f = await fetch(u, { method: 'HEAD', credentials: 'same-origin' }).catch(() => null);
    return { redirect: true, status: f ? f.status : 0, to: f ? f.url : '' };
  }
  const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); })); };
  let links = { issues: [], ran: false };
  async function linkCheck() {
    const first = new Map();
    const RISKY = /log-?out|sign-?out|log-?off|unsubscribe|delete|remove|destroy|cancel|cart\/clear|[?&](action|do)=/i; // a GET with cookies could act on these
    document.querySelectorAll('a[href]').forEach(a => { if (mine(a)) return; const h = a.href.split('#')[0]; if (/^https?:/.test(h) && !RISKY.test(h) && !first.has(h)) first.set(h, a); });
    const hrefs = [...first.keys()].slice(0, 300), out = [];
    let done = 0;
    const rel = h => short(h.replace(location.origin, '') || '/', 48);
    const one = async h => {
      const el = first.get(h), same = new URL(h).origin === location.origin;
      try {
        if (same) {
          const r = await headStatus(h);
          if (r.redirect) {
            if (r.status >= 400) out.push({ cat: 'links', sev: 'error', el, msg: `${rel(h)} redirects to a ${r.status}`, tag: String(r.status), kind: 'link-broken' });
            else out.push({ cat: 'links', sev: 'warn', el, msg: `${rel(h)} → ${r.to ? rel(r.to) : 'another URL'}`, tag: 'redirect', kind: 'link-redirect' });
          } else if (r.status >= 400) out.push({ cat: 'links', sev: 'error', el, msg: `${r.status} · ${rel(h)}`, tag: String(r.status), kind: 'link-broken' });
        } else if (EXT) {
          const r = await ask({ type: 'ping', url: h });
          if (!r.ok) out.push({ cat: 'links', sev: 'warn', el, msg: `Can't reach ${short(h.replace(/^https?:\/\//, ''), 48)}`, tag: 'dead?', kind: 'link-unreachable' });
        }
      } catch (e) { if (same) out.push({ cat: 'links', sev: 'error', el, msg: `Doesn't load · ${rel(h)}`, tag: '×', kind: 'link-broken' }); }
      $('lkres').textContent = `Checked ${++done} of ${hrefs.length}…`;
    };
    await pool(hrefs, 6, one);
    const ext = hrefs.filter(h => new URL(h).origin !== location.origin).length;
    return { issues: out, ran: true, checked: hrefs.length, ext };
  }
  async function runLinks() {
    $('lkrun').disabled = true;
    links = await linkCheck();
    issues = issues.filter(i => !/^link-(broken|redirect|unreachable)$/.test(i.kind)).concat(unignored(links.issues));
    const b = links.issues.filter(i => i.kind === 'link-broken').length, r = links.issues.filter(i => i.kind === 'link-redirect').length, u = links.issues.filter(i => i.kind === 'link-unreachable').length;
    $('lkres').textContent = `${links.checked} links · ${b} broken · ${r} redirects${EXT ? ` · ${u} unreachable` : links.ext ? ` · ${links.ext} external not checked (needs the extension)` : ''}`;
    $('lkrun').disabled = false; renderMarkers(); renderPanel();
    toast(links.issues.length ? 'Link problems added under Issues → Links & buttons' : 'All links answer fine');
  }

