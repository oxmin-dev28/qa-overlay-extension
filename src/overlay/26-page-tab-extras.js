  // ---------- Page tab extras: vitals + share preview ----------
  function shareData() {
    const m = (a, n) => ((document.querySelector(`meta[${a}="${n}"]`) || {}).content || '').trim();
    const img = m('property', 'og:image') || m('name', 'twitter:image');
    let abs = ''; try { abs = img ? new URL(img, location.href).href : ''; } catch (e) { abs = ''; }
    return { title: m('property', 'og:title') || m('name', 'twitter:title') || document.title.trim(), desc: m('property', 'og:description') || m('name', 'twitter:description') || m('name', 'description'),
      img: abs, site: m('property', 'og:site_name') || location.hostname.replace(/^www\./, ''), host: location.hostname.replace(/^www\./, ''), ogTitle: !!m('property', 'og:title'), ogImg: !!m('property', 'og:image') };
  }
  function renderExtras(pane) {
    const t = perf.lcp ? perf.lcp.startTime / 1000 : null, cls = clsTotal(), el = lcpEl(), nodes = shiftNodes();
    const st = (v, good, ok) => v === null ? 'info' : v <= good ? 'ok' : v <= ok ? 'warn' : 'bad';
    const sec = document.createElement('div'); sec.className = 'grp';
    sec.innerHTML = `<div class="gh"><span>Core Web Vitals</span><span class="n">this visit</span></div><div class="gl">
      <div class="row"><span class="k2">LCP</span><span class="v"><span class="st ${st(t, 2.5, 4)}"></span>${t === null ? 'not measured' : t.toFixed(2) + ' s'}<small>${perf.scrolled && !perf.lcp ? 'The page loaded scrolled down — press Reload & scan to measure from the top' : 'Largest paint in the first screen · good under 2.5 s · your connection and cache'}</small><button class="lnk" id="lcpgo"${el ? '' : ' hidden'}>Show the LCP element</button></span></div>
      <div class="row"><span class="k2">CLS</span><span class="v"><span class="st ${st(cls, 0.1, 0.25)}"></span>${cls.toFixed(3)}<small>Layout shift · good under 0.1 · ${nodes.length ? 'elements that moved:' : 'nothing moved'}</small><span id="clsl"></span></span></div></div>`;
    pane.append(sec);
    if (el) sec.querySelector('#lcpgo').onclick = () => focusEl(el);
    nodes.forEach(([n, v]) => { const b = document.createElement('button'); b.className = 'lnk'; b.textContent = `${selector(n)} · ${v.toFixed(3)}`; b.onclick = () => focusEl(n); sec.querySelector('#clsl').append(b); });

    const d = shareData();
    const sh = document.createElement('div'); sh.className = 'grp';
    sh.innerHTML = `<div class="gh"><span>Share preview</span></div><div class="gl"><p class="shnote" id="shnote">${d.ogImg && d.ogTitle ? '' : 'No og:' + (d.ogTitle ? 'image' : d.ogImg ? 'title' : 'title or og:image') + ' — apps fall back to guesses.'}</p>
      <div class="shw"><p class="shl">Slack</p><div class="slk"><b class="s1"></b><a class="s2"></a><p class="s3"></p><img class="s4" alt=""></div></div>
      <div class="shw"><p class="shl">LinkedIn</p><div class="lin"><img class="l1" alt=""><div class="l2"><b class="l3"></b><small class="l4"></small></div></div></div>
      <div class="shw"><p class="shl">Telegram</p><div class="tg"><b class="t1"></b><b class="t2"></b><p class="t3"></p><img class="t4" alt=""></div></div></div>`;
    pane.append(sh);
    const set = (c, v) => sh.querySelectorAll(c).forEach(e => (e.textContent = v));
    set('.s1', d.site); set('.s2', d.title); set('.s3', d.desc); set('.l3', d.title); set('.l4', d.host); set('.t1', d.site); set('.t2', d.title); set('.t3', d.desc);
    sh.querySelectorAll('img').forEach(i => { if (d.img) i.src = d.img; else i.remove(); });
    if (d.img) {
      const probe = new Image();
      probe.onload = () => { const w = probe.naturalWidth, h = probe.naturalHeight, ok = w >= 1200 && h >= 600; sh.querySelector('#shnote').textContent = `Image ${w}×${h}${ok ? ' ✓' : ' — use 1200×630 so it stays sharp in every app'}`; };
      probe.onerror = () => { sh.querySelector('#shnote').textContent = 'og:image doesn’t load — apps will show no image.'; };
      probe.src = d.img;
    }
  }

  const reflow = () => { clearTimeout(timer); timer = setTimeout(() => { renderMarkers(); renderTabs(); }, 200); };
  // Esc: stop inspecting → go back → close. The menus & modals test sends synthetic Esc — that must not reach us.
  const onKey = e => {
    if (e.key !== 'Escape' || !e.isTrusted) return;
    if (e.composedPath()[0] === $('q')) return; // the search box clears itself first
    if (inspecting) { setInspect(false); e.stopPropagation(); return; }
    if (sub) { back(); e.stopPropagation(); return; }
    destroy();
  };
  const ro = new ResizeObserver(reflow);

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
  $('export').onclick = exportReport;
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
  if (innerWidth < 600) $('min').click(); // on phones the panel would cover the page — start collapsed, markers stay visible
})();
