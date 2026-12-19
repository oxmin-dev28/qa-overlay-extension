  // ---------- ignore list (per site, extension storage) ----------
  const IGN_KEY = 'qa-ignore:' + location.host;
  let ignore = []; // { k: kind, s?: selector } — no s = the whole type on this site
  const ignLoad = EXT && chrome.storage ? chrome.storage.local.get(IGN_KEY).then(r => { ignore = r[IGN_KEY] || []; }, () => {}) : Promise.resolve();
  const where = i => (i.el ? selector(i.el) : i.msg); // page-level issues: the message is the identity (sitemap URL, robots rule…)
  const ignored = i => i.sev !== 'info' && ignore.some(x => x.k === i.kind && (!x.s || x.s === where(i)));
  const unignored = list => list.filter(i => !ignored(i));
  const saveIgnore = () => (EXT && chrome.storage ? chrome.storage.local.set({ [IGN_KEY]: ignore }).catch(() => {}) : null);

  const TRACKERS = [['Google Analytics', /google-analytics\.com\/(g\/)?collect|analytics\.google\.com\/g\/collect|googletagmanager\.com\/gtag\/js/], ['Google Ads', /googleads\.g\.doubleclick\.net|googleadservices\.com|google\.com\/pagead/],
    ['Meta Pixel', /connect\.facebook\.net\/.*fbevents|facebook\.com\/tr[/?]/], ['Hotjar', /static\.hotjar\.com|script\.hotjar\.com/], ['Microsoft Clarity', /clarity\.ms\//], ['LinkedIn Insight', /snap\.licdn\.com|px\.ads\.linkedin\.com/], ['TikTok Pixel', /analytics\.tiktok\.com/]];
  const CMP_SRC = /cookiebot|onetrust|cookielaw|osano|termly|cookieyes|iubenda|usercentrics|complianz|cookie-script|cookiefirst|didomi|axeptio|@finsweet\/cookie-consent|finsweet.*consent/i;
  const CMP = '#CybotCookiebotDialog, #onetrust-banner-sdk, [fs-cc="banner"], [fs-consent-element="banner"], .osano-cm-dialog, .cky-consent-container, #iubenda-cs-banner, .cmplz-cookiebanner, #cookie-law-info-bar, .cc-window, #cookiescript_injected, #axeptio_overlay, #didomi-notice';
  function consentBanner() { // known consent tools first, then any fixed/sticky box that talks about cookies and has a button
    const known = [...document.querySelectorAll(CMP)].find(e => vis(e) && effOpacity(e)); if (known) return known;
    return [...document.body.querySelectorAll('div, section, aside, dialog')].find(e => !mine(e) && /fixed|sticky/.test(getComputedStyle(e).position) && vis(e) && effOpacity(e) && /cookie|consent|gdpr/i.test(text(e).slice(0, 600)) && e.querySelector('button, a, [role="button"]')) || null;
  }

  let stats = { checked: 0, skipped: 0 };
  function scan() {
    stats = { checked: 0, skipped: 0 };
    const issues = [];
    const add = (cat, sev, el, msg, tag, kind) => issues.push({ cat, sev, el, msg, tag, kind });
    const all = [...document.body.querySelectorAll('*')].filter(el => !mine(el));

    // page level
    if (!AXE && !document.documentElement.lang) add('page', 'error', null, 'Missing <html lang>.', null, 'lang');
    if (!AXE && !document.title.trim()) add('page', 'error', null, 'Missing <title>.', null, 'title');
    const desc = document.querySelector('meta[name="description"]');
    if (!desc || !desc.content.trim()) add('page', 'warn', null, 'Missing meta description.', null, 'meta-desc');
    const ids = {};
    document.querySelectorAll('[id]').forEach(e => { if (!mine(e) && e.id) (ids[e.id] = ids[e.id] || []).push(e); });
    // axe dropped duplicate-id from its WCAG set, so this always runs
    Object.entries(ids).forEach(([id, els]) => { if (els.length > 1) add('page', 'warn', els[1], `id "${short(id, 30)}" is used ${els.length}×.`, '#id×' + els.length, 'dup-id'); });

    // headings (info items = the outline; empty headings have zero height, so they skip the size check)
    const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"][aria-level]')].filter(h => !mine(h) && !ariaHidden(h) && (vis(h) || (!text(h) && h.getClientRects().length && getComputedStyle(h).visibility !== 'hidden')));
    let last = 0, h1s = 0;
    hs.forEach(h => {
      const lvl = /^H\d$/.test(h.tagName) ? +h.tagName[1] : +h.getAttribute('aria-level');
      const t = text(h);
      if (!t) add('headings', 'error', h, `Empty H${lvl}.`, 'H' + lvl, 'heading-empty');
      else if (lvl === 1 && ++h1s > 1) add('headings', 'warn', h, `Extra H1: "${short(t)}"`, 'H1', 'h1-extra');
      else if (last && lvl > last + 1) add('headings', 'warn', h, `H${last} → H${lvl}: "${short(t)}"`, 'H' + lvl, 'heading-skip');
      add('headings', 'info', h, short(t || '(empty)', 70), 'H' + lvl, 'outline').lvl = lvl;
      last = lvl;
    });
    issues.forEach(i => { if (i.kind === 'outline') i.lvl = +i.tag.slice(1); });
    if (!hs.some(h => h.tagName === 'H1' || h.getAttribute('aria-level') === '1')) add('headings', 'error', null, 'No H1 on the page.', null, 'h1-missing');

    // images
    document.querySelectorAll('img').forEach(img => {
      if (mine(img) || !vis(img) || ariaHidden(img)) return;
      // empty alt inside a link is reported once, as a nameless link
      const file = /^data:/.test(img.currentSrc || img.src) ? 'inline image' : short(dec((img.currentSrc || img.src).split('/').pop().split('?')[0]), 40);
      if (!AXE && !img.hasAttribute('alt')) add('images', 'error', img, `No alt: ${file}`, 'alt?', 'img-alt');
      const w = img.getBoundingClientRect().width, nw = img.naturalWidth;
      const ics = getComputedStyle(img);
      if (!img.hasAttribute('width') && !img.hasAttribute('height') && ics.aspectRatio === 'auto' && !/absolute|fixed/.test(ics.position) && ics.objectFit === 'fill' && !img.style.height && !img.style.aspectRatio) add('images', 'warn', img, `No width/height or aspect-ratio: ${file}`, 'size?', 'img-no-size');
      if (!img.srcset && !img.closest('picture') && nw >= 1000 && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(img.currentSrc || img.src)) add('images', 'warn', img, `${nw}px file, no srcset: ${file}`, 'srcset?', 'img-no-srcset');
      if (nw && w && nw > w * 2.5 && nw - w * 2 > 400) {
        const size = (performance.getEntriesByName(img.currentSrc || img.src)[0] || {}).encodedBodySize;
        add('images', 'warn', img, `${nw}px file shown at ${Math.round(w)}px${size ? ` · ${kb(size)}` : ''} → resize to ~${Math.round(w * 2)}px`, nw + '→' + Math.round(w), 'img-oversized');
      }
    });

    // links & buttons
    document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]').forEach(el => {
      if (mine(el) || !vis(el) || ariaHidden(el)) return;
      if (!AXE && !accName(el)) add('links', 'error', el, `${el.tagName === 'A' ? 'Link' : 'Button'} with no text or aria-label`, 'no name', 'name');
      if (el.tagName === 'A' && !el.matches(PLACEHOLDER_SKIP)) {
        const href = el.getAttribute('href');
        if (href === null || href === '' || href === '#' || /^javascript:/i.test(href)) add('links', 'warn', el, `href="${short(href ?? '', 24)}" · "${short(accName(el) || '…', 36)}"`, href === '#' ? '#' : 'href?', 'link-dead');
      }
    });

    // forms — axe accepts a placeholder as a name; a vanishing hint isn't a label, so that case stays ours
    document.querySelectorAll('input, select, textarea').forEach(f => {
      if (mine(f) || !vis(f) || /^(hidden|submit|button|reset|image)$/i.test(f.type)) return;
      const labelled = (f.id && document.querySelector(`label[for="${CSS.escape(f.id)}"]`)) || f.closest('label') || f.getAttribute('aria-label') || f.getAttribute('aria-labelledby') || f.getAttribute('title');
      if (!labelled && (!AXE || f.placeholder)) add('forms', 'error', f, f.placeholder ? `Only a placeholder: "${short(f.placeholder, 30)}"` : 'Field with no label', 'label?', 'label');
    });

    // text: contrast + leftover default copy
    all.forEach(el => {
      const own = ownText(el);
      if (!own || /^(SCRIPT|STYLE|NOSCRIPT|SVG|TEMPLATE|OPTION)$/i.test(el.tagName) || !vis(el) || ariaHidden(el)) return;
      if (DEFAULT_TEXT.includes(own) || /^lorem ipsum/i.test(own)) add('content', 'warn', el, `"${short(own)}"`, 'default', 'leftover');
      if (AXE) return; // axe does contrast with its own (stricter) background detection
      const cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) === 0 || srOnly(el, cs)) return;
      let fg = parseColor(cs.color), bg = bgOf(el);
      if (!fg || !bg) { stats.skipped++; return; }
      stats.checked++;
      if (fg[3] < 1) fg = blend(fg, bg);
      const r = ratio(fg, bg), size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
      const need = large ? 3 : 4.5;
      if (r < need) add('contrast', 'error', el, `${r.toFixed(2)}:1, needs ${need}:1 · "${short(own, 32)}"`, r.toFixed(1) + ':1', 'contrast');
    });

    // layout: clipped text, text spilling out, overlapping text/controls, small tap targets
    const textEls = [];
    all.forEach(el => {
      if (!ownText(el) || /^(SCRIPT|STYLE|NOSCRIPT|SVG|TEMPLATE|OPTION|SELECT|TEXTAREA)$/i.test(el.tagName) || !vis(el) || ariaHidden(el)) return;
      const cs = getComputedStyle(el);
      if (srOnly(el, cs) || cs.display === 'inline') return; // inline boxes have no own width to overflow
      const overX = el.scrollWidth - el.clientWidth, overY = el.scrollHeight - el.clientHeight;
      const clips = /(hidden|clip)/.test(cs.overflowX + cs.overflowY) || cs.textOverflow === 'ellipsis';
      if (clips && (overX > 2 || overY > 3) && effOpacity(el)) add('layout', 'warn', el, `Cut off by ${overX > 2 ? overX + 'px wide' : overY + 'px tall'} · "${short(ownText(el), 32)}"`, 'clipped', 'text-clipped');
      else if (!clips && overX > 4 && cs.whiteSpace !== 'normal' && effOpacity(el)) add('layout', 'warn', el, `Text ${overX}px wider than its box · "${short(ownText(el), 32)}"`, 'spills', 'text-spill');
      textEls.push(el);
    });
    // overlap: only leaf text blocks and controls that are really visible; ancestors/descendants and slides are excluded
    const ctl = [...document.querySelectorAll('a, button, input, select, textarea, [role="button"]')].filter(el => !mine(el) && vis(el) && !ariaHidden(el));
    const cand = [...new Set(textEls.filter(el => !textEls.some(o => o !== el && el.contains(o))).concat(ctl))]
      .filter(el => !el.closest('.w-slide, .w-slider-mask, [role="tabpanel"][aria-hidden], .w-dropdown-list, .w-nav-overlay') && effOpacity(el));
    // the part of an element you can actually see: clipped by every overflow:hidden/clip/auto ancestor (collapsed FAQs, sliders)
    const seen = el => {
      const r = el.getBoundingClientRect(); let L = r.left, T = r.top, R = r.right, B = r.bottom;
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const q = e.getBoundingClientRect(); L = Math.max(L, q.left); T = Math.max(T, q.top); R = Math.min(R, q.right); B = Math.min(B, q.bottom);
        if (R - L < 2 || B - T < 2) return null;
      }
      return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
    };
    const boxes = cand.map(el => ({ el, r: seen(el) })).filter(b => b.r);
    // Overlap on purpose = something positioned or transformed between the two and their common ancestor
    // (text swappers, marquees, cookie banners, sticky headers, decorative layers). Real bugs come from normal flow.
    const layered = (x, y) => {
      let common = x.parentElement; while (common && !common.contains(y)) common = common.parentElement;
      for (const start of [x, y]) for (let e = start; e && e !== common; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.position !== 'static' && cs.position !== 'relative' || cs.transform !== 'none' || cs.float !== 'none') return true;
      }
      return false;
    };
    const reported = new Set();
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (reported.has(a.el) || reported.has(b.el) || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w < 4 || h < 4) continue;
      const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if (w * h < small * 0.15) continue; // a sliver of overlap is usually line-height or focus outlines
      if (layered(a.el, b.el)) continue;
      reported.add(b.el);
      add('layout', 'warn', b.el, `Overlaps "${short(text(a.el) || a.el.tagName.toLowerCase(), 28)}"`, 'overlap', 'overlap');
    }
    if (!AXE) ctl.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width >= 24 || r.height >= 24 || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio)$/i.test(el.type)) return; // icon-sized in both directions; a 19px-tall text link is fine
      if (el.tagName === 'A' && el.closest('p, li, td, .w-richtext') && getComputedStyle(el).display === 'inline') return; // links inside running text are exempt
      if (/^(checkbox|radio)$/i.test(el.type) && el.closest('label')) return; // the label is the target
      add('layout', 'warn', el, `${Math.round(r.width)}×${Math.round(r.height)}px · "${short(accName(el) || el.tagName.toLowerCase(), 28)}"`, Math.round(r.width) + '×' + Math.round(r.height), 'target-small');
    });

    // motion: with Reduced motion emulated, CSS animations / transitions that keep running ignore the setting
    if (motionTest && document.getAnimations) {
      const seenT = new Set();
      document.getAnimations().forEach(a => {
        const t = a.effect && a.effect.target;
        if (!t || t.nodeType !== 1 || mine(t) || seenT.has(t) || a.playState !== 'running' || !vis(t)) return;
        const tm = a.effect.getComputedTiming();
        if (!(tm.iterations === Infinity || tm.duration > 300)) return; // short UI feedback is fine
        seenT.add(t);
        add('motion', 'warn', t, `${a.animationName ? `animation "${a.animationName}"` : a.transitionProperty ? `transition on ${a.transitionProperty}` : 'animation'} still running${tm.iterations === Infinity ? ' (loops forever)' : ''}`, 'motion', 'motion-ignored');
      });
    }

    // keyboard (static part; the focus test runs on demand from Tests → Keyboard)
    document.querySelectorAll('[tabindex]').forEach(el => { if (!mine(el) && el.tabIndex > 0) add('keyboard', 'warn', el, `tabindex="${el.getAttribute('tabindex')}" · "${short(accName(el) || el.tagName.toLowerCase(), 30)}"`, 'tabindex', 'tabindex-positive'); });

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
        const px = Math.round(Math.max(r.right - vw, -r.left));
        add('overflow', 'error', el, `Sticks out by ${px}px at ${vw}px wide`, '↔ ' + px + 'px', 'overflow');
      });
    }

    // Webflow: empty CMS lists, staging canonical, share image
    document.querySelectorAll('.w-dyn-empty').forEach(e => { if (!mine(e) && vis(e)) add('platform', 'warn', e.closest('.w-dyn-list') || e, `Empty list: "${short(text(e) || 'no items', 30)}"`, 'CMS 0', 'cms-empty'); });
    const canon = (document.querySelector('link[rel="canonical"]') || {}).href || '', ogUrl = (document.querySelector('meta[property="og:url"]') || {}).content || '';
    if (!STAGING) for (const [k, u] of [['canonical', canon], ['og:url', ogUrl]]) if (u && isStagingHost((() => { try { return new URL(u, location.href).hostname; } catch (e) { return ''; } })())) add('platform', 'error', null, `${k} → ${short(u.replace(/^https?:\/\//, ''), 44)}`, null, 'canonical-staging');
    if (!document.querySelector('meta[property="og:image"][content]:not([content=""]), meta[name="twitter:image"][content]:not([content=""])')) add('page', 'warn', null, 'No og:image — shared links show no picture.', null, 'og-image');

    // Webflow form messages swap in after sending: announced only with a live region
    document.querySelectorAll('.w-form-done, .w-form-fail').forEach(e => {
      if (mine(e) || e.closest('[role="status"], [role="alert"], [aria-live]')) return;
      add('forms', 'warn', e.closest('.w-form') || e, `${e.classList.contains('w-form-done') ? 'Success' : 'Error'} message has no role="${e.classList.contains('w-form-done') ? 'status' : 'alert'}"`, 'live?', 'form-status-silent');
    });

    // footer year: "© 2023" (the year may sit in its own span, so the parent's text is read)
    const year = new Date().getFullYear();
    for (const el of all) {
      if (!/\b(19|20)\d{2}\b/.test(ownText(el)) || !vis(el)) continue;
      const box = el.parentElement && text(el.parentElement).length < 300 ? el.parentElement : el;
      const m = /(?:©|\(c\)|copyright)\D{0,40}?((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}))?/i.exec(text(box));
      if (!m) continue;
      const y = +(m[2] || m[1]); if (y < year) add('content', 'warn', el, `© ${y} — it's ${year}`, '© ' + y, 'year-old');
      break;
    }

    // production pages linking to staging; the Webflow badge on a live site
    if (!STAGING) {
      const stg = PLATFORM && PLATFORMS[PLATFORM].staging; // only this site's own builder: another builder's preview domain is usually someone else's site
      if (stg) document.querySelectorAll('a[href]').forEach(a => { if (!mine(a) && /^https?:$/.test(a.protocol) && stg.test(a.hostname)) add('links', 'error', a, `Links to staging: ${short(a.hostname + a.pathname, 44)}`, 'staging', 'link-staging'); });
      document.querySelectorAll('.w-webflow-badge').forEach(b => { if (vis(b)) add('platform', 'warn', b, '"Made in Webflow" badge is showing', 'badge', 'wf-badge'); });
    }

    // iPhone zooms into fields with text under 16px (only matters at phone widths)
    if (innerWidth <= 767) document.querySelectorAll('input, select, textarea').forEach(f => {
      if (mine(f) || !vis(f) || /^(hidden|checkbox|radio|range|color|submit|button|reset|image|file)$/i.test(f.type)) return;
      const fs = parseFloat(getComputedStyle(f).fontSize); if (fs < 16) add('forms', 'warn', f, `${fs}px text at ${innerWidth}px — iPhone zooms in on focus`, fs + 'px', 'input-zoom');
    });

    // skip link, and link names that lead to different places
    const skips = [...document.querySelectorAll('a[href^="#"]')].filter(a => !mine(a) && /skip (to|nav|main)|jump to|перейти к (контент|содерж|основн)|пропустить (меню|навиг)|zum inhalt|aller au contenu/i.test(accName(a)));
    const menuLinks = [...document.querySelectorAll('nav a[href], header a[href], .w-nav a[href]')].filter(a => !mine(a)).length;
    if (!skips.length && menuLinks >= 5) add('keyboard', 'warn', null, `No skip link — keyboard users tab through ${menuLinks} menu links on every page`, null, 'skip-link');
    skips.forEach(a => { const id = dec(a.getAttribute('href').slice(1)); if (id && !document.getElementById(id)) add('keyboard', 'warn', a, `Skip link points to #${short(id, 24)}, which doesn't exist`, 'skip?', 'skip-link'); });
    const byName = new Map();
    document.querySelectorAll('a[href]').forEach(a => {
      if (mine(a) || !vis(a) || ariaHidden(a) || !/^https?:/.test(a.href) || a.href.split('#')[0] === location.href.split('#')[0]) return; // in-page anchors aren't destinations
      const n = accName(a).toLowerCase().replace(/\s+/g, ' ').trim(); if (!n) return;
      (byName.get(n) || byName.set(n, []).get(n)).push({ a, h: a.href.split('#')[0].replace(/\/$/, '') });
    });
    byName.forEach((list, n) => { const dests = new Set(list.map(x => x.h)).size; if (dests > 1) list.forEach(x => add('links', 'warn', x.a, `"${short(n, 30)}" → ${dests} different pages`, 'same text', 'link-ambiguous')); });

    // autoplaying video nobody can stop (WCAG 2.2.2: anything moving over 5 s)
    document.querySelectorAll('video').forEach(v => {
      if (mine(v) || !vis(v) || v.controls || !(v.autoplay || (!v.paused && v.muted)) || !(v.loop || v.duration > 5)) return;
      const box = v.closest('.w-background-video') || (v.parentElement && v.parentElement.parentElement) || v.parentElement;
      const ctl = box && [...box.querySelectorAll('button, [role="button"], [class*="playpause"]')].some(b => /pause|play|stop|пауз/i.test(accName(b) + ' ' + b.className));
      if (!ctl) add('motion', 'warn', v, `Autoplays ${v.loop ? 'in a loop' : Math.round(v.duration) + ' s'} with no pause button`, 'autoplay', 'autoplay-no-pause');
    });

    // icons and structured data
    if (!document.querySelector('link[rel~="icon"]')) add('page', 'warn', null, 'No favicon — tabs and bookmarks show a blank icon', null, 'favicon');
    if (!document.querySelector('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]')) add('page', 'warn', null, 'No apple-touch-icon (Webflow: Webclip) — the iPhone home screen shows a screenshot', null, 'favicon');
    document.querySelectorAll('script[type="application/ld+json"]').forEach(sc => {
      try { const j = JSON.parse(sc.textContent); if ([].concat(j['@graph'] || j).some(x => !x || !x['@type'])) add('page', 'warn', null, 'JSON-LD item without @type', null, 'jsonld'); }
      catch (e) { add('page', 'error', null, `JSON-LD doesn't parse: ${short(e.message, 60)}`, null, 'jsonld'); }
    });

    // requests that failed (Resource Timing status), http:// on https, errors captured by Reload & scan
    const failed = new Set();
    performance.getEntriesByType('resource').forEach(r => {
      if (!(r.responseStatus >= 400) || failed.has(r.name) || (r.startTime > T0 && /^(fetch|xmlhttprequest|other)$/.test(r.initiatorType))) return;
      failed.add(r.name); add('errors', r.responseStatus >= 500 || r.initiatorType === 'script' ? 'error' : 'warn', null, `${r.responseStatus} · ${short(r.name.replace(location.origin, ''), 70)}`, null, 'net-failed');
    });
    if (location.protocol === 'https:') document.querySelectorAll('img[src^="http:"], script[src^="http:"], iframe[src^="http:"], source[src^="http:"], video[src^="http:"], audio[src^="http:"], link[rel~="stylesheet"][href^="http:"], form[action^="http:"]').forEach(e => {
      if (!mine(e)) add('errors', /^(SCRIPT|IFRAME|LINK|FORM)$/.test(e.tagName) ? 'error' : 'warn', e.tagName === 'LINK' || e.tagName === 'SCRIPT' ? null : e, `${e.tagName.toLowerCase()} → ${short(e.getAttribute('src') || e.getAttribute('href') || e.getAttribute('action'), 60)}`, 'http:', 'mixed-content');
    });
    (pageLogs || []).forEach(l => {
      if (LOCAL && /cloudflareinsights/.test(l.text + (l.url || ''))) return; // Cloudflare beacon only works on the real domain
      if (l.type === 'net' && [...failed].some(u => l.text.includes(u) || (l.url && failed.has(l.url)))) return;
      add('errors', l.type === 'js' ? 'error' : 'warn', null, short(l.text, 120) + (l.url ? ` · ${short(l.url.replace(location.origin, ''), 50)}` : ''), null, l.type === 'js' ? 'js-error' : l.type === 'net' ? 'net-failed' : 'console-error');
    });

    // trackers firing while the cookie banner is still waiting for an answer
    const res = performance.getEntriesByType('resource').map(r => r.name).concat([...document.scripts].map(x => x.src).filter(Boolean));
    const fired = TRACKERS.filter(([, rx]) => res.some(u => rx.test(u) && !/[?&]gcs=G100/.test(u))).map(([n]) => n); // Consent Mode "denied" pings are allowed
    if (fired.length) {
      const banner = consentBanner();
      if (banner) add('privacy', 'error', banner, `${fired.join(', ')} already loaded — the banner is still waiting for an answer`, 'consent', 'tracker-before-consent');
      else if (!res.some(u => CMP_SRC.test(u)) && !document.querySelector('[fs-cc], [fs-consent-element]')) add('privacy', 'warn', null, `${fired.join(', ')} run, no cookie banner found`, null, 'no-consent');
    }

    // legal pages enterprise sign-off needs, linked from this page
    const linkTxt = [...document.querySelectorAll('a[href]')].filter(a => !mine(a)).map(a => text(a) + ' ' + a.getAttribute('href'));
    const hasLink = rx => linkTxt.some(t => rx.test(t));
    if (!hasLink(/privacy|datenschutz|confidentialit|privacidad|privacit/i)) add('legal', 'warn', null, 'No link to a privacy policy', null, 'legal-missing');
    if (!hasLink(/accessib|barrierefrei|barrierefreiheit|toegankelijk/i)) add('legal', 'warn', null, 'Nothing in the page links to an accessibility statement ("Accessibility")', null, 'a11y-statement');
    if (fired.length && !hasLink(/cookie/i)) add('legal', 'warn', null, `Trackers run (${fired.join(', ')}) but nothing links to a cookie policy`, null, 'legal-missing');
    if ((/^de/i.test(document.documentElement.lang) || /\.(de|at)$/.test(location.hostname)) && !hasLink(/impressum|imprint/i)) add('legal', 'warn', null, 'No link to an Impressum (required in Germany and Austria)', null, 'legal-missing');
    // personal data in URLs: GET forms with personal fields, query strings with emails or tokens
    const PII_Q = { test: q => { let p; try { p = new URLSearchParams(q); } catch (e) { return false; } // not "@" anywhere: tiktok.com/@name and swiper@14 are fine
      for (const [k, v] of p) {
        if (/^[^@\s/:?#]+@[^@\s/:?#]+\.[a-z]{2,}$/i.test(v.trim())) return true; // the value is an email address
        if (/^(e-?mail|email_?address|password|passwd|pwd|phone|tel|ssn)$/i.test(k) && v.trim()) return true;
        if (/^(token|access_?token|auth|auth_?token|session_?id|api_?key|secret)$/i.test(k) && v.length >= 8) return true;
      }
      return false; } };
    document.querySelectorAll('form').forEach(f => {
      if (mine(f) || (f.getAttribute('method') || 'get').toLowerCase() !== 'get' || (f.closest('.w-form') && !f.getAttribute('action'))) return; // Webflow forms post via AJAX
      const pii = f.querySelector('input[type="email"], input[type="password"], input[type="tel"], input[name*="mail" i], input[name*="phone" i]');
      if (pii) add('privacy', 'error', f, `Form sends ${pii.type === 'password' ? 'a password' : 'personal data'} with GET — it ends up in the URL, history and logs`, 'GET', 'pii-url');
    });
    if (PII_Q.test(location.search)) add('privacy', 'error', null, `This page's URL carries personal data or a token: ${short(location.search, 60)}`, null, 'pii-url');
    [...document.querySelectorAll('a[href*="?"]')].filter(a => !mine(a) && /^https?:/.test(a.protocol) && PII_Q.test(a.search)).slice(0, 5).forEach(a => add('privacy', 'error', a, `Link carries personal data or a token: ${short(a.search, 60)}`, '?', 'pii-url'));
    // CDN files without Subresource Integrity
    const CDN = /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|code\.jquery\.com|ajax\.googleapis\.com|stackpath\.bootstrapcdn\.com|maxcdn\.bootstrapcdn\.com|cdn\.skypack\.dev|esm\.sh/;
    document.querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach(e => { const u = e.src || e.href; if (CDN.test(u) && !e.integrity) add('security', 'warn', null, `${short(u.replace(/^https?:\/\//, ''), 70)} has no integrity attribute`, null, 'no-sri'); });

    // design drift: one-off font sizes and near-identical colours
    const sizes = new Map(), colors = new Map();
    const put = (m, k, el) => (m.get(k) || m.set(k, []).get(k)).push(el);
    textEls.forEach(el => { const cs = getComputedStyle(el); put(sizes, Math.round(parseFloat(cs.fontSize) * 10) / 10, el); const c = parseColor(cs.color); if (c && c[3] === 1) put(colors, c.slice(0, 3).join(','), el); });
    all.forEach(el => { const c = parseColor(getComputedStyle(el).backgroundColor); if (c && c[3] === 1 && vis(el)) put(colors, c.slice(0, 3).join(','), el); });
    design = { sizes: [...sizes.keys()].sort((a, b) => a - b), colors: colors.size };
    if (sizes.size > 10) [...sizes].filter(([, els]) => els.length <= 2).sort((a, b) => a[0] - b[0]).slice(0, 15)
      .forEach(([fs, els]) => add('design', 'warn', els[0], `${fs}px used ${els.length === 1 ? 'once' : 'twice'} · ${sizes.size} sizes on the page`, fs + 'px', 'font-offscale'));
    const hex = k => '#' + k.split(',').map(v => (+v).toString(16).padStart(2, '0')).join('');
    const ck = [...colors.keys()], done = new Set();
    for (let i = 0; i < ck.length; i++) for (let j = i + 1; j < ck.length; j++) {
      const a = ck[i].split(',').map(Number), b = ck[j].split(',').map(Number), d = Math.max(...a.map((v, n) => Math.abs(v - b[n])));
      if (d === 0 || d > 6 || done.has(ck[i]) || done.has(ck[j])) continue;
      const [rare, other] = colors.get(ck[i]).length <= colors.get(ck[j]).length ? [ck[i], ck[j]] : [ck[j], ck[i]];
      done.add(rare); add('design', 'warn', colors.get(rare)[0], `${hex(rare)} ≈ ${hex(other)} (used ${colors.get(rare).length}× vs ${colors.get(other).length}×)`, hex(rare), 'color-near');
    }

    // ---- Webflow hygiene ----
    if (WF) {
      // auto-generated class names: div-block-12, text-block-3, heading-2 …
      const AUTO = /^(?:(?:div-block|text-block|link-block|text-span|bold-text|italic-text|rich-text-block|html-embed|code-embed)(?:-\d+)?|(?:heading|paragraph|image|link|button|section|container|columns|column|grid|list|list-item|form-block|text-field|field-label|nav-link|dropdown|icon|slider|tabs|lightbox|video|navbar|collection-list|collection-item|collection-list-wrapper|form|textarea|select-field|checkbox|radio-button|submit-button|block-quote|quick-stack|cell|line)-\d+)$/;
      const auto = new Map();
      all.forEach(el => el.classList.forEach(c => { if (AUTO.test(c)) { const f = auto.get(c); f ? f.n++ : auto.set(c, { el, n: 1 }); } }));
      [...auto].slice(0, 40).forEach(([c, f]) => add('platform', 'warn', f.el, `.${c}${f.n > 1 ? ` · used ${f.n}×` : ''}`, '.' + short(c, 18), 'class-auto'));
      // long combo chains (framework utilities don't count)
      const UTIL = /^(w-|u-|is-|margin-|padding-|text-|max-width-|hide|spacer-|layer|pointer-events|overflow-|z-index-|align-|icon-|heading-style-|background-color-)/;
      all.forEach(el => { const own = [...el.classList].filter(c => !UTIL.test(c)); if (own.length > 4) add('platform', 'warn', el, `${own.length} classes: .${short(own.join('.'), 60)}`, own.length + ' classes', 'class-chain'); });
      // inline styles in embeds
      document.querySelectorAll('.w-embed').forEach(e => { if (mine(e)) return; const n = e.querySelectorAll('[style]').length; if (n >= 5) add('platform', 'warn', e, `${n} elements with style="" inside this Embed`, 'style×' + n, 'embed-inline-style'); });
      // first screen hidden by an Interactions initial state
      if (ixHidden) ixHidden.forEach(id => { const el = document.querySelector(`[data-w-id="${CSS.escape(id)}"]`); if (!el || mine(el)) return; const r = el.getBoundingClientRect(); if (r.height && r.top + scrollY < innerHeight) add('platform', 'warn', el, `opacity:0 in the HTML, above the fold · "${short(text(el) || el.tagName.toLowerCase(), 30)}"`, 'IX 0', 'ix-hidden'); });
    }
    platformChecks(add, mine, vis, text); // WordPress, Shopify, Framer, Next.js
    // Rich Text blank lines: <p>&zwj;</p>
    document.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li').forEach(e => { if (!mine(e) && e.textContent.includes('‍') && !e.textContent.replace(/[\s​‍ ]/g, '') && !e.querySelector('img, svg, iframe, video') && e.getClientRects().length) add('content', 'warn', e, `Empty <${e.tagName.toLowerCase()}> (&zwj;) — an invisible blank line`, 'blank', 'rt-empty'); });

    // CMS: lists at the 100 cap, elements bound to empty fields
    document.querySelectorAll('.w-dyn-list').forEach(l => {
      if (mine(l)) return;
      const n = l.querySelectorAll(':scope .w-dyn-items > .w-dyn-item').length;
      if (n === 100 && !l.querySelector('.w-pagination-wrapper') && !l.closest('[fs-list-element], [fs-cmsload-element]') && !l.querySelector('[fs-list-element], [fs-cmsload-element]')) add('platform', 'warn', l, 'Shows exactly 100 items — Webflow\'s limit, the rest are cut', 'CMS 100', 'cms-limit');
    });
    document.querySelectorAll('.w-dyn-bind-empty').forEach(e => { if (!mine(e) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') add('platform', 'warn', e, `Empty CMS field on <${e.tagName.toLowerCase()}>${e.tagName === 'IMG' ? ' — no image' : ''}`, 'empty field', 'cms-empty-field'); });

    // forms: default name, no spam protection, default messages
    document.querySelectorAll('.w-form form, form[data-name]').forEach(f => {
      if (mine(f)) return;
      const nm = f.getAttribute('data-name') || f.getAttribute('name') || '';
      if (/^(wf-form-)?email[- ]form(\s*\d+)?$/i.test(nm)) add('forms', 'warn', f, `Form name "${nm}"`, 'name?', 'form-default-name');
      const fields = f.querySelectorAll('input:not([type="hidden"]):not([type="submit"]), textarea').length;
      if (fields && !f.querySelector('.g-recaptcha, [data-sitekey], .cf-turnstile, .w-form-formrecaptcha, .h-captcha') && ![...f.querySelectorAll('input')].some(i => /honeypot|hp_|^hp$|website|url|fax/i.test(i.name) && !vis(i))) add('forms', 'warn', f, `"${short(nm || 'form', 24)}" has no reCAPTCHA, Turnstile or honeypot`, 'spam?', 'form-spam');
    });
    document.querySelectorAll('.w-form-done, .w-form-fail').forEach(e => { if (!mine(e) && DEFAULT_TEXT.includes(text(e) || e.textContent.replace(/\s+/g, ' ').trim())) add('content', 'warn', e.closest('.w-form') || e, `Default form message: "${short(e.textContent.replace(/\s+/g, ' ').trim(), 40)}"`, 'default', 'leftover'); });

    // fonts: format, font-display, how many files
    const fams = new Map();
    fontFaces.forEach(f => { if (!fams.has(f.family)) fams.set(f.family, []); fams.get(f.family).push(f); });
    fams.forEach((faces, fam) => {
      faces = faces.filter(f => /url\(/.test(f.src)); if (!faces.length) return; // src: local() only (Next/Capsize metric fallbacks): nothing is downloaded
      if (/icon|awesome|glyph|material symbols/i.test(fam)) return; // icon fonts (webflow-icons, Font Awesome…) use block on purpose: no letters flashing instead of icons
      if (faces.some(f => /\.(ttf|otf)\b/i.test(f.src) && !/woff2/i.test(f.src))) add('performance', 'warn', null, `"${short(fam, 30)}" is served as TTF/OTF, not WOFF2`, null, 'font-format');
      if (faces.some(f => !/swap|optional|fallback/.test(f.display))) add('performance', 'warn', null, `"${short(fam, 30)}" has font-display: ${faces.find(f => !/swap|optional|fallback/.test(f.display)).display}`, null, 'font-display');
    });
    const loaded = [...document.fonts].filter(f => f.status === 'loaded');
    if (loaded.length > 8) add('performance', 'warn', null, `${loaded.length} font files loaded (${[...new Set(loaded.map(f => f.family.replace(/["']/g, '')))].length} families)`, null, 'font-weights');

    // tracking installed twice
    const srcs = [...document.scripts].map(x => x.src).filter(Boolean), hits = performance.getEntriesByType('resource').map(r => r.name);
    const gtm = new Set(srcs.concat(hits).map(u => (/googletagmanager\.com\/gtm\.js\?(?:.*&)?id=(GTM-[A-Z0-9]+)/.exec(u) || [])[1]).filter(Boolean));
    if (gtm.size > 1) add('privacy', 'warn', null, `${gtm.size} GTM containers: ${[...gtm].join(', ')}`, null, 'tracking-dupe');
    const views = {};
    hits.forEach(u => { if (/\/g\/collect\?/.test(u) && /[?&]en=page_view/.test(u)) { const tid = (/[?&]tid=([^&]+)/.exec(u) || [])[1]; if (tid) views[tid] = (views[tid] || 0) + 1; } });
    Object.entries(views).forEach(([tid, n]) => { if (n > 1) add('privacy', 'error', null, `${tid} sent page_view ${n}× on one load — visits are double-counted`, null, 'tracking-dupe'); });
    const gtagIds = srcs.map(u => (/gtag\/js\?(?:.*&)?id=([^&]+)/.exec(u) || [])[1]).filter(Boolean);
    [...new Set(gtagIds)].forEach(id => { if (gtagIds.filter(x => x === id).length > 1) add('privacy', 'error', null, `gtag.js for ${id} is included ${gtagIds.filter(x => x === id).length}×`, null, 'tracking-dupe'); });

    // scripts: blocking in <head>, jQuery twice
    document.head.querySelectorAll('script[src]').forEach(x => { if (!x.async && !x.defer && x.type !== 'module' && !x.noModule && !(LOCAL && /\/_next\/|@vite|webpack/.test(x.src)) && !CMP_SRC.test(x.src) && !/webfont\.js|webflow\.(js|com)/i.test(x.src)) add('performance', 'warn', null, `Blocking script in <head>: ${short(x.src.replace(/^https?:\/\//, ''), 60)}`, null, 'script-blocking'); });
    const jq = srcs.filter(u => /jquery(?!.*(ui|migrate|validate|plugin))[\w.-]*\.js/i.test(u));
    if (jq.length > 1) add('performance', 'warn', null, `jQuery included ${jq.length}×: ${jq.map(u => short(u.split('/').pop(), 30)).join(', ')}`, null, 'jquery-dupe');
    // custom code: the same file or inline script twice, debug code left in production
    const nSrc = {}; srcs.forEach(u => { const k = u.split('#')[0].split('?')[0]; nSrc[k] = (nSrc[k] || 0) + 1; });
    Object.entries(nSrc).forEach(([u, n]) => { if (n > 1 && !/jquery/i.test(u)) add('code', 'warn', null, `${short(u.replace(/^https?:\/\//, ''), 60)} is included ${n}×`, null, 'script-dupe'); });
    const inl = [...document.scripts].filter(x => !x.src && !mine(x) && x.text.trim() && !/json|template|html/i.test(x.type)), nTxt = new Map();
    inl.forEach(x => { const t = x.text.trim(); if (t.length > 40) nTxt.set(t, (nTxt.get(t) || 0) + 1); });
    nTxt.forEach((n, t) => { if (n > 1) add('code', 'warn', null, `The same inline script is on the page ${n}× · ${short(t.replace(/\s+/g, ' '), 50)}`, null, 'script-dupe'); });
    const DBG = /\bconsole\.(log|debug|table|dir|trace)\s*\(|\bdebugger\s*;/;
    const dbgLines = inl.flatMap(x => x.text.split('\n').filter(l => DBG.test(l) && !/^\s*\/\//.test(l)).map(l => l.trim()));
    if (dbgLines.length) add('content', 'warn', null, `${dbgLines.length} console.log / debugger line${dbgLines.length > 1 ? 's' : ''} in inline scripts · ${short(dbgLines[0], 60)}`, null, 'console-left');

    // YouTube / Vimeo players loaded with the page
    document.querySelectorAll('iframe[src*="youtube.com/embed"], iframe[src*="youtube-nocookie.com/embed"], iframe[src*="player.vimeo.com"], .w-video iframe').forEach(f => {
      if (mine(f) || !vis(f)) return;
      add('performance', 'warn', f, `${/vimeo/.test(f.src) ? 'Vimeo' : 'YouTube'} player loads with the page${f.loading === 'lazy' ? ' (lazy)' : ' — not even lazy'} · ${short(f.src.replace(/^https?:\/\/(www\.)?/, '').split('?')[0], 50)}`, 'player', 'video-embed-heavy');
    });
    return issues;
  }

  // Full WCAG 2.2 A/AA rule set from axe-core (extension only). Overlapping basic checks are skipped above.
  async function runAxe() {
    const res = await axe.run({ exclude: [['#' + ID], ['[data-qa-ignore]']] }, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations'], elementRef: true,
    });
    const out = [];
    res.violations.forEach(v => {
      if (!GUIDE[v.id]) GUIDE[v.id] = { t: v.help, why: v.description, fix: 'See the rule page for fixes and examples.', wf: null, wcag: [v.id, v.helpUrl] };
      v.nodes.forEach(n => {
        const why = (n.failureSummary || '').replace(/^Fix (any|all) of the following:\s*/i, '').split('\n')[0].trim();
        out.push({ cat: AXE_CAT[v.id] || (/^aria-/.test(v.id) ? 'aria' : 'wcag'), sev: /critical|serious/.test(n.impact || v.impact || '') ? 'error' : 'warn',
          el: n.element && n.element.isConnected ? n.element : null, msg: why || v.help, tag: v.id, kind: v.id, link: v.helpUrl, axe: true });
      });
    });
    return out;
  }

