  // ---------- breakpoint sweep (extension: this tab's zoom makes the CSS viewport exactly N px wide) ----------
  const BPS = [[1440, 'Desktop'], [991, 'Tablet'], [767, 'Mobile landscape'], [479, 'Mobile portrait']];
  let bp = { results: [], active: 0, busy: false, issues: [] };
  // content (not navigation, menus or sliders — those swap per width on purpose) visible at this width
  const BP_CONTENT = 'h1, h2, h3, h4, h5, h6, p, li, img, video, button, a.w-button';
  const BP_SKIP = 'nav, header, footer, .w-nav, [role="navigation"], [role="dialog"], .w-slider, .w-tab-pane, .w-dropdown-list, .w-condition-invisible';
  const contentNow = () => new Set([...document.querySelectorAll(BP_CONTENT)].filter(el => !mine(el) && !ariaHidden(el) && !el.closest(BP_SKIP) && (/^(IMG|VIDEO)$/.test(el.tagName) || text(el)) && vis(el)));
  function bpHidden(seen) { // seen: [[width, Set]]
    const every = new Set(seen.flatMap(([, s]) => [...s])), flagged = [];
    every.forEach(el => { const off = seen.filter(([, s]) => !s.has(el)).map(([w]) => w); if (off.length && el.isConnected) flagged.push({ el, off }); });
    return flagged.filter(f => !flagged.some(o => o !== f && o.el.contains(f.el))).slice(0, 40).map(({ el, off }) => ({ cat: 'layout', sev: 'warn', el,
      msg: `Hidden at ${off.join(', ')} px · ${/^H\d$/.test(el.tagName) ? el.tagName : el.tagName.toLowerCase()} "${short(text(el) || el.getAttribute('alt') || (el.currentSrc || '').split('/').pop() || '', 34)}"`, tag: 'hidden @' + off[off.length - 1], kind: 'bp-hidden' }));
  }
  async function zoomTo(factor) { const r = await ask({ type: 'zoomTo', factor }); host.style.setProperty('--z', String(1 / (r.factor || 1))); return r.factor || 1; }
  const topKinds = list => { const m = {}; list.forEach(i => { const t = (guideFor(i.kind) || {}).t || i.kind; m[t] = (m[t] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t, n]) => `${t} ×${n}`).join(' · '); };
  async function widthFactor(w) { const d = await zoomTo(0); await wait(250); return Math.min(5, Math.max(0.25, (innerWidth * d) / w)); }
  async function sweep() {
    if (bp.busy) return;
    bp.busy = true; $('bprun').disabled = true;
    if (tools.zoom) press('zoom', false);
    const results = [], seen = [], zoomed = [];
    try {
      for (const [w, label] of BPS) {
        if (!host.isConnected) return; // overlay closed mid-sweep
        $('bpres').innerHTML = `<p class="res">Scanning ${w}px…</p>`;
        await zoomTo(await widthFactor(w)); await wait(900);
        seen.push([w, contentNow()]);
        const all = unignored(scan()), real = all.filter(i => i.sev !== 'info');
        all.forEach(i => { if (i.kind === 'input-zoom' && !zoomed.some(z => z.el === i.el)) zoomed.push(i); });
        results.push({ w, label, actual: innerWidth, errors: real.filter(i => i.sev === 'error').length, warns: real.filter(i => i.sev === 'warn').length, top: topKinds(real) });
      }
    } finally { await zoomTo(0).catch(() => {}); bp.busy = false; $('bprun').disabled = false; }
    bp = { results, active: 0, busy: false, issues: bpHidden(seen).concat(zoomed) };
    renderBp(); renderHeader(); later();
    toast(bp.issues.length ? `Sweep done — ${bp.issues.length} blocks hidden at some widths, see Issues → Layout` : 'Sweep done — click a width to open its issues');
  }
  function renderBp() {
    const box = $('bpres');
    if (!bp.results.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="bp"></div><p class="res" style="color:#9b9ba5;margin-top:6px">Quick checks per width. Click one to open it with the full scan; click it again to go back.</p>';
    bp.results.forEach(r => {
      const b = document.createElement('button'); b.setAttribute('aria-pressed', String(bp.active === r.w));
      b.innerHTML = `<b>${r.w}</b><small></small><em><span class="e">${r.errors}</span> / <span class="w">${r.warns}</span></em>`;
      b.querySelector('small').textContent = r.label + (Math.abs(r.actual - r.w) > 2 ? ` (got ${r.actual}px)` : '') + (r.top ? ' · ' + r.top : ' · clean');
      b.onclick = () => blocked() || openWidth(r.w);
      box.firstChild.append(b);
    });
  }
  async function openWidth(w) {
    if (bp.active === w) { await zoomTo(0); bp.active = 0; renderBp(); renderHeader(); later(); toast('Back to your normal width'); return; }
    if (tools.zoom) press('zoom', false);
    await zoomTo(await widthFactor(w)); bp.active = w; renderBp(); renderHeader(); setTab('issues'); later();
    toast(`Showing ${w}px — issues rescanned at this width`);
  }

