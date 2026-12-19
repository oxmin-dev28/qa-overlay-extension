  // ---------- colour / contrast ----------
  const parseColor = s => {
    const m = /^rgba?\(([^)]+)\)$/.exec(s || '');
    if (!m) return null; // color(), oklch() etc. — unknown, skip rather than guess
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const blend = (top, bottom) => { const a = top[3]; return [0, 1, 2].map(i => top[i] * a + bottom[i] * (1 - a)).concat(1); };
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // Background behind el, or null when it can't be known (image, gradient, video, unknown colour format).
  // Webflow often puts the background on a separate absolutely-positioned layer next to the content,
  // or on ::before/::after — so siblings and pseudo-elements along the way are checked too.
  const MEDIA = 'img, video, picture, canvas, iframe, svg';
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  function opaqueLayer(e, r) {
    const cs = getComputedStyle(e);
    if (!/(absolute|fixed)/.test(cs.position) || !overlaps(e.getBoundingClientRect(), r)) return false;
    return e.matches(MEDIA) || !!e.querySelector(MEDIA) || cs.backgroundImage !== 'none' || (parseColor(cs.backgroundColor) || [0, 0, 0, 1])[3] > 0;
  }
  function bgOf(el) {
    const r = el.getBoundingClientRect();
    const layers = [];
    for (let e = el, child = null; e && e.nodeType === 1; child = e, e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      if (e.matches('video, picture, canvas')) return null;
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(e, pseudo);
        if (ps.content !== 'none' && (ps.backgroundImage !== 'none' || (parseColor(ps.backgroundColor) || [0, 0, 0, 1])[3] > 0)) return null;
      }
      if (child) for (const sib of e.children) if (sib !== child && !host.contains(sib) && opaqueLayer(sib, r)) return null;
      const c = parseColor(cs.backgroundColor);
      if (!c) return null;
      if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let out = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) out = blend(layers[i], out);
    return out;
  }

  // Visually hidden (sr-only / clipped) text is meant for screen readers — no contrast to check.
  function srOnly(el, cs) {
    const r = el.getBoundingClientRect();
    return r.width <= 2 || r.height <= 2 || (cs.clip && cs.clip !== 'auto') || /inset\(50%\)|circle\(0/.test(cs.clipPath || '');
  }

