  // ---------- Core Web Vitals of this visit ----------
  const perf = { lcp: null, shifts: [], scrolled: false, loaf: [] };
  const H0 = innerHeight; // the first screen at load — LCP lives there
  let perfTimer;
  const refreshPerf = () => { clearTimeout(perfTimer); perfTimer = setTimeout(() => { if (!host.isConnected) return; issues = issues.filter(i => !/^(lcp-slow|lcp-lazy|cls|heavy-script)$/.test(i.kind)).concat(unignored(perfIssues())); renderMarkers(); renderPanel(); }, 300); };
  try {
    // Only paints and shifts from before the overlay opened (not the panel, zoom, stress content or tests); LCP inside the first screen.
    // A page that loaded scrolled (restored position) measures the wrong screen — then it's "not measured".
    new PerformanceObserver(l => {
      l.getEntries().forEach(e => {
        if (e.startTime > T0 || !e.element || mine(e.element)) return;
        if (e.element.getBoundingClientRect().top + scrollY >= H0) { perf.scrolled = true; return; }
        perf.lcp = e;
      });
      refreshPerf();
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(l => { l.getEntries().forEach(e => { if (!e.hadRecentInput && e.startTime <= T0) perf.shifts.push(e); }); refreshPerf(); }).observe({ type: 'layout-shift', buffered: true });
    // Long Animation Frames (Chrome 123+): which scripts kept the main thread busy while the page loaded
    if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) new PerformanceObserver(l => { l.getEntries().forEach(e => { if (e.startTime <= T0) perf.loaf.push(e); }); refreshPerf(); }).observe({ type: 'long-animation-frame', buffered: true });
  } catch (e) { /* older browser */ }
  const lcpEl = () => perf.lcp && perf.lcp.element && perf.lcp.element.isConnected ? perf.lcp.element : null;
  const clsTotal = () => perf.shifts.reduce((s, e) => s + e.value, 0);
  function shiftNodes() {
    const by = new Map();
    perf.shifts.forEach(e => (e.sources || []).forEach(src => { let n = src.node; if (n && n.nodeType === 3) n = n.parentElement; if (n && n.nodeType === 1 && n.isConnected && !mine(n)) by.set(n, (by.get(n) || 0) + e.value); }));
    return [...by].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }
  const fileName = u => { if (!u || u.split('#')[0] === location.href.split('#')[0]) return 'Inline scripts on this page'; try { const x = new URL(u); return (x.hostname === location.hostname ? '' : x.hostname.replace(/^www\./, '') + ' · ') + (decodeURIComponent(x.pathname.split('/').pop()) || x.pathname); } catch (e) { return short(u, 50); } };
  function mainThread() { // per script: time it ran in long frames during load
    const by = new Map(); let blocking = 0;
    perf.loaf.forEach(f => { blocking += f.blockingDuration || 0; (f.scripts || []).forEach(sc => { const k = (sc.sourceURL || '').split('?')[0] || 'Inline scripts on this page'; const e = by.get(k) || { src: k, ms: 0 }; e.ms += sc.duration; by.set(k, e); }); });
    return { blocking, frames: perf.loaf.length, scripts: [...by.values()].sort((a, b) => b.ms - a.ms).slice(0, 8) };
  }
  function perfIssues() {
    const out = [], t = perf.lcp && perf.lcp.startTime, el = lcpEl();
    mainThread().scripts.filter(x => x.ms >= 150).slice(0, 4).forEach(x => out.push({ cat: 'performance', sev: x.ms >= 500 ? 'error' : 'warn', el: null, msg: `${fileName(x.src)} kept the main thread busy ${Math.round(x.ms)} ms while loading`, kind: 'heavy-script' }));
    if (t > 2500) out.push({ cat: 'performance', sev: t > 4000 ? 'error' : 'warn', el, msg: `Largest paint after ${(t / 1000).toFixed(1)} s (good: under 2.5 s)${el ? '' : ' — element no longer on the page'}`, tag: 'LCP ' + (t / 1000).toFixed(1) + 's', kind: 'lcp-slow' });
    if (el && el.tagName === 'IMG' && el.loading === 'lazy') out.push({ cat: 'performance', sev: 'error', el, msg: 'The largest image on screen has loading="lazy"', tag: 'lazy LCP', kind: 'lcp-lazy' });
    const cls = clsTotal();
    if (cls > 0.1) {
      const nodes = shiftNodes();
      nodes.forEach(([n, v]) => out.push({ cat: 'performance', sev: cls > 0.25 ? 'error' : 'warn', el: n, msg: `Moved while loading (${v.toFixed(3)} of page CLS ${cls.toFixed(2)})`, tag: 'shift', kind: 'cls' }));
      if (!nodes.length) out.push({ cat: 'performance', sev: 'warn', el: null, msg: `Page CLS ${cls.toFixed(2)} (good: under 0.1)`, kind: 'cls' });
    }
    return out;
  }

