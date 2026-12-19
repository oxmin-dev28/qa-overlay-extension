  // ---------- helpers ----------
  const vis = el => {
    // closed <details>: the body is hidden (often via ::details-content, which isn't a DOM ancestor), only <summary> shows
    const d = el.closest('details:not([open])'); if (d && !el.closest('summary') && el !== d) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const effOpacity = el => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (+cs.opacity < 0.05 || cs.visibility === 'hidden') return false; } return true; };
  const ariaHidden = el => !!el.closest('[aria-hidden="true"], [hidden], [inert]');
  const dec = t => { try { return decodeURIComponent(t); } catch (e) { return t; } }; // "50%off.jpg" isn't valid escaping
  const text = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const short = (s, n = 48) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const kb = b => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB');
  // the letter a key stands for: the typed Latin letter, or the key's QWERTY position on other layouts (Cyrillic, Greek…)
  const letter = e => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) && !/^[\x20-\x7e]$/.test(e.key) ? e.code.slice(3).toLowerCase() : '');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function selector(el) {
    const parts = [];
    for (let e = el, i = 0; e && e.nodeType === 1 && i < 3; e = e.parentElement, i++) {
      if (e.id && !/\s/.test(e.id)) { parts.unshift('#' + CSS.escape(e.id)); break; }
      const cls = [...e.classList].filter(c => !/^w-(mod|node)-/.test(c)).slice(0, 2).map(c => '.' + CSS.escape(c)).join('');
      parts.unshift(e.tagName.toLowerCase() + cls);
      if (e === document.body) break;
    }
    return parts.join(' > ');
  }

  function accName(el) {
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(text).join(' ').trim(); if (t) return t; }
    const al = (el.getAttribute('aria-label') || '').trim(); if (al) return al;
    if (el.tagName === 'IMG') return (el.getAttribute('alt') || '').trim();
    if (el.tagName === 'INPUT' && /^(submit|button|reset)$/i.test(el.type)) return (el.value || '').trim();
    const t = text(el); if (t) return t;
    const alts = [...el.querySelectorAll('img[alt], [aria-label]')].map(x => (x.getAttribute('alt') || x.getAttribute('aria-label') || '').trim()).join(' ').trim();
    if (alts) return alts;
    const svgTitle = el.querySelector('svg title'); if (svgTitle && svgTitle.textContent.trim()) return svgTitle.textContent.trim();
    return (el.getAttribute('title') || '').trim();
  }

