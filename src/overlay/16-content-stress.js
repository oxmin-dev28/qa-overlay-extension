  // ---------- content stress: real-world content at every breakpoint, nothing saved, the CMS untouched ----------
  // ponytail: text nodes are edited in place and restored; empty CMS lists aren't simulated (the empty-list check covers live ones)
  const LONG_HEAD = 'Everything your team needs to plan, write, review and publish content across every channel, region and language, without spreadsheets, endless threads or last-minute surprises';
  const LONG_WORD = 'Rechtsschutzversicherungsgesellschaften';
  const DE = 'Unsere Lösung unterstützt Unternehmen jeder Größe dabei, Arbeitsabläufe zuverlässig zu automatisieren und Entscheidungen nachvollziehbar zu dokumentieren. ';
  let stress = { issues: [], ran: false, results: [], active: 0, undo: null };
  function stressApply() {
    if (stress.undo) return;
    const undo = [], pick = q => [...document.body.querySelectorAll(q)].filter(el => !mine(el) && !el.closest(BP_SKIP));
    const longest = el => { let best = null; const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) if (n.data.trim() && (!best || n.data.length > best.data.length)) best = n; return best; };
    const set = (el, f) => { const n = longest(el); if (!n || n.__qaS) return; const o = n.data; n.__qaS = 1; n.data = o.replace(/\S(?:[\s\S]*\S)?/, f); undo.push(() => { n.data = o; delete n.__qaS; }); };
    pick('h1, h2').forEach(el => set(el, t => (t + ' ' + LONG_HEAD).slice(0, Math.max(200, t.length))));
    pick('h3, h4, h5, h6').forEach(el => set(el, t => t + ' ' + LONG_WORD));
    pick('p, li, blockquote, figcaption').forEach(el => set(el, t => t + ' ' + DE.repeat(4).slice(0, Math.max(24, Math.round(t.length * 0.4))).trim()));
    pick('button, a.w-button, a[class*="button"], a[class*="btn"]').forEach(el => set(el, t => t + ' jetzt kostenlos'));
    document.querySelectorAll('.w-dyn-item').forEach((it, i) => { if (i % 2) it.querySelectorAll('img').forEach(img => { const o = img.style.display; img.style.display = 'none'; undo.push(() => (img.style.display = o)); }); }); // every other card: empty image field
    stress.undo = () => { undo.reverse().forEach(f => f()); stress.undo = null; };
  }
  const layoutNow = () => unignored(scan()).filter(i => (i.cat === 'layout' || i.cat === 'overflow') && i.sev !== 'info' && i.el);
  async function runStress() {
    if (bp.busy) return;
    bp.busy = true; if (tools.zoom) press('zoom', false);
    if (stress.undo) stress.undo();
    const found = new Map(), results = [], key = i => i.kind + '|' + selector(i.el);
    try {
      for (const [w, label] of BPS) {
        if (!host.isConnected) return;
        $('stressres').innerHTML = `<p class="res">Checking ${w}px…</p>`;
        await zoomTo(await widthFactor(w)); await wait(700);
        const base = new Set(layoutNow().map(key));
        stressApply(); await wait(400);
        const fresh = layoutNow().filter(i => !base.has(key(i))); // only what the long content broke
        stress.undo();
        fresh.forEach(i => { const f = found.get(key(i)); f ? f.w.push(w) : found.set(key(i), { i, w: [w] }); });
        results.push({ w, label, n: fresh.length });
      }
    } finally { if (stress.undo) stress.undo(); await zoomTo(0); bp.busy = false; }
    stress = { ...stress, ran: true, results, active: 0, issues: [...found.values()].slice(0, 60).map(({ i, w }) => ({ cat: 'layout', sev: 'warn', el: i.el, msg: `${i.msg.replace(/\.$/, '')} · with long content at ${w.join(', ')} px`, tag: 'stress', kind: 'stress-break' })) };
    renderStress(); renderHeader(); later();
    toast(stress.issues.length ? `${stress.issues.length} places break with long content — see Issues → Layout` : 'The layout holds with long content at every width');
  }
  function renderStress() {
    const box = $('stressres');
    if (!stress.results.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="bp"></div><p class="res" style="color:#9b9ba5;margin-top:6px">Click a width to see the page with the long content; click it again to restore.</p>';
    stress.results.forEach(r => {
      const b = document.createElement('button'); b.setAttribute('aria-pressed', String(stress.active === r.w));
      b.innerHTML = `<b>${r.w}</b><small></small><em><span class="${r.n ? 'w' : ''}">${r.n}</span></em>`;
      b.querySelector('small').textContent = r.label + (r.n ? ` · ${r.n} broke` : ' · holds');
      b.onclick = () => blocked() || stressWidth(r.w);
      box.firstChild.append(b);
    });
  }
  async function stressWidth(w) {
    if (stress.active === w) { if (stress.undo) stress.undo(); stress.active = 0; await zoomTo(0); toast('Original content and width restored'); }
    else { if (tools.zoom) press('zoom', false); stressApply(); await zoomTo(await widthFactor(w)); stress.active = w; toast(`${w}px with long content — nothing is saved, close or click again to restore`); }
    renderStress(); renderHeader(); later();
  }

