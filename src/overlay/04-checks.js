  // ---------- checks ----------
  const DEFAULT_TEXT = ['This is some text inside of a div block.', 'Button Text', 'Text Link', 'Heading', 'Heading 1', 'Heading 2', 'Heading 3', 'Paragraph', 'Field Label', 'Thank you! Your submission has been received!', 'Oops! Something went wrong while submitting the form.'];
  const PLACEHOLDER_SKIP = '.w-lightbox, .w-tab-link, [class*="w-slider-"], .w-nav-button, .w-dropdown-toggle, [role="button"], [role="tab"], [aria-controls], [data-w-tab]';
  const mine = el => host.contains(el) || !!el.closest('[data-qa-ignore]'); // data-qa-ignore: opt an element out

  const WF = PLATFORM === 'webflow';
  const STAGING = isStagingHost(location.hostname);
  const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\])$|\.local$/.test(location.hostname); // dev server: headers, CDN, sitemap host are prod's job
  const T0 = performance.now(); // requests after this are the overlay's own tests, not the page's
  let pageLogs = null, design = null; // console errors from Reload & scan (null = not captured) · type scale stats
  // @font-face rules (format, font-display) for the font checks. Webflow CSS sits on its CDN (cross-origin, so cssRules throws):
  // those are re-fetched as text — best effort, any site.
  let fontFaces = [], ixHidden = null; // ixHidden: data-w-id values hidden (opacity 0) in the published HTML
  async function loadCss() {
    const walk = rules => { for (const r of rules) {
      if (r.constructor.name === 'CSSFontFaceRule') fontFaces.push({ family: r.style.getPropertyValue('font-family').replace(/["']/g, '').trim(), src: r.style.getPropertyValue('src'), display: r.style.getPropertyValue('font-display') || 'auto' });
      if (r.cssRules) walk(r.cssRules);
    } };
    for (const sh of document.styleSheets) {
      if (sh.ownerNode && host.contains(sh.ownerNode)) continue;
      try { walk(sh.cssRules); continue; } catch (e) { /* cross-origin */ }
      const r = sh.href ? await fetch(sh.href, { credentials: 'omit' }).catch(() => null) : null;
      if (!r || !r.ok) continue;
      const c = new CSSStyleSheet(); c.replaceSync((await r.text()).replace(/@import[^;]+;/g, '')); walk(c.cssRules);
    }
  }
  // Interactions' initial states are inline styles in the published HTML; by scan time the script has usually animated them away.
  async function loadIx() {
    const r = await fetch(location.href, { credentials: 'same-origin' }); if (!r.ok) return null;
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    return new Set([...d.querySelectorAll('[data-w-id][style]')].filter(e => /opacity:\s*0(?![.\d])/.test(e.getAttribute('style'))).map(e => e.getAttribute('data-w-id')));
  }
  const cssLoad = Promise.all([loadCss().catch(() => {}), WF ? loadIx().then(s => { ixHidden = s; }, () => {}) : null]);

