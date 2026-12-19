  // ---------- vision simulation (this page only) ----------
  const VISION_ID = '__qa-overlay-vision';
  const MATRIX = { protan: '0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0', deutan: '0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0', tritan: '0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0.475 0.525 0 0 0 0 0 1 0' };
  let vision = '';
  function setVision(v) {
    vision = v;
    const old = document.getElementById(VISION_ID); if (old) old.remove();
    if (v) {
      // filter goes on <body>: the overlay lives on <html>, so the panel itself stays readable
      const w = document.createElement('div'); w.id = VISION_ID; w.setAttribute('aria-hidden', 'true');
      w.innerHTML = (MATRIX[v] ? `<svg width="0" height="0" style="position:absolute"><filter id="qa-vf" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="${MATRIX[v]}"/></filter></svg>` : '') + `<style>body{filter:${MATRIX[v] ? 'url(#qa-vf)' : v === 'gray' ? 'grayscale(1)' : 'blur(1.6px)'}!important}</style>`;
      document.documentElement.append(w);
    }
    $('vision').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    renderHeader();
  }

