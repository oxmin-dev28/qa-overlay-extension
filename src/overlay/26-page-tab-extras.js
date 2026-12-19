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
    if (!e.isTrusted) return;
    const inPanel = e.composedPath().includes(host);
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k') && inPanel) { e.preventDefault(); e.stopPropagation(); cmdOpen() ? closeCmd() : openCmd(); return; } // e.code: works on Cyrillic and other layouts
    if (e.key !== 'Escape') return;
    if (inspecting) { setInspect(false); e.stopPropagation(); return; } // inspecting happens on the page itself
    if (!inPanel) return; // Esc on the page belongs to the page: testing a site's own modal must not close QA Overlay
    if (cmdOpen()) { closeCmd(); e.stopPropagation(); return; } // one Esc closes one layer: command menu, export menu, view, panel
    if (!$('xmenu').hidden) { menuOpen(false); $('export').focus(); e.stopPropagation(); return; }
    if (e.composedPath()[0] === $('q')) return; // the search box clears itself first
    if (sub) { back(); e.stopPropagation(); return; }
    destroy();
  };
  const ro = new ResizeObserver(reflow);

