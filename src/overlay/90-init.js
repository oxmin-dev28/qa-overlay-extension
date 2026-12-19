  // ---------- teardown, events, start ----------
  function destroy() {
    setInspect(false); voStop();
    if (tools.zoom) ask({ type: 'zoom', on: false }).catch(() => {});
    if (EXT) ask({ type: 'detach' }).catch(() => {}); // resets Large text + user settings, closes the debugger session
    const sp = document.getElementById(SPACING_ID); if (sp) sp.remove();
    if (vision) setVision('');
    if (stress.undo) stress.undo();
    if (EXT && (bp.active || bp.busy || stress.active)) ask({ type: 'zoomTo', factor: 0 }).catch(() => {});
    ro.disconnect();
    removeEventListener('resize', reflow);
    removeEventListener('keydown', onKey, true);
    host.remove();
  }

  // keyboard inside the panel: J/K or ↑/↓ move through rows, ←/Backspace back, / search, I inspect
  root.addEventListener('keydown', e => {
    const t = e.composedPath()[0], typing = t && /^(INPUT|TEXTAREA)$/.test(t.tagName);
    if (typing) {
      if (e.key === 'Escape') { if (t.value) { t.value = ''; query = ''; renderIssues(); } else t.blur(); e.stopPropagation(); }
      if (e.key === 'ArrowDown') { const f = $('groups').querySelector('.nav'); if (f) { e.preventDefault(); f.focus(); } }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); if (tab !== 'issues' || sub) setTab('issues'); $('q').focus(); return; }
    if (e.key === 'i' || e.key === 'I') { setInspect(!inspecting); return; }
    if (e.key === '?') { e.preventDefault(); openSub({ type: 'keys' }); return; }
    if (e.key === 'h' || e.key === 'H') { $('showall').click(); return; }
    if (e.code === 'KeyR' && !e.shiftKey) { e.preventDefault(); $('rescan').click(); return; }
    if (e.shiftKey && (e.code === 'KeyJ' || e.code === 'KeyK') && sub && sub.type === 'kind') { e.preventDefault(); stepKind(e.code === 'KeyJ' ? 1 : -1); return; }
    if (/^[1-4]$/.test(e.key)) { e.preventDefault(); setTab(['overview', 'issues', 'tools', 'page'][+e.key - 1]); return; }
    if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && sub) { e.preventDefault(); back(); return; }
    const dir = e.key === 'j' || e.key === 'ArrowDown' ? 1 : e.key === 'k' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    const pane = root.querySelector('.pane:not([hidden])'), navs = [...pane.querySelectorAll('.nav')];
    if (!navs.length) return;
    const i = navs.indexOf(root.activeElement), n = navs[i < 0 ? 0 : Math.max(0, Math.min(navs.length - 1, i + dir))];
    e.preventDefault(); n.focus(); n.scrollIntoView({ block: 'nearest' });
  });
  root.addEventListener('click', e => { // delegated: back buttons, "All →", "Run all"
    const b = e.target.closest('[data-back], [data-go], [data-runall], #runall');
    if (!b) return;
    if (b.hasAttribute('data-back')) back();
    else if (b.dataset.go) setTab(b.dataset.go);
    else runAll();
  });

  $('x').onclick = destroy;
  $('min').onclick = () => { const on = root.querySelector('.p').classList.toggle('min'); $('min').innerHTML = on ? I.max : I.min; $('min').setAttribute('aria-label', on ? 'Expand' : 'Collapse'); $('min').title = on ? 'Expand' : 'Collapse'; };
  const dockTo = left => { root.querySelector('.p').classList.toggle('left', left); $('toast').classList.toggle('left', left); };
  $('dock').onclick = () => { const left = !root.querySelector('.p').classList.contains('left'); dockTo(left); if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-ui-left': left }).catch(() => {}); };
  if (EXT && chrome.storage) chrome.storage.local.get('qa-ui-left').then(r => dockTo(!!r['qa-ui-left']), () => {});
  $('insp').onclick = () => setInspect(!inspecting);
  ['overview', 'issues', 'tools', 'page'].forEach(t => ($('t-' + t).onclick = () => setTab(t)));
  BUCKETS.forEach(([b]) => ($('s-' + b).onclick = () => { bucketF = tab === 'issues' && !sub && bucketF === b ? 'all' : b; $('bf').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.b === bucketF))); setTab('issues'); }));
  $('bf').onclick = e => { const b = e.target.closest('button'); if (!b) return; bucketF = b.dataset.b; $('bf').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderIssues(); renderHeader(); };
  $('q').oninput = () => { query = $('q').value.trim(); renderIssues(); };
  $('showall').onclick = e => { e.preventDefault(); showAll = !showAll; $('showall').setAttribute('aria-pressed', String(showAll)); renderMarkers(); };
  CHECKS.forEach(c => ($(c.btn).onclick = () => runCheck(c)));
  $('kbshow').onclick = e => { e.preventDefault(); if (!kbd.ran) return runCheck(CHECKS[0]); showTabs = !showTabs; $('kbshow').setAttribute('aria-pressed', String(showTabs)); renderTabs(); };
  ['motion', 'dark', 'forced', 'print'].forEach(k => ($('m-' + k).onclick = e => { e.preventDefault(); if (blocked()) return; EXT ? toggleMedia(k) : toast('Needs the extension'); }));
  $('vision').onclick = e => { const b = e.target.closest('button'); if (b && !blocked()) setVision(b.dataset.v); };
  $('spacing').onclick = e => { e.preventDefault(); if (!blocked()) toggleSpacing(); };
  $('zoom').onclick = e => { e.preventDefault(); if (blocked()) return; EXT ? toggleZoom() : toast('Needs the extension'); };
  $('big').onclick = e => { e.preventDefault(); if (blocked()) return; EXT ? toggleBig() : toast('Needs the extension'); };
  if (!EXT) ['zoom', 'big', 'm-motion', 'm-dark', 'm-forced', 'm-print'].forEach(id => $(id).classList.add('ext-only'));
  $('openreader').onclick = () => { if (axState !== 'loading') { ax = null; axState = ''; } openSub({ type: 'reader' }); }; // fresh tree every time
  $('siterun').onclick = () => (EXT ? siteAudit() : toast('Needs the extension'));
  $('export').onclick = () => menuOpen($('xmenu').hidden);
  $('x-html').onclick = () => { menuOpen(false); exportReport(); };
  $('x-ai').onclick = () => { menuOpen(false); copyAi(); };
  $('openhist').onclick = () => openSub({ type: 'history' });
  $('openbrand').onclick = () => openSub({ type: 'brand' });
  $('openpro').onclick = () => openSub({ type: 'pro' });
  $('openkeys').onclick = () => openSub({ type: 'keys' });
  $('delta').onclick = () => { showChanges = !showChanges; setTab('issues'); };
  $('rescan').onclick = () => { if (blocked()) return; run(); toast('Rescanned — current state of the page'); };
  $('reload').onclick = e => blocked() || (scrollTo(0, 0), ask({ type: 'reloadScan', hard: e.shiftKey })).catch(err => toast('Reload failed: ' + err.message)); // top first: Chrome restores the scroll position, and LCP is measured in that screen. Shift-click = bypass cache
  $('copy').onclick = copy;
  addEventListener('resize', reflow);
  addEventListener('keydown', onKey, true);
  ro.observe(document.body);
  if (EXT) ask({ type: 'mediaState' }).then(r => { // after "Reload & scan" the settings are still on — show it
    if (r.font) press('big', true);
    if (r.req) {
      const f = n => r.req.features.some(x => x.name === n);
      Object.assign(media, { motion: f('prefers-reduced-motion'), dark: f('prefers-color-scheme'), forced: f('forced-colors'), print: !!r.req.print });
      motionTest = media.motion; Object.keys(media).forEach(x => $('m-' + x).setAttribute('aria-pressed', String(media[x])));
      renderHeader(); if (motionTest) later();
    }
  }).catch(() => {});
  host.__qa = { destroy, scan, report, stats: () => stats, issues: () => issues, audit: pageAudit, focusOrder, lcp: () => lcpEl() };
  (EXT ? ask({ type: 'logs' }).then(r => { pageLogs = r.logs; }, () => {}) : Promise.resolve()).then(run);
  document.addEventListener('pointerdown', e => { if (e.composedPath().includes(host)) return; if (cmdOpen()) { cmdReturn = null; $('cmdk-box').hidden = true; $('cmdk').setAttribute('aria-expanded', 'false'); } if (!$('xmenu').hidden) menuOpen(false); }, true); // a click on the page closes our menus
  root.querySelector('.p').focus({ preventScroll: true }); // shortcuts work right away; Esc and Tab start in the panel
  if (innerWidth < 600) $('min').click(); // on phones the panel would cover the page — start collapsed, markers stay visible
})();
