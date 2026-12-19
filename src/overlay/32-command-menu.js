  // ---------- command menu: Ctrl/⌘+K, every action and every issue type in one searchable list (Raycast, Linear) ----------
  let cmdItems = [], cmdSel = 0, cmdReturn = null;
  const cmdOpen = () => !$('cmdk-box').hidden;
  function commands() {
    const go = (t, label, key) => ({ g: 'Go to', t: label, k: key, run: () => setTab(t) });
    const simOn = { zoom: tools.zoom, big: tools.big, spacing: tools.spacing, motion: media.motion, dark: media.dark, forced: media.forced, print: media.print };
    const sim = (id, label, fn, ext = true) => ({ g: 'Simulate', t: (simOn[id] ? 'Stop: ' : '') + label, ic: I.sim, run: () => { if (blocked()) return; if (ext && !EXT) return toast('Needs the extension'); fn(); } });
    const list = [
      ...kindsOf(issues).map(k => ({ g: 'Issues', t: k.t, sub: `${catLabel(k.cat)} · ${k.occ.length}`, sev: k.b, run: () => { setTab('issues'); openSub({ type: 'kind', kind: k.kind }); } })),
      { g: 'Actions', t: 'Rescan this page', k: 'R', ic: I.refresh, run: () => $('rescan').click() },
      { g: 'Actions', t: 'Reload and scan fresh', ic: I.refresh, run: () => $('reload').click() },
      { g: 'Actions', t: inspecting ? 'Stop inspecting' : 'Inspect: point at the page', k: 'I', ic: I.target, run: () => setInspect(!inspecting) },
      { g: 'Actions', t: showAll ? 'Hide outlines on the page' : 'Outline every issue on the page', k: 'H', ic: I.eye, run: () => $('showall').click() },
      { g: 'Actions', t: 'Copy report as Markdown', ic: I.copy, run: () => copy() },
      { g: 'Actions', t: 'Export client report', ic: I.doc, run: () => exportReport() },
      { g: 'Actions', t: 'Copy tasks for an AI agent', sub: 'Pro', ic: I.spark, run: () => copyAi() },
      { g: 'Actions', t: 'Audit the whole site', ic: I.chev, run: () => $('siterun').click() },
      { g: 'Checks', t: 'Run all quick checks', ic: I.play, run: () => runAll() },
      ...CHECKS.map(c => ({ g: 'Checks', t: (c.ran() ? 'Run again: ' : 'Run: ') + c.name, sub: checkState(c)[1], ic: I.play, run: () => runCheck(c) })),
      sim('zoom', 'Zoom 400%', toggleZoom), sim('big', 'Large text', toggleBig), sim('spacing', 'Text spacing', toggleSpacing, false),
      sim('motion', 'Reduced motion', () => toggleMedia('motion')), sim('dark', 'Dark mode', () => toggleMedia('dark')),
      sim('forced', 'Forced colors', () => toggleMedia('forced')), sim('print', 'Print', () => toggleMedia('print')),
      ...[['protan', 'Protanopia'], ['deutan', 'Deuteranopia'], ['tritan', 'Tritanopia'], ['gray', 'Greyscale'], ['blur', 'Blurred vision'], ['', 'Normal vision']]
        .map(([v, l]) => ({ g: 'Simulate', t: 'Vision: ' + l, ic: I.eye, run: () => { if (!blocked()) setVision(v); } })),
      go('overview', 'Overview', '1'), go('issues', 'Issues', '2'), go('tools', 'Checks', '3'), go('page', 'Page', '4'),
      { g: 'Go to', t: 'Screen reader view', ic: I.chev, run: () => $('openreader').click() },
      { g: 'Go to', t: 'History', sub: 'Pro', ic: I.hist, run: () => openSub({ type: 'history' }) },
      { g: 'Go to', t: 'Report branding', sub: 'Pro', ic: I.brand, run: () => openSub({ type: 'brand' }) },
      { g: 'Go to', t: 'QA Overlay Pro', ic: I.spark, run: () => openSub({ type: 'pro' }) },
      { g: 'Go to', t: 'Keyboard shortcuts', k: '?', ic: I.kbd, run: () => openSub({ type: 'keys' }) },
      { g: 'Panel', t: 'Move panel to the other side', ic: I.dock, run: () => $('dock').click() },
      { g: 'Panel', t: 'Collapse panel', ic: I.min, run: () => $('min').click() },
      { g: 'Panel', t: 'Close QA Overlay', k: 'Esc', ic: I.x, run: () => destroy() },
    ];
    return list;
  }
  function renderCmd() {
    const q = $('cmdk-q').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    cmdItems = commands().filter(c => words.every(w => (c.g + ' ' + c.t + ' ' + (c.sub || '')).toLowerCase().includes(w)));
    if (!q) cmdItems = cmdItems.filter(c => c.g !== 'Issues' || ['blocker', 'fix'].includes(c.sev)).slice(0, 60); // empty query: actions first, no 50-row wall
    const l = $('cmdk-l'); l.replaceChildren();
    if (!cmdItems.length) { l.innerHTML = '<p class="none">No command or issue matches</p>'; $('cmdk-q').removeAttribute('aria-activedescendant'); return; }
    cmdSel = Math.min(cmdSel, cmdItems.length - 1);
    let g = '';
    cmdItems.forEach((c, i) => {
      if (c.g !== g) { g = c.g; const h = document.createElement('div'); h.className = 'cg'; h.setAttribute('role', 'presentation'); h.textContent = g; l.append(h); }
      const o = document.createElement('div'); o.id = 'cmd-' + i; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === cmdSel));
      o.innerHTML = `${c.sev ? SEV[c.sev] : c.ic || I.chev}<span class="kt"><span></span>${c.sub ? '<small></small>' : ''}</span>${c.k ? `<kbd>${esc(c.k)}</kbd>` : ''}`;
      o.querySelector('.kt span').textContent = c.t; if (c.sub) o.querySelector('small').textContent = c.sub;
      o.onpointermove = () => { if (cmdSel !== i) { cmdSel = i; markCmd(); } };
      o.onclick = () => runCmd(i);
      l.append(o);
    });
    markCmd();
  }
  function markCmd() {
    $('cmdk-l').querySelectorAll('[role=option]').forEach(o => o.setAttribute('aria-selected', String(o.id === 'cmd-' + cmdSel)));
    const cur = $('cmd-' + cmdSel); if (cur) { $('cmdk-q').setAttribute('aria-activedescendant', cur.id); cur.scrollIntoView({ block: 'nearest' }); }
  }
  function openCmd() {
    if (root.querySelector('.p').classList.contains('min')) $('min').click();
    cmdReturn = root.activeElement; menuOpen(false);
    $('cmdk-box').hidden = false; $('cmdk-q').value = ''; cmdSel = 0; renderCmd(); $('cmdk-q').focus();
  }
  function closeCmd() { $('cmdk-box').hidden = true; if (cmdReturn && cmdReturn.isConnected) cmdReturn.focus(); else $('cmdk').focus(); }
  function runCmd(i) { const c = cmdItems[i]; if (!c) return; cmdReturn = null; closeCmd(); try { c.run(); } catch (e) { toast(e.message); } }
  $('cmdk').onclick = () => (cmdOpen() ? closeCmd() : openCmd());
  $('cmdk-q').oninput = () => { cmdSel = 0; renderCmd(); };
  $('cmdk-box').addEventListener('pointerdown', e => { if (e.target === $('cmdk-box')) closeCmd(); });
  $('cmdk-box').addEventListener('keydown', e => {
    e.stopPropagation(); // the panel's own J/K, 1–4 and / keys must not fire while typing here
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (cmdItems.length) { cmdSel = (cmdSel + (e.key === 'ArrowDown' ? 1 : cmdItems.length - 1)) % cmdItems.length; markCmd(); } }
    else if (e.key === 'Enter') { e.preventDefault(); runCmd(cmdSel); }
    else if (e.key === 'Tab') e.preventDefault(); // focus stays in the dialog
  });
