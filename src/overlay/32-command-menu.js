  // ---------- command menu: Ctrl/⌘+K, every action and every issue type in one searchable list (Raycast, Linear) ----------
  let cmdItems = [], cmdSel = 0, cmdReturn = null;
  const cmdOpen = () => !$('cmdk-box').hidden;
  function commands() {
    const go = (t, label, key) => ({ g: 'Go to', t: label, k: key, run: () => setTab(t) });
    const simOn = { zoom: tools.zoom, big: tools.big, spacing: tools.spacing, motion: media.motion, dark: media.dark, forced: media.forced, print: media.print };
    const sim = (id, label, fn, ext = true) => ({ g: 'Simulate', t: (simOn[id] ? 'Stop: ' : '') + label, ic: I.sim, run: () => { if (blocked()) return; if (ext && !EXT) return toast('Needs the extension'); fn(); } });
    const SEVN = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' };
    const here = sub && sub.type === 'kind' && issues.some(i => i.kind === sub.kind) ? sub.kind : null, ht = here && ((guideFor(here) || {}).t || here);
    const list = [
      ...(here ? [ // the issue that's open: its actions first, so the keyboard needs no Tab hunt
        { g: 'This issue', t: 'Recheck: ' + ht, ic: I.refresh, run: () => recheck(here) },
        { g: 'This issue', t: 'Copy as a ticket', ic: I.copy, run: () => clip(kindMd(here), 'Copied — paste it into a ticket') },
        { g: 'This issue', t: 'Ignore on this site', ic: I.ban, run: () => $('d-ign').click() },
        { g: 'This issue', t: 'Next issue', k: '⇧J', ic: I.down, run: () => stepKind(1) },
      ] : []),
      { g: 'Actions', t: 'Rescan this page', k: 'R', ic: I.refresh, run: () => $('rescan').click() },
      { g: 'Actions', t: 'Reload and scan fresh', ic: I.refresh, run: () => $('reload').click() },
      { g: 'Actions', t: inspecting ? 'Stop inspecting' : 'Inspect: point at the page', k: 'I', ic: I.target, run: () => setInspect(!inspecting) },
      { g: 'Actions', t: showAll ? 'Hide outlines on the page' : 'Outline every issue on the page', k: 'H', ic: I.eye, run: () => $('showall').click() },
      { g: 'Actions', t: 'Copy report as Markdown', ic: I.copy, run: () => copy() },
      { g: 'Actions', t: 'Export client report', ic: I.doc, run: () => exportReport() },
      { g: 'Actions', t: 'Copy tasks for an AI agent', pro: true, ic: I.spark, run: () => copyAi() },
      { g: 'Actions', t: 'Audit the whole site', ic: I.chev, run: () => $('siterun').click() },
      ...kindsOf(issues).map(k => ({ g: 'Issues', id: 'k-' + k.kind, t: k.t, sub: `${SEVN[k.b]} · ${catLabel(k.cat)} · ${k.occ.length} place${k.occ.length > 1 ? 's' : ''}`, sev: k.b, run: () => { setTab('issues'); openSub({ type: 'kind', kind: k.kind }); } })),
      { g: 'Checks', t: 'Run all quick checks', ic: I.play, run: () => runAll() },
      ...CHECKS.map(c => ({ g: 'Checks', t: (c.ran() ? 'Run again: ' : 'Run: ') + c.name, sub: checkState(c)[1], ic: I.play, run: () => runCheck(c) })),
      sim('zoom', 'Zoom 400%', toggleZoom), sim('big', 'Large text', toggleBig), sim('spacing', 'Text spacing', toggleSpacing, false),
      sim('motion', 'Reduced motion', () => toggleMedia('motion')), sim('dark', 'Dark mode', () => toggleMedia('dark')),
      sim('forced', 'Forced colors', () => toggleMedia('forced')), sim('print', 'Print', () => toggleMedia('print')),
      ...[['protan', 'Protanopia'], ['deutan', 'Deuteranopia'], ['tritan', 'Tritanopia'], ['gray', 'Greyscale'], ['blur', 'Blurred vision'], ['', 'Normal vision']]
        .map(([v, l]) => ({ g: 'Simulate', t: 'Vision: ' + l, ic: I.eye, run: () => { if (!blocked()) setVision(v); } })),
      go('overview', 'Overview', '1'), go('issues', 'Issues', '2'), go('tools', 'Checks', '3'), go('page', 'Page', '4'),
      { g: 'Go to', t: 'Screen reader view', ic: I.chev, run: () => $('openreader').click() },
      { g: 'Go to', t: 'History', pro: true, ic: I.hist, run: () => openSub({ type: 'history' }) },
      { g: 'Go to', t: 'Report branding', pro: true, ic: I.brand, run: () => openSub({ type: 'brand' }) },
      { g: 'Go to', t: 'QA Overlay Pro', ic: I.spark, run: () => openSub({ type: 'pro' }) },
      { g: 'Go to', t: 'Keyboard shortcuts', k: '?', ic: I.kbd, run: () => openSub({ type: 'keys' }) },
      { g: 'Panel', t: 'Move panel to the other side', ic: I.dock, run: () => $('dock').click() },
      { g: 'Panel', t: 'Collapse panel', ic: I.min, run: () => $('min').click() },
      { g: 'Panel', t: 'Close QA Overlay', ic: I.x, run: () => destroy() },
    ];
    return list;
  }
  function renderCmd() {
    const q = $('cmdk-q').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const all = commands();
    cmdItems = all.filter(c => words.every(w => (c.g + ' ' + c.t + ' ' + (c.sub || '')).toLowerCase().includes(w)));
    if (!q) { // empty query: actions first, then the 5 most urgent issues and a way to the rest — no 26-row wall
      const iss = cmdItems.filter(c => c.g === 'Issues');
      cmdItems = cmdItems.filter(c => c.g !== 'Issues' || iss.indexOf(c) < 5);
      if (iss.length > 5) cmdItems.splice(cmdItems.indexOf(iss[4]) + 1, 0, { g: 'Issues', id: 'all-issues', t: `All ${iss.length} issues`, ic: I.chev, run: () => setTab('issues') });
    }
    const l = $('cmdk-l'); l.replaceChildren();
    $('cmdk-n').textContent = q ? `${cmdItems.length} result${cmdItems.length === 1 ? '' : 's'}` : '';
    $('cmdk-none').hidden = !!cmdItems.length; l.hidden = !cmdItems.length; $('cmdk-q').setAttribute('aria-expanded', String(!!cmdItems.length));
    if (!cmdItems.length) { $('cmdk-q').removeAttribute('aria-activedescendant'); return; } // no options: no empty listbox either
    cmdSel = Math.min(cmdSel, cmdItems.length - 1);
    let g = '', grp = null;
    cmdItems.forEach((c, i) => {
      if (c.g !== g) {
        g = c.g; grp = document.createElement('div'); grp.setAttribute('role', 'group');
        const h = document.createElement('div'); h.className = 'cg'; h.id = 'cg-' + g.replace(/\W/g, ''); h.textContent = g; grp.setAttribute('aria-labelledby', h.id); grp.append(h); l.append(grp);
      }
      const o = document.createElement('div'); o.id = 'cmd-' + (c.id || (c.g + '-' + c.t).replace(/[^\w-]/g, '_')); o.dataset.i = i; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === cmdSel));
      o.innerHTML = `${c.sev ? SEV[c.sev] : c.ic || I.chev}<span class="kt"><span></span>${c.sub ? '<small></small>' : ''}</span>${c.k ? `<kbd aria-hidden="true">${esc(c.k)}</kbd>` : ''}`;
      o.querySelector('.kt span').textContent = c.t; if (c.pro) o.querySelector('.kt span').insertAdjacentHTML('beforeend', proPill);
      if (c.sev) o.querySelector('.kt span').insertAdjacentHTML('afterbegin', `<span class="vh-only">${{ blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[c.sev]}: </span>`); if (c.sub) o.querySelector('small').textContent = c.sub;
      o.onpointermove = () => { if (cmdSel !== i) { cmdSel = i; markCmd(); } };
      o.onclick = () => runCmd(i);
      grp.append(o);
    });
    markCmd();
  }
  function markCmd() {
    let cur = null; $('cmdk-l').querySelectorAll('[role=option]').forEach(o => { const on = +o.dataset.i === cmdSel; o.setAttribute('aria-selected', String(on)); if (on) cur = o; });
    if (cur) { $('cmdk-q').setAttribute('aria-activedescendant', cur.id); cur.scrollIntoView({ block: 'nearest' }); }
  }
  function openCmd() {
    if (root.querySelector('.p').classList.contains('min')) $('min').click();
    cmdReturn = root.activeElement; menuOpen(false);
    $('cmdk-box').hidden = false; $('cmdk').setAttribute('aria-expanded', 'true'); $('cmdk-q').value = ''; cmdSel = 0; renderCmd(); $('cmdk-q').focus();
  }
  function closeCmd(refocus = true) { $('cmdk-box').hidden = true; $('cmdk').setAttribute('aria-expanded', 'false'); if (!refocus) return; if (cmdReturn && cmdReturn.isConnected) cmdReturn.focus(); else $('cmdk').focus(); }
  function runCmd(i) {
    const c = cmdItems[i]; if (!c) return; closeCmd(false);
    try { const r = c.run(); if (r && r.catch) r.catch(e => toast(e.message)); } catch (e) { toast(e.message); }
    // focus goes where the command took you, not back to the header
    const a = root.activeElement; if (a && a !== $('cmdk-q') && a.isConnected && a.offsetParent) return;
    const pane = root.querySelector('.pane:not([hidden])'), t = sub ? pane && pane.querySelector('[data-back]') : $('t-' + tab);
    (t || root.querySelector('.p')).focus({ preventScroll: true });
  }
  $('cmdk').onclick = () => (cmdOpen() ? closeCmd() : openCmd());
  $('cmdk-q').oninput = () => { cmdSel = 0; renderCmd(); };
  $('cmdk-box').addEventListener('pointerdown', e => { if (e.target === $('cmdk-box')) closeCmd(); });
  $('cmdk-box').addEventListener('keydown', e => {
    e.stopPropagation(); // the panel's own J/K, 1–4 and / keys must not fire while typing here
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (cmdItems.length) { cmdSel = (cmdSel + (e.key === 'ArrowDown' ? 1 : cmdItems.length - 1)) % cmdItems.length; markCmd(); } }
    else if (e.key === 'Enter') { e.preventDefault(); runCmd(cmdSel); }
    else if (e.key === 'Tab') e.preventDefault(); // focus stays in the dialog
  });
