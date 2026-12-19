  // ---------- unused code (DevTools Coverage over a fresh load in a background tab) ----------
  let cov = { issues: [], ran: false, js: [], css: [] };
  const pctUnused = f => (f.total ? Math.round((1 - f.used / f.total) * 100) : 0);
  async function runCov() {
    $('covres').textContent = 'Loading the page in a background tab with coverage on…';
    const r = (await ask({ type: 'coverage' })).res, byWaste = (a, b) => (b.total - b.used) - (a.total - a.used);
    const name = u => (u === 'inline' ? 'Inline styles' : u === r.page ? 'Inline scripts on this page' : fileName(u));
    const sum = list => list.reduce((a, f) => ({ total: a.total + f.total, used: a.used + f.used }), { total: 0, used: 0 });
    cov = { ran: true, js: r.js.sort(byWaste).map(f => ({ ...f, name: name(f.url) })), css: r.css.sort(byWaste).map(f => ({ ...f, name: name(f.url) })), issues: [] };
    cov.issues = cov.js.filter(f => f.total > 51200 && pctUnused(f) >= 60).slice(0, 5).map(f => ({ cat: 'performance', sev: 'warn', el: null, msg: `${f.name}: ${kb(f.total)}, ${pctUnused(f)}% never runs on this page`, kind: 'unused-code' }));
    issues = issues.filter(i => i.kind !== 'unused-code').concat(unignored(cov.issues));
    const j = sum(cov.js), c = sum(cov.css);
    $('covres').textContent = `JS ${kb(j.total)} · ${pctUnused(j)}% unused · CSS ${kb(c.total)} · ${pctUnused(c)}% unused — files in the Page tab`;
    renderMarkers(); renderPanel();
    toast(cov.issues.length ? 'Big unused scripts added under Issues → Performance' : 'Coverage done — see the Page tab');
  }
  function codeList() { // every script on the page: where it comes from, size, how it loads
    const res = new Map(performance.getEntriesByType('resource').map(r => [r.name, r]));
    return [...document.scripts].filter(x => !mine(x) && !/json|template|html/i.test(x.type)).map(x => {
      const r = x.src && res.get(x.src);
      return { name: x.src ? fileName(x.src) : 'inline · ' + short(x.text.trim().replace(/\s+/g, ' '), 40), src: x.src, size: x.src ? (r ? r.decodedBodySize || r.encodedBodySize || 0 : 0) : x.text.length,
        where: x.closest('.w-embed') ? 'Embed' : x.closest('head') ? 'head' : 'body', mode: x.type === 'module' ? 'module' : x.async ? 'async' : x.defer ? 'defer' : x.src && x.closest('head') ? 'blocking' : '',
        webflow: /webflow|website-files|d3e54v103j8qbb\.cloudfront\.net/.test(x.src) };
    });
  }
  function renderDev(pane) { // Page tab: main thread at load, custom code, unused code
    const sec = (title, n, btn, body) => { const d = document.createElement('div'); d.className = 'grp'; d.innerHTML = `<div class="gh"><span>${title}</span><span class="n">${n}</span>${btn ? `<button class="ref link">${btn}</button>` : ''}</div><div class="gl">${body}</div>`; pane.append(d); return d; };
    const row = (k, v, st, hint) => `<div class="row"><span class="k2">${esc(k)}</span><span class="v"><span class="st ${st}"></span>${esc(v)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></div>`;
    const mt = mainThread();
    sec('Main thread at load', PerformanceObserver.supportedEntryTypes.includes('long-animation-frame') ? `${Math.round(mt.blocking)} ms blocking` : 'needs Chrome 123+', '',
      mt.scripts.length ? mt.scripts.map(x => row(fileName(x.src), Math.round(x.ms) + ' ms', x.ms >= 500 ? 'bad' : x.ms >= 150 ? 'warn' : 'ok', '')).join('') + `<p class="res" style="padding:6px 8px">Time each script ran inside long frames while the page loaded. Reload & scan for a clean measurement.</p>` : '<p class="empty">No long frames while loading — or the page loaded before the overlay could see them.</p>');
    const code = codeList(), embeds = [...document.querySelectorAll('.w-embed')].filter(e => !mine(e));
    const cs = sec('Custom code', `${code.length} scripts · ${embeds.length} embeds`, code.length ? 'Copy CSV' : '', code.length ? code.slice(0, 40).map(x => row(x.name, `${x.size ? kb(x.size) : 'size unknown'} · ${x.where}${x.mode ? ' · ' + x.mode : ''}${x.webflow ? ' · Webflow' : ''}`, x.mode === 'blocking' ? 'warn' : 'info', '')).join('') : '<p class="empty">No scripts.</p>');
    if (code.length) cs.querySelector('button').onclick = () => clip(csv([['Script', 'URL', 'Bytes', 'Where', 'Loading']].concat(code.map(x => [x.name, x.src || 'inline', x.size, x.where, x.mode || 'normal']))), 'Scripts copied as CSV');
    if (!cov.ran) { sec('Unused code', '', '', '<p class="empty">Run Checks → Unused code to see how much JS and CSS never runs.</p>'); return; }
    const files = cov.js.map(f => ['JS', f]).concat(cov.css.map(f => ['CSS', f])).sort((a, b) => (b[1].total - b[1].used) - (a[1].total - a[1].used)).slice(0, 30);
    sec('Unused code', 'fresh load', '', files.map(([t, f]) => row(f.name, `${t} · ${kb(f.total)} · ${pctUnused(f)}% unused`, t === 'JS' && f.total > 51200 && pctUnused(f) >= 60 ? 'warn' : 'info', '')).join('') + '<p class="res" style="padding:6px 8px">Code can run later — on scroll, click or another page. Treat it as a hint, not a delete list.</p>');
  }

