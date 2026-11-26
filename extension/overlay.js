// QA Overlay — one-click accessibility and quality check for any page.
// Runs as a bookmarklet: click once to scan, click again (or Esc) to remove.
(() => {
  const ID = '__qa-overlay';
  const prev = document.getElementById(ID);
  if (prev) { prev.__qa ? prev.__qa.destroy() : prev.remove(); return; } // no __qa = started from another JS world (bookmarklet vs extension)

  // In the extension, axe-core is injected next to this file and chrome.runtime exists (zoom / font tools).
  const AXE = typeof axe !== 'undefined' && typeof axe.run === 'function';
  const EXT = typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id);

  // ---------- helpers ----------
  const vis = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const ariaHidden = el => !!el.closest('[aria-hidden="true"], [hidden], [inert]');
  const text = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const short = (s, n = 48) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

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

  // ---------- checks ----------
  const DEFAULT_TEXT = ['This is some text inside of a div block.', 'Button Text', 'Text Link', 'Heading', 'Heading 1', 'Heading 2', 'Heading 3', 'Paragraph', 'Field Label', 'Thank you! Your submission has been received!', 'Oops! Something went wrong while submitting the form.'];
  const PLACEHOLDER_SKIP = '.w-lightbox, .w-tab-link, [class*="w-slider-"], .w-nav-button, .w-dropdown-toggle, [role="button"], [role="tab"], [aria-controls], [data-w-tab]';

  let stats = { checked: 0, skipped: 0 };
  function scan() {
    stats = { checked: 0, skipped: 0 };
    const issues = [];
    const add = (cat, sev, el, msg, tag) => issues.push({ cat, sev, el, msg, tag });
    const mine = el => host.contains(el) || !!el.closest('[data-qa-ignore]'); // data-qa-ignore: opt an element out
    const all = [...document.body.querySelectorAll('*')].filter(el => !mine(el));

    // page level
    if (!AXE && !document.documentElement.lang) add('page', 'error', null, 'Missing <html lang>. Screen readers will guess the language.');
    if (!AXE && !document.title.trim()) add('page', 'error', null, 'Missing <title>.');
    const desc = document.querySelector('meta[name="description"]');
    if (!desc || !desc.content.trim()) add('page', 'warn', null, 'Missing meta description.');
    const ids = {};
    document.querySelectorAll('[id]').forEach(e => { if (!mine(e) && e.id) (ids[e.id] = ids[e.id] || []).push(e); });
    // axe dropped duplicate-id from its WCAG set, so this always runs
    Object.entries(ids).forEach(([id, els]) => { if (els.length > 1) add('page', 'warn', els[1], `Duplicate id "${short(id, 30)}" (${els.length}×).`, '#id×' + els.length); });

    // headings
    // empty headings have zero height, so they skip the size check but must still be rendered
    const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"][aria-level]')].filter(h => !mine(h) && !ariaHidden(h) && (vis(h) || (!text(h) && h.getClientRects().length && getComputedStyle(h).visibility !== 'hidden')));
    let last = 0, h1s = 0;
    hs.forEach(h => {
      const lvl = /^H\d$/.test(h.tagName) ? +h.tagName[1] : +h.getAttribute('aria-level');
      const t = text(h);
      let sev = 'info', msg = 'H' + lvl + ': ' + short(t || '(empty)');
      if (!t) { sev = 'error'; msg = `Empty H${lvl}.`; }
      else if (lvl === 1 && ++h1s > 1) { sev = 'warn'; msg = `Extra H1: "${short(t)}". Use one H1 per page.`; }
      else if (last && lvl > last + 1) { sev = 'warn'; msg = `H${last} → H${lvl}: skipped a level. "${short(t)}"`; }
      add('headings', sev, h, msg, 'H' + lvl);
      last = lvl;
    });
    if (!hs.some(h => h.tagName === 'H1' || h.getAttribute('aria-level') === '1')) add('headings', 'error', null, 'No H1 on the page.');

    // images
    document.querySelectorAll('img').forEach(img => {
      if (mine(img) || !vis(img) || ariaHidden(img)) return;
      if (!AXE && !img.hasAttribute('alt')) add('images', 'error', img, 'Image has no alt attribute. Add alt text, or alt="" if decorative.', 'alt?'); // empty alt inside a link is reported once, as a nameless link
      const w = img.getBoundingClientRect().width, nw = img.naturalWidth;
      if (nw && w && nw > w * 2.5 && nw - w * 2 > 400) {
        const size = (performance.getEntriesByName(img.currentSrc || img.src)[0] || {}).encodedBodySize;
        add('images', 'warn', img, `Oversized: ${nw}px file shown at ${Math.round(w)}px${size ? ` (${Math.round(size / 1024)} KB)` : ''}. Resize to ~${Math.round(w * 2)}px.`, nw + '→' + Math.round(w));
      }
    });

    // links & buttons
    document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]').forEach(el => {
      if (mine(el) || !vis(el) || ariaHidden(el)) return;
      if (!AXE && !accName(el)) add('links', 'error', el, `${el.tagName === 'A' ? 'Link' : 'Button'} has no accessible name (no text, aria-label or alt).`, 'no name');
      if (el.tagName === 'A' && !el.matches(PLACEHOLDER_SKIP)) {
        const href = el.getAttribute('href');
        if (href === null || href === '' || href === '#' || /^javascript:/i.test(href)) add('links', 'warn', el, `Link goes nowhere (href="${short(href ?? '', 24)}"): "${short(accName(el) || '…')}". Add the URL, or make it a <button> if it only triggers something.`, href === '#' ? '#' : 'href?');
      }
    });

    // forms
    document.querySelectorAll('input, select, textarea').forEach(f => {
      if (mine(f) || !vis(f) || /^(hidden|submit|button|reset|image)$/i.test(f.type)) return;
      const labelled = (f.id && document.querySelector(`label[for="${CSS.escape(f.id)}"]`)) || f.closest('label') || f.getAttribute('aria-label') || f.getAttribute('aria-labelledby') || f.getAttribute('title');
      // axe accepts a placeholder as a name; a vanishing hint isn't a label, so that case stays ours
      if (!labelled && (!AXE || f.placeholder)) add('forms', 'error', f, f.placeholder ? `Field has only a placeholder ("${short(f.placeholder, 30)}"), no label.` : 'Form field has no label.', 'label?');
    });

    // text: contrast + leftover default copy
    all.forEach(el => {
      const own = ownText(el);
      if (!own || /^(SCRIPT|STYLE|NOSCRIPT|SVG|TEMPLATE|OPTION)$/i.test(el.tagName) || !vis(el) || ariaHidden(el)) return;
      if (DEFAULT_TEXT.includes(own) || /^lorem ipsum/i.test(own)) add('content', 'warn', el, `Leftover placeholder text: "${short(own)}".`, 'default');
      if (AXE) return; // axe does contrast with its own (stricter) background detection
      const cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) === 0 || srOnly(el, cs)) return;
      let fg = parseColor(cs.color), bg = bgOf(el);
      if (!fg || !bg) { stats.skipped++; return; }
      stats.checked++;
      if (fg[3] < 1) fg = blend(fg, bg);
      const r = ratio(fg, bg), size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
      const need = large ? 3 : 4.5;
      if (r < need) add('contrast', 'error', el, `Contrast ${r.toFixed(2)}:1, needs ${need}:1. "${short(own, 36)}"`, r.toFixed(1) + ':1');
    });

    // horizontal overflow — only when the page really scrolls sideways
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) {
      const hit = [];
      all.forEach(el => {
        if (!vis(el) || hit.some(h => h.contains(el))) return;
        const r = el.getBoundingClientRect();
        if (r.right <= vw + 1 && r.left >= -1) return;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return; // clipped by a parent, not the culprit
        }
        if (getComputedStyle(el).position === 'fixed') return; // off-canvas menus etc.
        hit.push(el);
        add('overflow', 'error', el, `Sticks out of the viewport by ${Math.round(Math.max(r.right - vw, -r.left))}px and causes sideways scroll.`, '↔ ' + Math.round(Math.max(r.right - vw, -r.left)) + 'px');
      });
    }
    return issues;
  }

  // Full WCAG 2.2 A/AA rule set from axe-core (extension only). Overlapping basic checks are skipped above.
  async function runAxe() {
    const res = await axe.run({ exclude: [['#' + ID], ['[data-qa-ignore]']] }, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations'], elementRef: true,
    });
    const out = [];
    res.violations.forEach(v => v.nodes.forEach(n => {
      const why = (n.failureSummary || '').replace(/^Fix (any|all) of the following:\s*/i, '').split('\n')[0].trim();
      out.push({ cat: 'wcag', sev: /critical|serious/.test(n.impact || v.impact || '') ? 'error' : 'warn', el: n.element && n.element.isConnected ? n.element : null,
        msg: v.help + (why ? ' — ' + why : ''), tag: v.id, link: v.helpUrl });
    }));
    return out;
  }

  // ---------- UI ----------
  const CATS = [
    ['wcag', 'WCAG A/AA (axe)'], ['headings', 'Headings'], ['images', 'Images'], ['links', 'Links & buttons'], ['contrast', 'Contrast'],
    ['forms', 'Forms'], ['overflow', 'Overflow'], ['content', 'Leftover text'], ['page', 'Page'],
  ];
  const host = document.createElement('div');
  host.id = ID;
  host.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647'; // all:initial first, or it wipes the rest
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{all:initial}
*{box-sizing:border-box;margin:0}
.layer{position:absolute;top:0;left:0;pointer-events:none}
.m{position:absolute;border:2px solid var(--c);border-radius:3px;box-shadow:0 0 0 1px rgb(0 0 0 / .35)}
.m.info{border-width:1px;border-style:dashed;box-shadow:none}
.m.off{display:none}
.m.flash{animation:flash 1.2s ease-out}
@keyframes flash{0%,40%{box-shadow:0 0 0 6px var(--c),0 0 0 1px rgb(0 0 0 / .35)}100%{box-shadow:0 0 0 1px rgb(0 0 0 / .35)}}
.t{zoom:var(--z,1);position:absolute;left:-2px;top:-20px;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;padding:4px 5px;border-radius:4px;background:var(--c);color:#0b0b0a;white-space:nowrap;letter-spacing:.02em}
.m.low .t{top:auto;bottom:-20px}
.error{--c:#ff5b4f}.warn{--c:#ffb020}.info{--c:#d7ff3d}
.p{zoom:var(--z,1);position:fixed;top:12px;right:12px;width:min(360px,calc(100vw - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:#0b0b0a;color:#f3f2ec;border:1px solid #2a2a27;border-radius:14px;box-shadow:0 20px 60px rgb(0 0 0 / .45);font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,system-ui,sans-serif;pointer-events:auto;overflow:hidden}
.p.min .body{display:none}
.hd{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 14px;border-bottom:1px solid #2a2a27}
.p.min .hd{border-bottom:0}
.dot{width:8px;height:8px;border-radius:50%;background:#d7ff3d;flex:none}
.ttl{font-weight:700;letter-spacing:-.01em;flex:1}
.ttl small{display:block;font:500 10px/1.3 ui-monospace,Menlo,monospace;color:#8b8a83;letter-spacing:.08em;text-transform:uppercase;margin-top:2px}
button{font:inherit;color:inherit;cursor:pointer;background:none;border:1px solid #2a2a27;border-radius:8px;padding:6px 9px}
button:hover{border-color:#8b8a83}
button:focus-visible{outline:2px solid #d7ff3d;outline-offset:2px}
.tools{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px 10px;border-bottom:1px solid #2a2a27}
.tools button{font-size:12px;padding:7px 4px}
.tools button[aria-pressed=true]{background:#d7ff3d;color:#0b0b0a;border-color:#d7ff3d;font-weight:700}
.tools button.ext-only{opacity:.45}
.busy{font:500 11px/1.3 ui-monospace,Menlo,monospace;color:#d7ff3d;padding:8px 14px;border-bottom:1px solid #2a2a27}
.busy:empty{display:none}
.mode{font:500 11px/1.4 -apple-system,system-ui,sans-serif;color:#8b8a83;padding:8px 14px;border-bottom:1px solid #2a2a27}
.mode:empty{display:none}
.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:#2a2a27;border-bottom:1px solid #2a2a27}
.sum div{background:#0b0b0a;padding:10px 14px}
.sum b{display:block;font-size:22px;line-height:1;letter-spacing:-.03em}
.sum span{font:500 10px/1 ui-monospace,Menlo,monospace;color:#8b8a83;letter-spacing:.08em;text-transform:uppercase}
.sum .e b{color:#ff5b4f}.sum .w b{color:#ffb020}.sum .ok b{color:#d7ff3d}
.body{display:flex;flex-direction:column;min-height:0}
.cats{padding:6px;border-bottom:1px solid #2a2a27;display:grid;gap:2px}
.cat{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;border:0;text-align:left;width:100%}
.cat:hover,.cat[aria-pressed=true]{background:#1a1a18}
.cat input{accent-color:#d7ff3d;margin:0;width:14px;height:14px}
.cat .n{flex:1}
.pill{font:600 11px/1 ui-monospace,Menlo,monospace;padding:3px 6px;border-radius:99px;background:#1a1a18;color:#8b8a83}
.pill.error{background:#ff5b4f;color:#0b0b0a}.pill.warn{background:#ffb020;color:#0b0b0a}.pill.zero{background:none;color:#4a4a45}
.list{overflow:auto;padding:4px 6px;flex:1;min-height:0}
.it{display:grid;grid-template-columns:8px 1fr;gap:9px;width:100%;text-align:left;border:0;border-radius:8px;padding:8px}
.it:hover{background:#1a1a18}
.it i{width:8px;height:8px;border-radius:50%;background:var(--c);margin-top:5px}
.it small{display:block;color:#8b8a83;font:11px/1.3 ui-monospace,Menlo,monospace;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.empty{color:#8b8a83;padding:14px 8px}
.ft{display:flex;gap:6px;padding:10px 12px;border-top:1px solid #2a2a27}
.ft button{flex:1}
.ft .pri{background:#d7ff3d;color:#0b0b0a;border-color:#d7ff3d;font-weight:700}
.toast{zoom:var(--z,1);max-width:min(340px,calc(100vw - 32px));line-height:1.35;position:fixed;bottom:16px;right:16px;background:#d7ff3d;color:#0b0b0a;font:600 12px/1 -apple-system,system-ui,sans-serif;padding:10px 12px;border-radius:99px;pointer-events:none;opacity:0;transition:opacity .2s}
.toast.on{opacity:1}
@media (prefers-reduced-motion:reduce){.m.flash{animation:none}}
</style>
<div class="layer" id="layer"></div>
<section class="p" role="dialog" aria-label="QA Overlay">
  <div class="hd"><span class="dot" aria-hidden="true"></span><div class="ttl">QA Overlay<small id="url"></small></div>
    <button id="min" aria-label="Collapse" title="Collapse">–</button><button id="x" aria-label="Close" title="Close (Esc)">✕</button></div>
  <div class="body">
    <div class="tools">
      <button id="zoom" aria-pressed="false" title="Real browser zoom on this tab, then a rescan. Sideways scroll at 400% fails WCAG 1.4.10 Reflow.">Zoom 400%</button>
      <button id="big" aria-pressed="false" title="Chrome's 'Large' font size (20px). Applies to the whole browser while on; resets when you turn it off or leave the page.">Large text</button>
      <button id="spacing" aria-pressed="false" title="WCAG 1.4.12 text spacing: line-height 1.5, letter 0.12em, word 0.16em, paragraphs 2em">Text spacing</button>
    </div>
    <p class="busy" id="busy" role="status"></p>
    <p class="mode" id="mode"></p>
    <div class="sum"><div class="e"><b id="ne">0</b><span>Errors</span></div><div class="w"><b id="nw">0</b><span>Warnings</span></div><div class="ok"><b id="nh">0</b><span>Headings</span></div></div>
    <div class="cats" id="cats"></div>
    <div class="list" id="list"></div>
    <div class="ft"><button id="rescan">Rescan</button><button id="copy" class="pri">Copy report</button></div>
  </div>
</section>
<div class="toast" id="toast" role="status"></div>`;
  document.documentElement.appendChild(host);

  const $ = id => root.getElementById(id);
  const shown = Object.fromEntries(CATS.map(([k]) => [k, true]));
  let issues = [], active = null, timer;

  function render() {
    const layer = $('layer');
    layer.replaceChildren();
    const sx = scrollX, sy = scrollY;
    issues.forEach(is => {
      if (!is.el || !is.el.isConnected) return;
      const r = is.el.getBoundingClientRect();
      if (r.width < 1 && r.height < 1) return;
      const m = document.createElement('div');
      m.className = 'm ' + is.sev + (shown[is.cat] ? '' : ' off') + (r.top + sy < 24 ? ' low' : '');
      m.style.cssText = `left:${r.left + sx}px;top:${r.top + sy}px;width:${Math.max(r.width, 4)}px;height:${Math.max(r.height, 4)}px`;
      if (is.tag) { const t = document.createElement('span'); t.className = 't'; t.textContent = is.tag; m.append(t); }
      is.m = m;
      layer.append(m);
    });
    const real = issues.filter(i => i.sev !== 'info');
    $('ne').textContent = real.filter(i => i.sev === 'error').length;
    $('nw').textContent = real.filter(i => i.sev === 'warn').length;
    $('nh').textContent = issues.filter(i => i.cat === 'headings' && i.el).length;
    $('url').textContent = location.host + location.pathname;

    const cats = $('cats');
    cats.replaceChildren();
    CATS.forEach(([k, label]) => {
      const list = issues.filter(i => i.cat === k);
      const bad = list.filter(i => i.sev !== 'info');
      const worst = bad.some(i => i.sev === 'error') ? 'error' : bad.length ? 'warn' : 'zero';
      const b = document.createElement('div');
      b.className = 'cat'; b.setAttribute('role', 'button'); b.tabIndex = 0; b.setAttribute('aria-pressed', String(active === k));
      b.innerHTML = '<input type="checkbox" aria-label="Show markers"><span class="n"></span><span class="pill"></span>';
      const cb = b.querySelector('input'); cb.checked = shown[k];
      cb.onclick = e => { e.stopPropagation(); shown[k] = cb.checked; issues.forEach(i => i.cat === k && i.m && i.m.classList.toggle('off', !cb.checked)); };
      b.querySelector('.n').textContent = label;
      const pill = b.querySelector('.pill'); pill.className = 'pill ' + worst; pill.textContent = k === 'headings' && !bad.length ? list.length : bad.length;
      const pick = () => { active = active === k ? null : k; render(); };
      b.onclick = pick; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      cats.append(b);
    });

    const box = $('list');
    box.replaceChildren();
    const rows = issues.filter(i => (active ? i.cat === active : i.sev !== 'info'));
    rows.sort((a, b) => ({ error: 0, warn: 1, info: 2 })[a.sev] - ({ error: 0, warn: 1, info: 2 })[b.sev]);
    if (!rows.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = active ? 'Nothing here.' : 'No problems found. Nice.'; box.append(p); }
    rows.forEach(is => {
      const b = document.createElement('button');
      b.className = 'it ' + is.sev;
      b.innerHTML = '<i></i><span><span class="msg"></span><small></small></span>';
      b.querySelector('.msg').textContent = is.msg;
      b.querySelector('small').textContent = (is.cat === 'wcag' ? is.tag + ' · ' : '') + (is.el ? selector(is.el) : 'page');
      b.onclick = () => focusIssue(is);
      box.append(b);
    });
  }

  function focusIssue(is) {
    if (!is.el) return;
    is.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setTimeout(() => { render(); if (is.m) { is.m.classList.remove('off'); is.m.classList.add('flash'); } }, 450);
  }

  function report() {
    const real = issues.filter(i => i.sev !== 'info');
    const lines = [`QA report: ${location.href}`, `${new Date().toISOString().slice(0, 10)} · ${real.filter(i => i.sev === 'error').length} errors, ${real.filter(i => i.sev === 'warn').length} warnings`, ''];
    CATS.forEach(([k, label]) => {
      const list = real.filter(i => i.cat === k);
      if (!list.length) return;
      lines.push(`## ${label} (${list.length})`);
      list.forEach(i => lines.push(`- [${i.sev}] ${i.msg}${i.el ? `  \`${selector(i.el)}\`` : ''}${i.link ? `  ${i.link}` : ''}`));
      lines.push('');
    });
    return lines.join('\n');
  }

  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1600); }

  async function copy() {
    const t = report();
    try { await navigator.clipboard.writeText(t); }
    catch { const ta = document.createElement('textarea'); ta.value = t; root.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast('Report copied');
  }

  let axeBusy = false;
  const run = async () => {
    issues = scan(); render();
    if (!AXE || axeBusy) return;
    axeBusy = true; $('busy').textContent = 'Running WCAG checks (axe)…';
    try { const a = await runAxe(); if (host.isConnected) { issues = issues.concat(a); render(); } }
    catch (e) { toast('axe failed: ' + e.message); }
    axeBusy = false; $('busy').textContent = '';
  };

  // ---------- tools: zoom 400%, large text, text spacing ----------
  const tools = { zoom: false, big: false, spacing: false };
  const ask = msg => chrome.runtime.sendMessage(msg).then(r => { if (r && r.error) throw new Error(r.error); return r || {}; }, e => {
    // the page script is newer than the background worker: Chrome only reloads the worker when the extension is reloaded
    if (/Receiving end does not exist|context invalidated/i.test(e.message)) throw new Error('reload the extension (chrome://extensions → ↻), then reopen the overlay');
    throw e;
  });
  const later = () => setTimeout(run, 700); // let layout settle, then rescan (overflow at 320px = reflow failures)
  function press(id, on) { tools[id] = on; $(id).setAttribute('aria-pressed', String(on)); }
  async function toggleZoom() {
    const on = !tools.zoom;
    try { const r = await ask({ type: 'zoom', on }); press('zoom', on); host.style.setProperty('--z', String(1 / (r.factor || 1))); toast(on ? 'Zoom 400% — rescanning' : 'Zoom reset'); later(); }
    catch (e) { toast('Zoom failed: ' + e.message); }
  }
  async function toggleBig() {
    const on = !tools.big;
    try { await ask({ type: 'font', on }); press('big', on); toast(on ? 'Large text on (whole browser)' : 'Text size reset'); later(); }
    catch (e) { toast('Text size failed: ' + e.message); }
  }
  const SPACING_ID = '__qa-overlay-spacing';
  function toggleSpacing() {
    const on = !tools.spacing;
    const old = document.getElementById(SPACING_ID);
    if (old) old.remove();
    if (on) {
      const st = document.createElement('style'); st.id = SPACING_ID;
      st.textContent = `*:not(#${ID}){line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p:not(#${ID}){margin-bottom:2em!important}`;
      document.head.append(st);
    }
    press('spacing', on); toast(on ? 'Text spacing on — look for clipped or overlapping text' : 'Text spacing off'); later();
  }
  const reflow = () => { clearTimeout(timer); timer = setTimeout(render, 200); };
  const onKey = e => { if (e.key === 'Escape') destroy(); };
  const ro = new ResizeObserver(reflow);

  function destroy() {
    if (tools.zoom) ask({ type: 'zoom', on: false }).catch(() => {});
    if (tools.big) ask({ type: 'font', on: false }).catch(() => {});
    const sp = document.getElementById(SPACING_ID); if (sp) sp.remove();
    ro.disconnect();
    removeEventListener('resize', reflow);
    removeEventListener('keydown', onKey, true);
    host.remove();
  }

  $('x').onclick = destroy;
  $('min').onclick = () => { const p = root.querySelector('.p'); const on = p.classList.toggle('min'); $('min').textContent = on ? '+' : '–'; $('min').setAttribute('aria-label', on ? 'Expand' : 'Collapse'); };
  $('spacing').onclick = toggleSpacing;
  if (EXT) { $('zoom').onclick = toggleZoom; $('big').onclick = toggleBig; }
  else {
    // not `disabled`: a dead grey button explains nothing — clicking it says what to do instead
    for (const id of ['zoom', 'big']) { $(id).classList.add('ext-only'); $(id).setAttribute('aria-disabled', 'true'); $(id).onclick = () => toast('Needs the extension: click the QA Overlay icon in the toolbar (or Alt+Shift+Q) instead of the bookmark'); }
    $('mode').textContent = 'Bookmarklet: basic checks. The Chrome extension adds the full WCAG rule set (axe), Zoom 400% and Large text.';
  }
  $('rescan').onclick = () => { run(); toast('Rescanned'); };
  $('copy').onclick = copy;
  addEventListener('resize', reflow);
  addEventListener('keydown', onKey, true);
  ro.observe(document.body);
  host.__qa = { destroy, scan, report, stats: () => stats };
  run();
  if (innerWidth < 600) $('min').click(); // on phones the panel would cover the page — start collapsed, markers stay visible
})();
