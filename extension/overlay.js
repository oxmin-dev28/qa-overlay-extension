// QA Overlay — one-click accessibility and quality audit for any page.
// Chrome extension content script: click the icon (or Alt+Shift+A) to scan, again (or Esc in the panel) to remove.
(() => {
  const ID = '__qa-overlay';
  // headless: injected by the site audit (report page) — scan and hand back a summary, no UI
  const HEADLESS = self.__QA_MODE === 'headless';
  const prev = document.getElementById(ID);
  if (prev && !HEADLESS) { prev.__qa ? prev.__qa.destroy() : prev.remove(); return; } // no __qa = started from another JS world (bookmarklet vs extension)

  // In the extension, axe-core is injected next to this file and chrome.runtime exists (zoom / font tools).
  const AXE = typeof axe !== 'undefined' && typeof axe.run === 'function';
  const EXT = typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id);
  let motionTest = false; // true while Tests → Reduced motion is on: scan() then lists animations that keep running
  const host = document.createElement('div'); // created first: the checks use it to skip the overlay's own nodes
  host.id = ID;
  // smooth-scroll libraries (Lenis, Locomotive) hijack wheel/touch on window: keep the panel's own scroll to itself
  host.setAttribute('data-lenis-prevent', '');
  ['wheel', 'touchmove'].forEach(t => host.addEventListener(t, e => e.stopPropagation(), { passive: true }));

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

  // ---------- fix guides ----------
  // t: title · why: who it hurts · fix: generic fix · wf: where to fix it in Webflow · wcag: criterion
  const W = 'https://www.w3.org/WAI/WCAG22/Understanding/';
  const GUIDE = {
    'h1-missing': { t: 'No H1 on the page', why: 'Screen reader users jump to the H1 to learn what the page is about. Search engines use it too.', fix: 'Give the main heading of the page the H1 tag. One per page.', wf: 'Select the main heading → Element settings (D) → Tag → H1.', wcag: ['1.3.1 Info and Relationships', W + 'info-and-relationships'] },
    'h1-extra': { t: 'More than one H1', why: 'Several H1s blur what the page is about for screen readers and search engines.', fix: 'Keep one H1 for the page topic. Turn the others into H2.', wf: 'Select the heading → Element settings (D) → Tag → H2. Watch for H1s inside components and CMS templates.', wcag: ['1.3.1 Info and Relationships', W + 'info-and-relationships'] },
    'heading-skip': { t: 'Skipped heading level', why: 'Headings are the table of contents for screen reader users. A jump from H2 to H4 looks like missing content.', fix: 'Use levels in order: H2 for sections, H3 inside them. Choose the tag by structure, the size by class.', wf: 'Element settings (D) → Tag. Keep the look with a class (e.g. heading-style-h4) instead of the tag.', wcag: ['1.3.1 Info and Relationships', W + 'info-and-relationships'] },
    'heading-empty': { t: 'Empty heading', why: 'Screen readers announce "heading" with nothing after it.', fix: 'Add text, or delete the heading element. Often a CMS field that is empty on this item.', wf: 'Delete the element, or set a conditional visibility on the CMS-bound heading: "field is set".', wcag: ['1.3.1 Info and Relationships', W + 'info-and-relationships'] },
    'img-alt': { t: 'Image without alt attribute', why: 'Screen readers read the file name instead, or skip the image without context.', fix: 'Describe what the image shows in context. Purely decorative? Use an empty alt so it is skipped.', wf: 'Select the image → settings (D) → Alt text, or tick "Decorative". For CMS images, bind the alt to a field.', wcag: ['1.1.1 Non-text Content', W + 'non-text-content'] },
    'img-oversized': { t: 'Image much bigger than displayed', why: 'Visitors download pixels nobody sees. Slower pages, worse LCP, more mobile data.', fix: 'Export close to 2× the displayed width and compress (WebP). For full-width images ~2560 px is plenty.', wf: 'Webflow makes responsive sizes only for <img> under 4000 px — not for background images, SVG or GIF. Resize before upload, or use an Image element instead of a background.', wcag: null },
    'name': { t: 'Link or button without a name', why: 'Screen readers announce just "link" or "button". Users can\'t tell what it does.', fix: 'Add visible text, or an aria-label for icon-only controls ("Open menu", "Next slide").', wf: 'Element settings (D) → Custom attributes → name: aria-label, value: what it does.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'link-dead': { t: 'Link that goes nowhere', why: 'href="#" jumps to the top or does nothing. Keyboard and screen reader users get a link that isn\'t one.', fix: 'Set the real URL. If it only opens something (modal, menu, card flip), use a button instead.', wf: 'Link settings → URL or Page. For interaction triggers: use a Button element, or add custom attribute role="button" and make sure Enter works.', wcag: ['2.4.4 Link Purpose', W + 'link-purpose-in-context'] },
    'label': { t: 'Form field without a label', why: 'A placeholder disappears when typing and is often low contrast. Screen readers may not announce it.', fix: 'Add a visible label connected to the field. Placeholder is a hint, not a label.', wf: 'Drag a Form Label above the field and set its "For" to the field ID. Hidden label? Give it an sr-only class.', wcag: ['3.3.2 Labels or Instructions', W + 'labels-or-instructions'] },
    'contrast': { t: 'Low colour contrast', why: 'Hard to read for people with low vision, older users and anyone on a phone in sunlight.', fix: 'Normal text needs 4.5:1, large text (24 px+, or 19 px bold) 3:1. Darken the text or lighten the background.', wf: 'Style panel → Typography → Color. Better: fix the colour variable once so every use is updated.', wcag: ['1.4.3 Contrast (Minimum)', W + 'contrast-minimum'] },
    'overflow': { t: 'Element causes sideways scroll', why: 'On phones and at 400 % zoom the page wobbles sideways. Content gets cut off. Fails reflow.', fix: 'Common causes: fixed px widths, 100vw (includes the scrollbar), negative margins, wide images or tables. Use max-width: 100% and %/auto widths.', wf: 'Select the element (selector below) → check Width/Min width and margins at each breakpoint. Last resort: overflow: clip on the section, never on body.', wcag: ['1.4.10 Reflow', W + 'reflow'] },
    'text-clipped': { t: 'Text is cut off', why: 'Part of the text is hidden. With larger text or zoom even more disappears — users miss content or button labels.', fix: 'Let the box grow: remove fixed heights, use min-height instead of height, allow wrapping. Avoid overflow: hidden and single-line ellipsis on real content.', wf: 'Select the element → Size: set Height to Auto (use Min height) → Typography: White space Normal → remove overflow: hidden if the content matters.', wcag: ['1.4.4 Resize Text', W + 'resize-text'] },
    'text-spill': { t: 'Text spills out of its box', why: 'Text runs outside its button or card, over other content or off the edge. Hard to read, looks broken.', fix: 'Allow wrapping and flexible widths: no fixed width on text, no white-space: nowrap on long labels, let long words break.', wf: 'Typography → White space: Normal, Break: break-word for long words/URLs. Size → Width: Auto or %, use Max width instead of Width.', wcag: ['1.4.10 Reflow', W + 'reflow'] },
    'overlap': { t: 'Elements overlap', why: 'Text or controls sit on top of each other, so something can\'t be read or clicked. Usually appears at a breakpoint, with zoom or larger text.', fix: 'Remove negative margins and absolute positioning on content, or reserve space for it. Check the breakpoint where it happens.', wf: 'Select both elements → look for Position: absolute, negative margins or fixed heights on the parent at the current breakpoint.', wcag: ['1.4.10 Reflow', W + 'reflow'] },
    'target-small': { t: 'Tap target too small', why: 'Small, tightly packed links are hard to hit on touch screens and with tremor.', fix: 'Make targets at least 24×24 px, or leave enough space around them.', wf: 'Add padding to the link (not the icon) so the clickable area grows.', wcag: ['2.5.8 Target Size (Minimum)', W + 'target-size-minimum'] },
    'focus-indicator': { t: 'No visible focus', why: 'Keyboard users can\'t see where they are on the page. Tab and they are lost.', fix: 'Give every link, button and field a clear :focus-visible style: outline or ring with 3:1 contrast. Never outline: none without a replacement.', wf: 'Select the element → state dropdown (top of Style panel) → Focused (Keyboard) → add an outline or box shadow. Do it once on the base class or on "All Links".', wcag: ['2.4.7 Focus Visible', W + 'focus-visible'] },
    'focus-hidden': { t: 'Keyboard focus lands on something invisible', why: 'Tab stops on an element you can\'t see: a closed menu, a hidden slide, an off-screen link. Keyboard users get lost in the dark.', fix: 'Hide it properly when it\'s not shown: display: none, visibility: hidden or the inert attribute, not just opacity or moving it off-screen.', wf: 'For closed menus/modals: make the interaction set Display: none (not only opacity 0). Slider/tab content: let Webflow components handle it, don\'t fake them with opacity.', wcag: ['2.4.7 Focus Visible', W + 'focus-visible'] },
    'tabindex-positive': { t: 'Positive tabindex', why: 'tabindex above 0 forces a custom Tab order that rarely matches the page. Keyboard users jump around.', fix: 'Use tabindex="0" (or none) and fix the order in the DOM instead.', wf: 'Element settings → Custom attributes: remove tabindex or set it to 0. Reorder elements in the Navigator if needed.', wcag: ['2.4.3 Focus Order', W + 'focus-order'] },
    'motion-ignored': { t: 'Animation ignores reduced motion', why: 'People with vestibular disorders or migraines turn on "reduce motion". Movement that keeps playing can cause dizziness and nausea.', fix: 'Stop or simplify looping, sliding and parallax animations under @media (prefers-reduced-motion: reduce). Fades are fine; big movement and autoplay are not.', wf: 'Many scripts read the setting only at page load: turn Reduced motion on, then reload (the setting stays on). Anything still moving needs a reduced version: custom code under @media (prefers-reduced-motion: reduce), or gsap.matchMedia() for GSAP. Scroll-driven Interactions only move when you scroll — check those by hand.', wcag: ['2.3.3 Animation from Interactions', W + 'animation-from-interactions'] },
    'link-broken': { t: 'Broken link', why: 'Visitors land on an error page. Search engines see a neglected site.', fix: 'Point the link to the right page, or remove it. Add a 301 redirect if the page moved.', wf: 'Select the link → Link settings → choose the page. Moved pages: Site settings → Publishing → 301 redirects.', wcag: null },
    'link-redirect': { t: 'Link goes through a redirect', why: 'Every redirect adds a round trip before the page loads, and chains of them dilute SEO.', fix: 'Link straight to the final URL shown here.', wf: 'Link settings → pick the page itself instead of an old URL (common after renaming a page slug).', wcag: null },
    'link-unreachable': { t: 'External site not reachable', why: 'The domain didn\'t answer at all — it may be gone, expired or blocking.', fix: 'Open it yourself; replace or remove the link if it\'s dead.', wf: null, wcag: null },
    'lcp-slow': { t: 'Slow Largest Contentful Paint', why: 'The main content (usually the hero image or heading) appears late. Users leave, Google ranks lower.', fix: 'Make the LCP element small and early: compressed, correctly sized image, not lazy-loaded, few render-blocking scripts and fonts.', wf: 'Hero image → Image settings → Load: Eager (Webflow lazy-loads by default). Prefer an Image element over a background image (no responsive sizes for backgrounds). Move heavy embeds and scripts to the end of the body.', wcag: null },
    'cls': { t: 'Layout shift while loading', why: 'Content jumps as the page loads: people lose their place or tap the wrong thing.', fix: 'Reserve space before things load: width/height or aspect-ratio on images and video, fixed space for embeds, no banners pushed in at the top after load, font-display with a matching fallback.', wf: 'Give images and video wrappers a fixed aspect ratio (Size → Aspect ratio, or an aspect-ratio utility class). Set a min height on CMS lists and embeds that fill in late.', wcag: null },
    'dialog-focus': { t: 'Focus doesn\'t move into the dialog', why: 'Keyboard and screen reader users stay on the page behind the modal and can\'t reach it.', fix: 'When the dialog opens, move focus into it (close button or first field). Use role="dialog" and aria-modal="true".', wf: 'Webflow interactions don\'t move focus. Add a small script on the trigger: after opening, focus the close button. Add role and aria-modal as custom attributes on the modal.', wcag: ['2.4.3 Focus Order', W + 'focus-order'] },
    'esc-close': { t: 'Esc doesn\'t close it', why: 'Esc is how keyboard users get out of menus and dialogs. Without it they can be stuck.', fix: 'Close the menu or dialog on Escape and return focus to the button that opened it.', wf: 'Add a keydown listener for Escape that triggers the same close action (e.g. clicks the close button). The Dropdown component already supports it.', wcag: ['2.1.2 No Keyboard Trap', W + 'no-keyboard-trap'] },
    'focus-return': { t: 'Focus isn\'t returned after closing', why: 'After closing, keyboard users are thrown back to the top of the page.', fix: 'When the dialog closes, focus the button that opened it.', wf: 'In the close script, call .focus() on the trigger.', wcag: ['2.4.3 Focus Order', W + 'focus-order'] },
    'expanded-state': { t: 'Toggle doesn\'t say it\'s open', why: 'Screen readers announce "collapsed" while the menu is open.', fix: 'Set aria-expanded="true" on the trigger when open and "false" when closed.', wf: 'Update aria-expanded in your open/close script. Webflow\'s Dropdown component does it for you.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'leftover': { t: 'Leftover placeholder text', why: 'Default copy on a live site looks unfinished and hurts trust.', fix: 'Replace with real copy or delete the element.', wf: 'Search the Navigator for the element. Also check component defaults and CMS items.', wcag: null },
    'meta-desc': { t: 'Missing meta description', why: 'Google writes its own snippet from random page text. Fewer clicks from search.', fix: 'Write 120–160 characters that sell the page.', wf: 'Pages panel → page settings (gear) → SEO settings → Meta description. CMS template: bind it to a field.', wcag: null },
    'dup-id': { t: 'Duplicate id', why: 'Labels, anchor links and ARIA references point to the first match only. The others break.', fix: 'Make every id unique, or drop it and style with classes.', wf: 'Element settings (D) → ID. Duplicates usually come from a copied element or an ID set inside a component used twice.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'lang': { t: 'Missing page language', why: 'Screen readers guess the language and may read English with a foreign accent.', fix: 'Set lang on <html>.', wf: 'Site settings → General → Language.', wcag: ['3.1.1 Language of Page', W + 'language-of-page'] },
    'title': { t: 'Missing page title', why: 'The tab, bookmarks, search results and screen readers all show the title first.', fix: 'Add a unique, descriptive title.', wf: 'Pages panel → page settings → SEO settings → Title tag.', wcag: ['2.4.2 Page Titled', W + 'page-titled'] },
    // axe-core rules (the most common ones on Webflow sites)
    'color-contrast': { alias: 'contrast' },
    'image-alt': { alias: 'img-alt' },
    'link-name': { alias: 'name', t: 'Link without a name' },
    'button-name': { alias: 'name', t: 'Button without a name' },
    'input-button-name': { alias: 'name', t: 'Input button without a name' },
    'html-has-lang': { alias: 'lang' },
    'document-title': { alias: 'title' },
    'select-name': { alias: 'label' },
    'svg-img-alt': { t: 'SVG image without a text alternative', why: 'An SVG with role="img" is announced as "image" with no meaning.', fix: 'Add a <title> inside the SVG or aria-label. Decorative? aria-hidden="true".', wf: 'In the Embed/SVG code add <title>…</title> as the first child, or aria-hidden="true" on the <svg>.', wcag: ['1.1.1 Non-text Content', W + 'non-text-content'] },
    'role-img-alt': { t: 'Element with role="img" has no name', why: 'Announced as an image with no description.', fix: 'Add aria-label describing it, or remove role="img" if decorative.', wf: 'Element settings → Custom attributes → aria-label.', wcag: ['1.1.1 Non-text Content', W + 'non-text-content'] },
    'meta-viewport': { t: 'Zoom is disabled', why: 'user-scalable=no or maximum-scale blocks pinch-zoom. People with low vision can\'t enlarge text.', fix: 'Remove user-scalable=no and maximum-scale from the viewport meta tag.', wf: 'Site settings → Custom code → Head: look for a <meta name="viewport"> someone added and remove the zoom limits.', wcag: ['1.4.4 Resize Text', W + 'resize-text'] },
    'nested-interactive': { t: 'Interactive element inside another', why: 'A button inside a link (or link in link) confuses screen readers and keyboard focus.', fix: 'One clickable thing per area. Make the card the link and the inner "button" a plain styled div/text.', wf: 'Common with a Link Block card that contains a Button. Replace the inner Button with a Div/Text styled like a button.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'target-size': { alias: 'target-small' },
    'frame-title': { t: 'Iframe without a title', why: 'Screen readers announce "frame" with no idea what is inside (video, map, form).', fix: 'Add title="…" to the iframe.', wf: 'Edit the Embed code: <iframe title="Product demo video" …>. YouTube/Vimeo elements: add the title in the embed code.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'aria-hidden-focus': { t: 'Hidden element can still get focus', why: 'Keyboard users land on something screen readers say isn\'t there.', fix: 'Remove aria-hidden, or make the inner links/buttons unfocusable (tabindex="-1" or hide them).', wf: 'Often a closed menu/modal: hide it with display: none (interaction) instead of only aria-hidden or opacity.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'aria-allowed-attr': { t: 'ARIA attribute not allowed on this element', why: 'Assistive tech ignores or misreads it.', fix: 'Remove the attribute or use the right role.', wf: 'Element settings → Custom attributes: remove or correct the aria-* attribute.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'aria-valid-attr-value': { t: 'Invalid ARIA value', why: 'A typo or a wrong id in an ARIA attribute breaks the relationship.', fix: 'Fix the value (true/false, or an existing id).', wf: 'Element settings → Custom attributes: check the aria-* value and the referenced id.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'aria-required-attr': { t: 'Missing required ARIA attribute', why: 'The role promises behaviour the element doesn\'t describe (e.g. a slider without a value).', fix: 'Add the required attribute, or use a native element.', wf: 'Element settings → Custom attributes: add the attribute axe names below.', wcag: ['4.1.2 Name, Role, Value', W + 'name-role-value'] },
    'list': { t: 'Broken list structure', why: 'Screen readers announce lists with item counts. Wrong children break that.', fix: '<ul>/<ol> may only contain <li> directly.', wf: 'Usually custom code or a Div placed straight inside a List element. Wrap it in a List Item.', wcag: ['1.3.1 Info and Relationships', W + 'info-and-relationships'] },
    'listitem': { alias: 'list' },
    'link-in-text-block': { t: 'Link only distinguished by colour', why: 'People who can\'t see the colour difference can\'t find links in text.', fix: 'Underline links in body text, or give them 3:1 contrast against the text plus a hover/focus cue.', wf: 'Rich Text → All links: add Text decoration: underline.', wcag: ['1.4.1 Use of Color', W + 'use-of-color'] },
    'scrollable-region-focusable': { t: 'Scrollable area not reachable by keyboard', why: 'Keyboard users can\'t scroll the content inside.', fix: 'Add tabindex="0" to the scrollable container, or make sure it contains focusable elements.', wf: 'Element settings → Custom attributes → tabindex = 0 on the overflow: auto/scroll element.', wcag: ['2.1.1 Keyboard', W + 'keyboard'] },
    'autocomplete-valid': { t: 'Invalid autocomplete value', why: 'Browsers and password managers can\'t fill the field for people who rely on autofill.', fix: 'Use a valid token: name, email, tel, street-address…', wf: 'Field settings → Custom attributes → autocomplete with a valid value.', wcag: ['1.3.5 Identify Input Purpose', W + 'identify-input-purpose'] },
    // Webflow
    'cms-empty': { t: 'Empty CMS list on the page', why: 'Visitors see "No items found." — or a blank gap where content should be.', fix: 'Add items, fix the list filter, or hide the whole section when the list is empty.', wf: 'Check the Collection List filter and limit. Hide the section with conditional visibility, or delete the "Empty state" text and style the block so an empty list leaves no gap.', wcag: null },
    'og-image': { t: 'No social share image', why: 'Shared links in Slack, LinkedIn, Telegram and Messenger show no picture — fewer clicks.', fix: 'Add an og:image, 1200×630 px.', wf: 'Page settings → Open Graph settings → Open Graph image URL. CMS template: bind it to an image field. Site-wide default: Site settings → SEO.', wcag: null },
    'canonical-staging': { t: 'Canonical points to the staging domain', why: 'Google is told the real page lives on a staging domain (.webflow.io, .myshopify.com, .vercel.app…) — the live domain can drop out of search.', fix: 'Canonical must point to the live domain.', wf: 'Site settings → SEO → Global canonical tag URL: set your live domain (https://www.example.com). Check custom code in Head for a hard-coded canonical.', wcag: null },
    'bp-hidden': { t: 'Content hidden at some breakpoints', why: 'Content that exists at one width and disappears at another is easy to forget. Google indexes the mobile version: text hidden on mobile may not count.', fix: 'Intentional (a menu or image swap)? Fine. Otherwise show the same content at every width — restyle instead of hiding.', wf: 'Select the element at the breakpoint where it\'s missing → Layout → Display: it\'s set to None there. Clear it, or adjust the layout instead.', wcag: null },
    // forms test
    'form-no-validation': { t: 'Form sends with every field empty', why: 'Empty submissions reach the inbox; users who missed a field get no hint.', fix: 'Mark the fields you need as required, so the browser stops the form and points at the empty field.', wf: 'Select each field → Field settings → tick "Required".', wcag: ['3.3.1 Error Identification', W + 'error-identification'] },
    'form-invalid-accepted': { t: 'Form accepts an invalid email', why: 'Typos like "name@gmail" go through: you can\'t reply, the lead is lost.', fix: 'Use type="email" on email fields: the browser checks the format and phones show the @ keyboard.', wf: 'Select the field → Field settings → Text type: Email.', wcag: ['3.3.1 Error Identification', W + 'error-identification'] },
    'form-error-silent': { t: 'Error message isn\'t announced', why: 'An error appears on screen, but screen readers say nothing — blind users don\'t know why the form didn\'t send.', fix: 'Put error text in a role="alert" (or aria-live="assertive") container, or link it to the field with aria-describedby, and set aria-invalid="true" on the field.', wf: 'Custom attributes on the error block: role = alert. On the field: aria-describedby = the error block\'s ID.', wcag: ['3.3.1 Error Identification', W + 'error-identification'] },
    'form-required-unmarked': { t: 'Required field isn\'t marked', why: 'Users only learn a field is required after they fail to send.', fix: 'Show it in the label: an asterisk with "* required" explained at the top, or the word "required".', wf: 'Add " *" to the Form Label text, and a line "Fields marked * are required" above the form.', wcag: ['3.3.2 Labels or Instructions', W + 'labels-or-instructions'] },
    'form-status-silent': { t: 'Form success/error message isn\'t announced', why: 'After sending, Webflow swaps the form for "Thank you" or "Oops" — screen readers don\'t notice the change.', fix: 'Give the success and error blocks role="status" / role="alert" so the change is announced.', wf: 'Select Success Message → Custom attributes → role = status. Error Message → role = alert.', wcag: ['4.1.3 Status Messages', W + 'status-messages'] },
    // keyboard
    'focus-order': { t: 'Tab order doesn\'t follow the layout', why: 'Focus jumps around the screen: keyboard users lose their place, and screen readers read the content in a different order than people see it.', fix: 'Make the HTML order match the visual order. CSS order, row-reverse, grid placement and absolute positioning move things visually but not for the keyboard.', wf: 'Reorder elements in the Navigator instead of using Flex child → Order, Direction: reverse or manual grid placement. Different order per breakpoint? Duplicate the block and show one per breakpoint only as a last resort.', wcag: ['2.4.3 Focus Order', W + 'focus-order'] },
    // SEO files test
    'hreflang': { t: 'hreflang problem', why: 'Google shows the wrong language version in search, or ignores the hreflang tags altogether.', fix: 'Every version lists all versions including itself, with valid codes (en, en-GB, x-default), absolute URLs, and every alternate links back.', wf: 'Webflow Localization adds hreflang for you. Hand-written tags live in Page settings → Custom code → Head.', wcag: null },
    'robots': { t: 'robots.txt problem', why: 'robots.txt tells search engines what they may crawl. A wrong line can hide the whole site.', fix: 'Allow the pages you want found, and add a Sitemap: line with the live sitemap URL.', wf: 'Site settings → SEO → robots.txt. Webflow staging (.webflow.io) blocks crawling on its own — the live domain must not.', wcag: null },
    'sitemap-broken': { t: 'Sitemap lists a broken URL', why: 'Search engines waste crawl budget on dead pages and trust the sitemap less.', fix: 'Remove the URL, restore the page, or add a 301 redirect.', wf: 'Webflow builds the sitemap: unpublish, redirect or exclude the page (Page settings → Sitemap indexing). Manual sitemap: Site settings → SEO.', wcag: null },
    'sitemap-redirect': { t: 'Sitemap lists a redirecting URL', why: 'A sitemap should list final URLs only; redirects send mixed signals.', fix: 'List the final URL.', wf: 'Usually an old slug: check Site settings → Publishing → 301 redirects, and the slug in Page/CMS settings.', wcag: null },
    'sitemap-host': { t: 'Sitemap lists another domain', why: 'URLs on a different host (often a staging domain) are ignored or index the wrong site.', fix: 'All sitemap URLs must be on the live domain.', wf: 'Set the default domain in Site settings → Publishing (make it the primary one), then publish again.', wcag: null },
    // round 3: things that slip through before launch
    'year-old': { t: 'Old year in the footer', why: 'An old copyright year makes the site look abandoned.', fix: 'Update the year, or let a script write the current one.', wf: 'Wrap the year in a span with a class (e.g. js-year) and add to Site settings → Custom code → Footer: <script>document.querySelectorAll(\'.js-year\').forEach(e=>e.textContent=new Date().getFullYear())</script>', wcag: null },
    'link-staging': { t: 'Link to the staging site', why: 'Visitors land on the staging copy, which may be outdated or noindex, and search engines see links to a duplicate site.', fix: 'Link to pages on the live domain, or use relative links.', wf: 'Link settings → choose the Page instead of pasting a URL. Search Rich Text and CMS fields for "webflow.io" — pasted links hide there.', wcag: null },
    'wf-badge': { t: '"Made in Webflow" badge is showing', why: 'On a client site it looks unfinished, and it covers content in the corner on mobile.', fix: 'Turn the badge off (needs a paid site plan).', wf: 'Site settings → General → Webflow badge → Off, then publish. Free plan: the badge can\'t be removed.', wcag: null },
    'input-zoom': { t: 'Form text smaller than 16 px on mobile', why: 'iPhone zooms the page in when you tap a field with text under 16 px, and doesn\'t zoom back out. The layout jumps sideways.', fix: 'Set font-size: 16px (1rem) on inputs, selects and textareas at mobile widths.', wf: 'Select a field at the Mobile breakpoint → Typography → Size 16px. Do it on the shared field class so every form is fixed.', wcag: null },
    'net-failed': { t: 'Failed request', why: 'Something the page asked for is missing: a script, font, image or API call. Parts of the page may not work.', fix: 'Fix the URL, restore the file, or remove the reference.', wf: 'Usually custom code (Site settings or Page settings → Custom code, Embeds) pointing to a deleted file or an old CDN version.', wcag: null },
    'mixed-content': { t: 'http:// resource on an https page', why: 'Browsers block or warn on insecure scripts, frames and forms. Images get upgraded or show a "Not secure" mark.', fix: 'Use https:// for every resource and form action.', wf: 'Search custom code, Embeds and Rich Text for "http://" and change it to "https://".', wcag: null },
    'js-error': { t: 'JavaScript error', why: 'A script crashed: sliders, forms, animations or tracking after it may not run.', fix: 'Open DevTools → Console, find the file and line, fix or remove the script.', wf: 'Check custom code in Site settings, Page settings and Embeds. Common: code that runs before the element exists, or a library loaded twice or not at all.', wcag: null },
    'console-error': { t: 'Error logged in the console', why: 'A script reported a problem. Often harmless noise, sometimes a broken integration.', fix: 'Read the message; fix or remove the script that logs it.', wf: 'Custom code and third-party embeds are the usual source.', wcag: null },
    'tracker-before-consent': { t: 'Tracking starts before cookie consent', why: 'Under GDPR / ePrivacy, analytics and ad pixels may run only after the visitor agrees. Fines and complaints start here.', fix: 'Load trackers only after consent: block them in the consent tool, or use Google Consent Mode v2 with "denied" by default.', wf: 'Move GA / Pixel / Hotjar out of Site settings → Custom code into the consent tool (Finsweet Cookie Consent: type="fs-cc" and fs-cc-categories on each script). Test in a private window: nothing should fire until you click Accept.', wcag: null },
    'cookie-before-consent': { t: 'Tracking cookies set before consent', why: 'A first-time visitor gets analytics or ad cookies before answering the banner. Under GDPR / ePrivacy that needs consent first.', fix: 'Load the scripts that set them only after consent, or use Google Consent Mode v2 with "denied" by default (no cookies until Accept).', wf: 'Move the scripts from Site settings → Custom code into the consent tool (Finsweet Cookie Consent: type="fs-cc" and fs-cc-categories). Run the Consent check again: the list should be empty.', wcag: null },
    'stress-break': { t: 'Layout breaks with real-world content', why: 'Clients paste longer titles, translations and unbroken words, and leave CMS images empty. A layout tuned for the demo copy breaks a week after launch.', fix: 'Let text wrap: no fixed heights on cards and buttons, min-width: 0 on flex/grid children, overflow-wrap: anywhere (or hyphens: auto with lang set) on headings. Give cards a layout that works without the image.', wf: 'Select the element at that breakpoint → Size: Height Auto, Min W 0 on flex/grid children → Typography → Breaking: Break word. For CMS cards, set an empty state with Conditional visibility on the image wrapper.', wcag: ['1.4.10 Reflow', W + 'reflow'] },
    'sec-header': { t: 'Security header missing', why: 'Enterprise security reviews scan for these first. Without them the site is easier to frame (clickjacking), downgrade to http or inject scripts into.', fix: 'Send the header from the server or CDN: Strict-Transport-Security: max-age=31536000; includeSubDomains · Content-Security-Policy (start in report-only) · X-Frame-Options: SAMEORIGIN or CSP frame-ancestors · X-Content-Type-Options: nosniff · Referrer-Policy: strict-origin-when-cross-origin · Permissions-Policy: camera=(), microphone=(), geolocation=().', wf: 'Webflow hosting can turn on HSTS in Site settings → Publishing (advanced options); the other headers can\'t be set on Webflow. Put Cloudflare in front (Rules → Transform rules → response headers), or list them as an accepted risk in the security review.', wcag: null },
    'sec-exposed': { t: 'Server details exposed', why: 'Version numbers in headers tell attackers which known holes to try.', fix: 'Remove X-Powered-By and the version from the Server header on the server or CDN.', wf: null, wcag: null },
    'no-sri': { t: 'CDN file without an integrity check', why: 'If the CDN is compromised, a changed file runs on your site unnoticed. Security reviews ask for Subresource Integrity on third-party scripts.', fix: 'Pin an exact version and add integrity="sha384-…" crossorigin="anonymous" (srihash.org makes the hash). Unversioned or @latest URLs can\'t be pinned — pick a version.', wf: 'Edit the <script> / <link> in Site settings → Custom code or the Embed: add the integrity and crossorigin attributes.', wcag: null },
    'cookie-insecure': { t: 'Cookie without Secure', why: 'A cookie without the Secure flag can be sent over plain http and read on public Wi-Fi.', fix: 'Set Secure on every cookie on an https site, and SameSite=Lax (or None + Secure for cross-site).', wf: 'Usually set by a script from Custom code — set the flags in that script\'s config, or ask the vendor.', wcag: null },
    'legal-missing': { t: 'Required legal page not linked', why: 'Legal teams sign off a launch only with a privacy policy (GDPR, CCPA), a cookie policy when trackers run, and in Germany and Austria an Impressum.', fix: 'Link the page from the footer of every page with a clear link text: "Privacy policy", "Cookie policy", "Impressum".', wf: 'Add the link to the Footer component once — it updates on every page.', wcag: null },
    'a11y-statement': { t: 'No accessibility statement linked', why: 'EU: required for most consumer-facing businesses since June 2025 (European Accessibility Act). US: no law demands the page, but enterprise procurement asks for it (often with a VPAT), and it helps in ADA demand letters by showing a public commitment and a way to report problems.', fix: 'Publish a short page: the target (WCAG 2.2 AA), what is known not to work yet, and an email or form for reporting accessibility problems with a response time. Link it from the footer as "Accessibility".', wf: 'Create a static page /accessibility and add an "Accessibility" link to the Legal list in the Footer component.', wcag: null },
    'pii-url': { t: 'Personal data in a URL', why: 'Data in a URL lands in browser history, server logs, analytics and the Referer sent to other sites. Passwords and tokens there are a security incident.', fix: 'Send forms with POST. Never put emails, phone numbers or tokens in links or query strings.', wf: 'Webflow forms are safe by default. A custom action URL needs method="post" — Form settings → Method: POST.', wcag: null },
    'focus-obscured': { t: 'Focused element hidden behind a sticky element', why: 'A keyboard user tabs to a link and can\'t see it: a sticky header, chat widget or cookie bar sits on top.', fix: 'Add scroll-padding-top on html equal to the sticky header height (and scroll-padding-bottom for bottom bars), or make the bar not cover content.', wf: 'Site settings → Custom code (head): <style>html{scroll-padding-top:80px}</style>, using your header height.', wcag: ['2.4.11 Focus Not Obscured (Minimum)', W + 'focus-not-obscured-minimum'] },
    'script-dupe': { t: 'Script included twice', why: 'The same code runs twice: double event handlers, double animations, double tracking, and extra download.', fix: 'Keep one copy. Usually it sits both in Site settings and in Page settings or an Embed.', wf: 'Search Site settings → Custom code, Page settings → Custom code and every Embed for the file name; keep one.', wcag: null },
    'console-left': { t: 'Debug code left in production', why: 'console.log calls and debugger statements are leftovers: they leak internals in the console, and enterprise code reviews flag them.', fix: 'Remove console.log / console.debug / debugger from custom code before launch.', wf: 'Search Site settings, Page settings and Embeds for "console." and "debugger".', wcag: null },
    'heavy-script': { t: 'Script blocks the page while loading', why: 'While a script runs, the page can\'t react to taps and scrolls. Long scripts at load hurt INP and feel like a frozen page on phones.', fix: 'Load it later (defer, or on interaction), drop what the page doesn\'t use, or swap for a lighter library.', wf: 'Move the script to Before </body>, add defer, or load it only on the pages that need it (Page settings → Custom code instead of Site settings).', wcag: null },
    'unused-code': { t: 'Mostly unused JavaScript', why: 'The browser downloads and parses code that never runs on this page. Phones pay for it in load time and battery.', fix: 'Load the library only on pages that use it, import only the parts you need, or replace it with a lighter one.', wf: 'Move the script from Site settings to the Page settings of the pages that need it.', wcag: null },
    'no-consent': { t: 'Trackers run, no cookie banner found', why: 'Visitors from the EU/UK must be asked before tracking. No banner = no consent.', fix: 'Add a consent banner and load trackers through it. Not targeting the EU? You may not need one — check with the client.', wf: 'Finsweet Cookie Consent (free) or a CMP like Cookiebot; Webflow has a built-in Consent API for its own analytics.', wcag: null },
    'img-no-size': { t: 'Image without width/height', why: 'The browser doesn\'t know how tall the image is until it loads, so the content below jumps (layout shift).', fix: 'Give the image width and height attributes, or an aspect-ratio in CSS, so its space is reserved.', wf: 'Size → Aspect ratio on the image (or its wrapper), or a fixed height with object-fit: cover.', wcag: null },
    'lcp-lazy': { t: 'Main image is lazy-loaded', why: 'The largest image on screen waits until layout is done before it starts downloading. LCP gets much slower.', fix: 'Load the hero / LCP image eagerly (loading="eager", or fetchpriority="high").', wf: 'Select the image → Image settings → Load: Eager. Webflow lazy-loads everything by default.', wcag: null },
    'img-no-srcset': { t: 'Large image without srcset', why: 'Phones download the full desktop file.', fix: 'Serve responsive sizes with srcset/sizes.', wf: 'Webflow adds srcset to Image elements under 4000 px (not to SVG, GIF or background images). Re-upload smaller, or use an Image element instead of a background.', wcag: null },
    'skip-link': { t: 'No skip link', why: 'Keyboard and screen reader users tab through the whole menu on every page before reaching the content.', fix: 'Add a "Skip to content" link as the first element, visible on focus, pointing to the main content id.', wf: 'Add a Link Block at the very top of the body: URL #main, class sr-only that becomes visible on Focused state; give the main section the ID main. Make it a Component so every page has it.', wcag: ['2.4.1 Bypass Blocks', W + 'bypass-blocks'] },
    'link-ambiguous': { t: 'Same link text, different pages', why: 'Screen reader users list links by name: five "Learn more" that go to five places are useless.', fix: 'Make the text unique ("Learn more about pricing"), or add an aria-label with the full purpose.', wf: 'Change the text, or Custom attributes → aria-label. In CMS cards bind aria-label to the item name ("Read: " + Name).', wcag: ['2.4.4 Link Purpose', W + 'link-purpose-in-context'] },
    'autoplay-no-pause': { t: 'Autoplay video with no pause', why: 'Moving video that can\'t be stopped distracts people with attention or vestibular disorders and fails WCAG after 5 seconds.', fix: 'Add a visible pause/play button, or show controls.', wf: 'Background Video element → settings: turn on the Play/Pause button (Webflow added it for this). Custom video: add controls.', wcag: ['2.2.2 Pause, Stop, Hide', W + 'pause-stop-hide'] },
    'favicon': { t: 'Missing site icon', why: 'The tab, bookmarks and the phone home screen show a blank or generic icon.', fix: 'Add a 32×32 favicon and a 180×180 apple-touch-icon.', wf: 'Site settings → General → Favicon (32×32) and Webclip (256×256).', wcag: null },
    'jsonld': { t: 'Broken structured data', why: 'Google ignores JSON-LD it can\'t parse: no rich results (stars, FAQ, breadcrumbs).', fix: 'Fix the JSON (missing commas, quotes, unescaped CMS text) and give every item a @type.', wf: 'Page settings → Custom code: CMS fields with quotes break the JSON — test the live page in Google\'s Rich Results Test.', wcag: null },
    'site-404': { t: 'Missing pages don\'t answer 404', why: 'A "soft 404" (status 200 for a page that doesn\'t exist) makes Google index junk URLs.', fix: 'Missing URLs must return status 404 with a helpful page.', wf: 'Webflow does this by itself with the 404 page in Pages → Utility pages. Seeing 200? Check a proxy/CDN or a catch-all redirect in Site settings → Publishing.', wcag: null },
    'url-duplicate': { t: 'Two URLs serve the same page', why: 'Search engines see duplicate content and split ranking between the copies.', fix: 'Pick one spelling and 301-redirect the other.', wf: 'Webflow serves pages without a trailing slash; a duplicate usually comes from a proxy or custom routing in front of the site.', wcag: null },
    'font-offscale': { t: 'One-off font size', why: 'A size used once or twice is usually a mistake: an unstyled element, a forgotten override or a missing class. The type scale falls apart.', fix: 'Use a size from the type scale.', wf: 'Select the element → replace the custom size with a typography class or a size variable. Style manager shows all classes with that size.', wcag: null },
    'color-near': { t: 'Two almost identical colours', why: '#333 and #343434 look the same but are two values — someone picked a colour by eye instead of the variable. Changes to the palette will miss one of them.', fix: 'Use one colour variable for both.', wf: 'Select the element → swap the raw colour for a Variable (Color) from the palette.', wcag: null },
    // round 4: Webflow hygiene
    'class-auto': { t: 'Auto-named class', why: 'Names like div-block-12 say nothing about what the element is. The next person (or you in a month) can\'t find or reuse styles, and the project looks unfinished to a client.', fix: 'Rename by role: hero_wrapper, card_title, button is-secondary. Or use a framework\'s utilities.', wf: 'Select the element → Selector field → rename the class (all uses update). Style manager → sort by name to find every div-block-*.', wcag: null },
    'rt-empty': { t: 'Empty paragraph in Rich Text', why: 'Webflow turns a blank line in Rich Text into <p>&zwj;</p>: an invisible paragraph with its full margin. Spacing differs from item to item and screen readers may say "blank".', fix: 'Delete the empty lines; set spacing with paragraph margins instead.', wf: 'Open the CMS item / Rich Text, put the cursor on the empty line and delete it. For spacing use the Rich Text\'s "All paragraphs" style.', wcag: null },
    'ix-hidden': { t: 'Content hidden until Interactions run', why: 'The published HTML has opacity:0 above the fold. Until webflow.js loads and animates, the visitor sees an empty screen; LCP waits for the animation; no JS = no content.', fix: 'Don\'t hide the first screen with an initial state. Animate below the fold, or start from a visible state (small move, no fade from 0).', wf: 'Interactions panel → the page load / scroll interaction → remove "Initial state: opacity 0" on hero elements, or move the effect to elements further down.', wcag: null },
    'sitemap-utility': { t: 'Utility page in the sitemap', why: 'Style guides, component pages and "-copy" duplicates are indexed: Google shows them in search, and they compete with real pages.', fix: 'Exclude the page from the sitemap and set noindex — or delete it.', wf: 'Page settings → SEO → Sitemap indexing: off; add <meta name="robots" content="noindex"> in the page Head. Duplicated pages: delete "…-copy" pages you don\'t need.', wcag: null },
    'font-format': { t: 'Font not in WOFF2', why: 'TTF/OTF files are 2–3× bigger than WOFF2. Text shows late.', fix: 'Convert the fonts to WOFF2 and upload those.', wf: 'Convert (e.g. with a font squirrel / transfonter tool), then Site settings → Fonts: remove the TTF/OTF, upload WOFF2.', wcag: null },
    'font-display': { t: 'Font without font-display: swap', why: 'Text stays invisible while the font downloads (up to 3 s).', fix: 'Use font-display: swap (or optional) for every font.', wf: 'Site settings → Fonts → each uploaded font → Font display: Swap. Google Fonts added in Webflow use swap already.', wcag: null },
    'font-weights': { t: 'Many font files', why: 'Every weight and style is a separate download before text looks right.', fix: 'Use 2–4 weights per family; a variable font if you need more.', wf: 'Site settings → Fonts: remove weights you don\'t use (check headings, buttons, bold text).', wcag: null },
    'tracking-dupe': { t: 'Tracking installed twice', why: 'Every visit is counted twice: bounce rate near zero, doubled page views, wrong conversion numbers.', fix: 'Keep one installation: either GTM or the direct tag, one container.', wf: 'Look in three places: Site settings → Apps & Integrations (Google Analytics ID), Site settings → Custom code, and inside GTM. Keep only one.', wcag: null },
    'form-default-name': { t: 'Form still called "Email Form"', why: 'Every form lands in Webflow submissions and notification emails under the same name — you can\'t tell the contact form from the newsletter.', fix: 'Give each form a name that says what it is.', wf: 'Select the Form Block → Form settings → Form name.', wcag: null },
    'form-spam': { t: 'Form without spam protection', why: 'Bots find forms quickly; the client\'s inbox fills with spam and real leads get lost.', fix: 'Turn on reCAPTCHA or Turnstile, or add a honeypot field.', wf: 'Site settings → Forms → reCAPTCHA validation (then add the reCAPTCHA element to each form). Webflow\'s own spam filter helps but isn\'t enough on busy sites.', wcag: null },
    'default-404': { t: 'Default Webflow 404 page', why: 'A lost visitor sees "Page not found" with no way back: no menu, no search, no links.', fix: 'Design the 404: say what happened, link to home and the main sections.', wf: 'Pages → Utility pages → 404: add the navbar, a short message and buttons. Do the Password page too.', wcag: null },
    'cms-limit': { t: 'CMS list hit the 100-item limit', why: 'Webflow shows at most 100 items per list. Item 101 and later silently don\'t exist on the page.', fix: 'Turn on pagination, or load more items with a script.', wf: 'Collection List settings → Paginate items. Or Finsweet CMS Load (fs-list) for "load more" / infinite scroll.', wcag: null },
    'cms-empty-field': { t: 'Element bound to an empty CMS field', why: 'An image with no file, a heading with no text: broken icons, empty gaps, "heading" with nothing after it.', fix: 'Fill the field, or hide the element when the field is empty.', wf: 'Select the element → Element settings → Conditional visibility: "<field> is set". Or make the field required in the collection.', wcag: null },
    'class-chain': { t: 'Long class chain', why: 'An element with many stacked combo classes is hard to restyle: changing one class breaks others, and nobody remembers what each one does.', fix: 'Fold the combination into one class or one base class + one modifier.', wf: 'Select the element → look at the Selector field. Make a new class with the combined styles and replace the chain.', wcag: null },
    'embed-inline-style': { t: 'Inline styles in an Embed', why: 'style="" inside custom code can\'t be changed from the Designer and ignores your classes and variables — it drifts from the design system.', fix: 'Move the styles into classes (in the Designer or a <style> block).', wf: 'Give the elements inside the Embed Webflow classes (styled in the Designer on a hidden helper element), or one <style> block with variables.', wcag: null },
    'video-embed-heavy': { t: 'Heavy video embed', why: 'A YouTube or Vimeo player downloads around 1 MB of scripts on page load, before anyone presses play.', fix: 'Show a thumbnail with a play button and load the player on click (a "facade"). At minimum, loading="lazy".', wf: 'Replace the Video element with an image + play icon that swaps in the iframe on click (lite-youtube-embed is a common drop-in). Add loading="lazy" in the embed code.', wcag: null },
    'script-blocking': { t: 'Render-blocking script in the head', why: 'The browser stops building the page until this script downloads and runs. Everything appears later.', fix: 'Add defer (or async for independent scripts), or move it before </body>.', wf: 'Site settings / Page settings → Custom code: move it to "Before </body> tag", or add defer to the <script> tag. Consent tools that must block are the exception.', wcag: null },
    'jquery-dupe': { t: 'jQuery loaded more than once', why: 'Webflow already loads jQuery. A second copy adds ~30 KB and can break plugins attached to the first one.', fix: 'Remove the extra <script src="…jquery…">.', wf: 'Search Site settings and Page settings → Custom code and Embeds for "jquery" and delete it — Webflow\'s copy is enough.', wcag: null },
  };
  const guideFor = kind => {
    let g = GUIDE[kind], k = kind; if (g && g.alias) { const t = g.t; k = g.alias; g = GUIDE[k] && Object.assign({}, GUIDE[k], t ? { t } : {}); } if (!g) return null; // an alias may name itself: two kinds, two titles
    const pf = PLATFORM && PFIX[PLATFORM] ? PFIX[PLATFORM][kind] || PFIX[PLATFORM][k] : null;
    return Object.assign({}, g, { pl: PLATFORM === 'webflow' ? g.wf : pf || null, plName: PNAME }); // pl: where to fix it on this site's platform
  };
  const AXE_CAT = { 'color-contrast': 'contrast', 'link-in-text-block': 'contrast', 'image-alt': 'images', 'svg-img-alt': 'images', 'role-img-alt': 'images', 'input-image-alt': 'images',
    'link-name': 'links', 'button-name': 'links', 'input-button-name': 'links', 'nested-interactive': 'links', 'target-size': 'layout',
    label: 'forms', 'select-name': 'forms', 'autocomplete-valid': 'forms', 'html-has-lang': 'page', 'html-lang-valid': 'page', 'document-title': 'page', 'meta-viewport': 'page', 'frame-title': 'page',
    list: 'structure', listitem: 'structure', 'definition-list': 'structure', dlitem: 'structure', 'scrollable-region-focusable': 'structure' };

  // ---------- platforms: which builder made the site, its staging hosts, where to fix things in it ----------
  // Detection reads only the DOM (the content script runs in an isolated world and can't see page globals).
  const metaGen = ((document.querySelector('meta[name="generator" i]') || {}).content || '').trim();
  const srcs = () => [...document.querySelectorAll('script[src], link[href]')].map(e => e.src || e.href).join(' ');
  const PLATFORMS = {
    webflow: { name: 'Webflow', staging: /\.webflow\.io$/i, detect: () => document.documentElement.hasAttribute('data-wf-site') },
    wordpress: { name: 'WordPress', staging: /\.(wpengine\.com|wpenginepowered\.com|wpcomstaging\.com|kinsta\.cloud|pantheonsite\.io|flywheelsites\.com)$/i,
      detect: () => /^WordPress/i.test(metaGen) || /\/wp-(content|includes)\//.test(srcs()) },
    shopify: { name: 'Shopify', staging: /\.myshopify\.com$/i,
      detect: () => !!document.querySelector('meta[name="shopify-checkout-api-token"], meta[name="shopify-digital-wallet"]') || /cdn\.shopify\.com|\/cdn\/shop\//.test(srcs()) },
    framer: { name: 'Framer', staging: /\.(framer\.app|framer\.website|framer\.ai|framer\.photos)$/i,
      detect: () => /^Framer/i.test(metaGen) || !!document.querySelector('[data-framer-hydrate-v2], [data-framer-name]') || /framerusercontent\.com/.test(srcs()) },
    nextjs: { name: 'Next.js', staging: /\.(vercel\.app|netlify\.app)$/i,
      detect: () => !!document.getElementById('__NEXT_DATA__') || /\/_next\/static\//.test(srcs()) },
    wix: { name: 'Wix', staging: /\.(wixsite\.com|wixstudio\.io)$/i, detect: () => /^Wix/i.test(metaGen) },
    squarespace: { name: 'Squarespace', staging: /\.squarespace\.com$/i, detect: () => /Squarespace/i.test(metaGen) },
  };
  const PLATFORM = Object.keys(PLATFORMS).find(k => { try { return PLATFORMS[k].detect(); } catch (e) { return false; } }) || null;
  const PNAME = PLATFORM ? PLATFORMS[PLATFORM].name : '';
  const STAGING_ANY = new RegExp(Object.values(PLATFORMS).map(p => p.staging.source).join('|'), 'i');
  const isStagingHost = h => STAGING_ANY.test(h); // any builder's preview/staging domain

  // Where to fix it, per platform. Webflow steps live in GUIDE[kind].wf; the rest is here.
  // Missing entry = the generic Fix applies as is.
  const PFIX = {
    wordpress: {
      'h1-missing': 'In the block editor select the main heading → Block toolbar → H1. Themes often print the page title as H1: check Appearance → Editor → Templates.',
      'h1-extra': 'Usually the theme prints the title as H1 and the content adds another. Change the one in the content to H2 (block toolbar).',
      'img-alt': 'Media → Library → the image → Alternative Text. Already placed images keep their old alt: select the Image block → Alt text in the sidebar.',
      'img-oversized': 'Upload images near 2× display size. WordPress makes srcset sizes for the Image block; background images in Cover blocks get none.',
      'name': 'Icon-only buttons often come from the theme or a plugin. Add an aria-label in the block\'s Advanced → Additional CSS class is not enough: edit the template part or use a Custom HTML block.',
      'label': 'Form plugins (Contact Form 7, Gravity Forms, WPForms): turn on visible field labels in the form settings instead of placeholders.',
      'contrast': 'Appearance → Editor → Styles → Colors. Change the palette colour once so every block using it updates.',
      'focus-indicator': 'Appearance → Customize → Additional CSS (or theme.json): a:focus-visible, button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px }.',
      'lcp-lazy': 'WordPress lazy-loads images by default. Since 6.3 it skips the first image; page builders may not. In the Image block remove loading="lazy" for the hero, or exclude it in your speed plugin.',
      'lcp-slow': 'Exclude the hero image from lazy loading, preload it, and check the speed plugin (WP Rocket, LiteSpeed Cache) for delayed CSS that hides the first screen.',
      'meta-desc': 'Yoast / Rank Math box under the editor → Meta description. Without an SEO plugin WordPress outputs none.',
      'title': 'Settings → General → Site Title, and the SEO plugin\'s title template.',
      'lang': 'Settings → General → Site Language.',
      'og-image': 'Yoast / Rank Math → Social tab → Facebook image. Set a default in the plugin\'s Social settings.',
      'canonical-staging': 'Settings → General → WordPress Address and Site Address must be the live domain. Then search-replace the database (WP-CLI or a plugin).',
      'link-staging': 'Search-replace the staging host in the database (WP-CLI: wp search-replace old.host new.host).',
      'favicon': 'Appearance → Customize → Site Identity → Site Icon (512×512).',
      'tracker-before-consent': 'Load GA / Pixel through the consent plugin (Complianz, CookieYes) or Site Kit with Consent Mode, not pasted into header.php.',
      'cookie-before-consent': 'Move tracking snippets into the consent plugin\'s script blocker, then rerun the Consent check.',
      'no-consent': 'Install a consent plugin (Complianz, CookieYes) and let it block scripts until Accept.',
      'legal-missing': 'Settings → Privacy creates a Privacy Policy page. Link it in the footer menu (Appearance → Menus or the Footer template part).',
      'script-blocking': 'Most come from plugins. Use the speed plugin\'s Defer JS option, or dequeue the script on pages that don\'t need it.',
      'heavy-script': 'Find the plugin that adds it (the URL usually has /wp-content/plugins/<name>/). Load it only where needed (Asset CleanUp, Perfmatters).',
      'unused-code': 'Plugins often load everywhere. Unload per page with Asset CleanUp or Perfmatters.',
      'font-display': 'Self-host Google Fonts (theme.json fontFace or a plugin) and set font-display: swap.',
      'robots': 'Settings → Reading → "Discourage search engines" adds noindex and a blocking robots.txt: untick it on the live site.',
      'sitemap-broken': 'The SEO plugin builds the sitemap: exclude or redirect the page, then clear the plugin\'s cache.',
      'form-spam': 'Turn on the form plugin\'s honeypot, reCAPTCHA or Cloudflare Turnstile.',
      'sec-header': 'Add headers on the server or CDN (Cloudflare) or via a headers plugin; WordPress itself sends none.',
      'skip-link': 'Block themes add one automatically; classic themes need it in header.php: <a class="skip-link screen-reader-text" href="#main">Skip to content</a>.',
      'year-old': 'Edit the footer template part; use a dynamic year block or shortcode instead of typed text.',
      'jquery-dupe': 'A plugin or theme enqueues its own jQuery. Remove that copy and depend on WordPress\'s jquery handle.',
    },
    shopify: {
      'h1-missing': 'Online Store → Themes → Customize → the section with the main heading: set its heading tag, or edit the section .liquid file.',
      'img-alt': 'Products → product → media → Add alt text. For theme images: Customize → the image setting → Alt text.',
      'img-oversized': 'Use image_url with a width (e.g. | image_url: width: 1600) and image_tag with widths for srcset in the theme code.',
      'name': 'Icon buttons (cart, search, menu) live in the theme sections: add aria-label in header.liquid or the snippet.',
      'label': 'Edit the form snippet in the theme: every input needs a <label for>. Placeholders alone don\'t count.',
      'contrast': 'Customize → Theme settings → Colors: change the colour scheme once for every section.',
      'focus-indicator': 'Theme settings or base.css: :focus-visible { outline: 2px solid currentColor; outline-offset: 2px }.',
      'lcp-lazy': 'In the hero section\'s Liquid, render the first image with loading: \'eager\' and fetchpriority: \'high\'.',
      'lcp-slow': 'Eager-load the hero, remove unused apps (each adds scripts), and check Online Store → Themes → speed report.',
      'meta-desc': 'Products / pages / collections → Search engine listing → Edit → Description. Home: Online Store → Preferences.',
      'title': 'Search engine listing → Page title; home page in Online Store → Preferences.',
      'og-image': 'Online Store → Preferences → Social sharing image.',
      'canonical-staging': 'Settings → Domains → set the live domain as primary, so canonicals stop using .myshopify.com.',
      'link-staging': 'Search menus, pages and theme code for "myshopify.com" links and switch them to relative URLs.',
      'favicon': 'Customize → Theme settings → Logo → Favicon.',
      'tracker-before-consent': 'Use Shopify\'s Customer Privacy API: Settings → Customer privacy → cookie banner, and load pixels through Customer events.',
      'cookie-before-consent': 'Move pixels from theme.liquid into Settings → Customer events, which respects the consent banner.',
      'no-consent': 'Settings → Customer privacy → Cookie banner: turn it on for the regions you sell to.',
      'legal-missing': 'Settings → Policies: generate the policies and add them to the footer menu (Online Store → Navigation).',
      'script-blocking': 'Usually an app or code pasted into theme.liquid <head>. Remove leftover app snippets after uninstalling apps.',
      'heavy-script': 'Online Store → Apps: remove apps you don\'t use; uninstalled apps can leave code in theme.liquid.',
      'unused-code': 'Apps load on every page. Check each app\'s settings for page targeting, and remove leftover snippets.',
      'robots': 'Shopify generates robots.txt; customise it only through robots.txt.liquid in the theme.',
      'sitemap-broken': 'Shopify builds /sitemap.xml: unpublish the item or add a URL redirect in Online Store → Navigation → URL Redirects.',
      'form-spam': 'Online Store → Preferences → Spam protection: turn on hCaptcha for contact and signup forms.',
      'year-old': 'Footer section in Customize, or use {{ \'now\' | date: \'%Y\' }} in the footer Liquid.',
    },
    framer: {
      'h1-missing': 'Select the main heading → right panel → Text → Tag: H1.',
      'h1-extra': 'Select the extra heading → Text → Tag: H2. Check components and CMS pages too.',
      'img-alt': 'Select the image → Image → Alt text. For CMS images, set Alt Text on the CMS field.',
      'name': 'Select the icon link → Accessibility → Label (Framer\'s aria-label).',
      'contrast': 'Change the colour style in Assets → Colors so every use updates.',
      'lcp-lazy': 'Select the hero image → Image → Loading: Eager.',
      'meta-desc': 'Site Settings → General → Description, and per page: Page Settings → Description.',
      'title': 'Page Settings → Title.',
      'og-image': 'Site Settings → General → Social Preview, or per page.',
      'canonical-staging': 'Connect your domain in Site Settings → Domains and make it primary; Framer then canonicalises to it.',
      'link-staging': 'Replace pasted .framer.app/.framer.website URLs with page links (Link → Page).',
      'favicon': 'Site Settings → General → Favicon.',
      'tracker-before-consent': 'Use Framer\'s Cookie Banner component and put tracking in its consent-gated slots, not in Site Settings → Custom Code.',
      'no-consent': 'Insert → Cookie Banner, then move tracking code into it.',
      'script-blocking': 'Site Settings → Custom Code: move scripts to End of <body> and add defer.',
      'font-display': 'Framer serves its fonts with swap. Custom uploaded fonts: re-upload as WOFF2.',
      'robots': 'Site Settings → SEO → disable "Allow search engines to index" only on staging.',
      'year-old': 'Use a Code Component or the built-in Date variable instead of typed text.',
    },
    nextjs: {
      'h1-missing': 'Render one <h1> in the page component (app/…/page.tsx). Layout components shouldn\'t add another.',
      'img-alt': 'next/image requires alt: pass alt="" only for decorative images.',
      'img-oversized': 'Use next/image with sizes, e.g. sizes="(max-width: 768px) 100vw, 50vw", so the browser picks a smaller file.',
      'name': 'Add aria-label to icon-only <button>/<Link> in the component.',
      'label': 'Pair every input with <label htmlFor>; placeholders alone don\'t count.',
      'lcp-lazy': 'Give the hero next/image the priority prop (or preload + fetchPriority="high"); it is lazy by default.',
      'lcp-slow': 'priority on the hero image, server-render above-the-fold content, and move client-only widgets below it with next/dynamic.',
      'cls': 'next/image with width/height or fill + a sized parent; next/font to avoid font swap shifts.',
      'img-no-size': 'next/image needs width/height or fill inside a sized parent.',
      'meta-desc': 'export const metadata = { description: … } in the page or generateMetadata.',
      'title': 'export const metadata = { title: … }, with a title.template in the root layout.',
      'lang': '<html lang="en"> in app/layout.tsx.',
      'og-image': 'metadata.openGraph.images, or an opengraph-image.tsx file in the route.',
      'canonical-staging': 'Set metadataBase to the live URL and alternates.canonical; preview deployments should use noindex.',
      'link-staging': 'Use relative <Link href="/…"> instead of absolute preview URLs.',
      'favicon': 'Put icon.png / favicon.ico in the app folder.',
      'tracker-before-consent': 'Load analytics with next/script only after consent (strategy="afterInteractive" inside a consent check).',
      'script-blocking': 'Use next/script with strategy="afterInteractive" or "lazyOnload" instead of a raw <script> in the head.',
      'heavy-script': 'Load third-party scripts with next/script lazyOnload, or @next/third-parties.',
      'unused-code': 'Split client components with next/dynamic and check the bundle with @next/bundle-analyzer.',
      'font-display': 'next/font sets swap and self-hosts the files.',
      'robots': 'app/robots.ts: allow the live host, disallow preview deployments.',
      'sitemap-broken': 'app/sitemap.ts builds it: filter out drafts and redirected slugs.',
      'sec-header': 'headers() in next.config.js or middleware; on Vercel also vercel.json headers.',
      'year-old': 'new Date().getFullYear() in the footer component.',
    },
  };

  // guides for the platform checks below (the generic GUIDE lives above)
  Object.assign(GUIDE, {
    'wp-generator': { t: 'WordPress version shown in the page', why: 'The exact version tells bots which known vulnerabilities to try first.', fix: 'Remove the generator meta tag (remove_action(\'wp_head\', \'wp_generator\') or a security plugin) and keep WordPress updated.', wcag: null },
    'wp-xmlrpc': { t: 'XML-RPC endpoint advertised', why: 'xmlrpc.php is a common target for password guessing and DDoS amplification. Most sites don\'t need it.', fix: 'Disable XML-RPC (security plugin, or block /xmlrpc.php on the server) unless the Jetpack or mobile app needs it.', wcag: null },
    'wp-default-content': { t: 'WordPress sample content left', why: '"Hello world!", "Sample Page" or "Just another WordPress site" tell visitors the site isn\'t finished.', fix: 'Delete the sample post and page, and set a real tagline in Settings → General.', wcag: null },
    'wp-jquery-migrate': { t: 'jQuery Migrate loaded', why: 'A compatibility layer for old jQuery code, about 10 KB on every page. Modern themes don\'t need it.', fix: 'Test without it (a performance plugin can remove it), and update plugins that depend on it.', wcag: null },
    'wp-uncategorized': { t: '"Uncategorized" category is public', why: 'An "Uncategorized" archive looks unfinished and makes a thin page in search.', fix: 'Rename the default category in Posts → Categories and move posts into real categories.', wcag: null },
    'shop-powered': { t: '"Powered by Shopify" link is showing', why: 'Looks like a default theme and links visitors away from the store.', fix: 'Online Store → Themes → Edit default theme content → search "Powered by Shopify" and clear it, or remove {{ powered_by_link }} from the footer.', wcag: null },
    'framer-badge': { t: '"Made in Framer" badge is showing', why: 'Looks unfinished on a client site and links visitors away.', fix: 'Site Settings → General → turn off the Framer badge (paid plans).', wcag: null },
    'next-dev': { t: 'Development build is live', why: 'A dev build is slow, shows error overlays to visitors and exposes source code.', fix: 'Deploy the output of next build and run next start, never next dev.', wcag: null },
    'next-data-large': { t: 'Large page data (__NEXT_DATA__)', why: 'Everything in __NEXT_DATA__ is downloaded and parsed before the page becomes interactive.', fix: 'Return only the fields the page renders from getStaticProps / getServerSideProps, or move to the App Router with server components.', wcag: null },
  });

  // platform hygiene beyond Webflow (Webflow's own checks sit in scan()); add(cat, sev, el, msg, tag, kind)
  function platformChecks(add, mine, vis, text) {
    const linkText = re => [...document.querySelectorAll('a[href]')].filter(a => !mine(a) && vis(a) && re.test(text(a)));
    if (PLATFORM === 'wordpress') {
      if (/WordPress\s+\d/i.test(metaGen)) add('security', 'warn', null, `Generator meta tag: "${metaGen.slice(0, 40)}"`, null, 'wp-generator');
      const rpc = document.querySelector('link[rel="pingback"][href*="xmlrpc.php"], link[rel="EditURI"][href*="xmlrpc.php"]');
      if (rpc) add('security', 'warn', null, `Advertised in <head>: ${rpc.getAttribute('href').replace(/^https?:\/\//, '').slice(0, 60)}`, null, 'wp-xmlrpc');
      const hello = [...document.querySelectorAll('h1, h2, h3, .entry-title, .wp-block-post-title')].find(h => !mine(h) && /^Hello world!?$/i.test(text(h)));
      if (hello) add('content', 'warn', hello, 'Sample post "Hello world!"', 'Hello world', 'wp-default-content');
      const tag = [...document.querySelectorAll('.site-description, .wp-block-site-tagline, p')].find(p => !mine(p) && /^Just another WordPress site$/i.test(text(p)));
      if (tag) add('content', 'warn', tag, 'Default tagline "Just another WordPress site"', 'tagline', 'wp-default-content');
      linkText(/^Sample Page$/i).slice(0, 1).forEach(a => add('content', 'warn', a, 'Link to the default "Sample Page"', 'Sample Page', 'wp-default-content'));
      if (/jquery-migrate(\.min)?\.js/.test(srcs())) add('performance', 'warn', null, 'jquery-migrate.js is loaded', null, 'wp-jquery-migrate');
      const unc = [...document.querySelectorAll('a[href*="/category/uncategorized"]')].find(a => !mine(a) && vis(a));
      if (unc) add('content', 'warn', unc, 'Link to the "Uncategorized" archive', 'Uncategorized', 'wp-uncategorized');
    }
    if (PLATFORM === 'shopify') linkText(/^Powered by Shopify$/i).slice(0, 1).forEach(a => add('platform', 'warn', a, '"Powered by Shopify" in the footer', 'Powered by', 'shop-powered'));
    if (PLATFORM === 'framer') { const b = document.getElementById('__framer-badge-container'); if (b && b.getClientRects().length) add('platform', 'warn', b, '"Made in Framer" badge is showing', 'badge', 'framer-badge'); }
    if (PLATFORM === 'nextjs') {
      const nd = document.getElementById('__NEXT_DATA__');
      if (nd) {
        const n = nd.textContent.length;
        if (/"buildId"\s*:\s*"development"/.test(nd.textContent.slice(0, 4000)) && !LOCAL) add('platform', 'error', null, 'buildId is "development" on a public host', null, 'next-dev');
        if (n > 128 * 1024) add('performance', 'warn', null, `__NEXT_DATA__ is ${kb(n)} (Next.js warns above 128 KB)`, kb(n), 'next-data-large');
      }
    }
  }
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

  // ---------- page audit (Page tab) ----------
  function pageAudit() {
    const meta = n => ((document.querySelector(`meta[name="${n}"]`) || {}).content || '').trim();
    const og = n => ((document.querySelector(`meta[property="${n}"]`) || {}).content || '').trim();
    const rows = [];
    const row = (sec, k, v, st, hint) => rows.push({ sec, k, v, st, hint });
    const title = document.title.trim(), desc = meta('description'), robots = meta('robots');
    row('SEO', 'Title', title ? `${short(title, 60)} · ${title.length} chars` : 'missing', !title ? 'bad' : title.length > 60 || title.length < 15 ? 'warn' : 'ok', '15–60 characters');
    row('SEO', 'Meta description', desc ? `${desc.length} chars` : 'missing', !desc ? 'bad' : desc.length < 70 || desc.length > 160 ? 'warn' : 'ok', '70–160 characters');
    row('SEO', 'Indexing', /noindex/i.test(robots) ? 'noindex — hidden from Google' : 'indexable', /noindex/i.test(robots) ? (STAGING ? 'info' : 'bad') : 'ok', STAGING ? 'Staging domains are often noindex on purpose — fine' : 'Search engines can index this page — make sure that is intended');
    const canon = (document.querySelector('link[rel="canonical"]') || {}).href || '';
    const canonStaging = !STAGING && canon && isStagingHost((() => { try { return new URL(canon, location.href).hostname; } catch (e) { return ''; } })()); // same rule as the Blocker, so the two never disagree
    row('SEO', 'Canonical', canon ? short(canon.replace(/^https?:\/\//, ''), 44) : 'not set', canonStaging ? 'bad' : canon ? 'ok' : 'warn', canonStaging ? 'Points to the staging domain — see the Blocker in Issues' : 'Prevents duplicate-content issues');
    row('SEO', 'Social image', og('og:image') ? 'set' : 'missing', og('og:image') ? 'ok' : 'warn', 'Shown when the link is shared');
    row('SEO', 'Language', document.documentElement.lang || 'missing', document.documentElement.lang ? 'ok' : 'bad', '');
    const h1 = [...document.querySelectorAll('h1')].filter(h => !mine(h) && vis(h));
    row('SEO', 'H1', h1.length ? `${h1.length} · "${short(text(h1[0]), 40)}"` : 'none', h1.length === 1 ? 'ok' : h1.length ? 'warn' : 'bad', 'Exactly one');

    const res = performance.getEntriesByType('resource'), nav = performance.getEntriesByType('navigation')[0];
    const known = res.filter(r => r.transferSize > 0 || r.encodedBodySize > 0);
    const bytes = known.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) + ((nav && nav.transferSize) || 0);
    row('Performance', 'Requests', String(res.length + 1), res.length > 120 ? 'warn' : 'ok', 'Fewer is faster');
    row('Performance', 'Page weight', kb(bytes) + (known.length < res.length ? ` + ${res.length - known.length} unmeasured` : ''), bytes > 4194304 ? 'bad' : bytes > 2097152 ? 'warn' : 'ok', 'Under ~2 MB is good. Cross-origin files may not report size');
    const big = res.filter(r => /\.(png|jpe?g|webp|avif|gif)(\?|$)/i.test(r.name) && r.encodedBodySize > 0).sort((a, b) => b.encodedBodySize - a.encodedBodySize).slice(0, 3);
    big.forEach((r, i) => row('Performance', i ? '' : 'Heaviest images', `${kb(r.encodedBodySize)} · ${short(dec(r.name.split('/').pop().split('?')[0]), 34)}`, r.encodedBodySize > 512000 ? 'warn' : 'ok', ''));
    if (nav) row('Performance', 'Load (this visit)', `DOM ready ${Math.round(nav.domContentLoadedEventEnd)} ms · full ${Math.round(nav.loadEventEnd)} ms`, nav.loadEventEnd > 4000 ? 'warn' : 'ok', 'Your connection, your cache');
    row('Performance', 'DOM elements', String(document.getElementsByTagName('*').length), document.getElementsByTagName('*').length > 3000 ? 'warn' : 'ok', 'Over ~3000 slows rendering');

    const src = [...document.scripts].map(s => s.src).concat([...document.querySelectorAll('link[href], iframe[src]')].map(l => l.href || l.src)).join(' ');
    const LIBS = [...Object.values(PLATFORMS).map(p => [p.name, () => p === PLATFORMS[PLATFORM]]), ['jQuery', () => /jquery/i.test(src)], ['GSAP', () => /gsap|greensock/i.test(src)], ['ScrollTrigger', () => /ScrollTrigger/i.test(src)],
      ['Finsweet Attributes', () => /finsweet|fs-attributes|@finsweet/i.test(src) || !!document.querySelector('[fs-list-element],[fs-cmsfilter-element],[fs-cmsload-element]')], ['Lenis', () => /lenis/i.test(src)], ['Swiper', () => /swiper/i.test(src)], ['Splide', () => /splide/i.test(src)],
      ['Lottie', () => /lottie/i.test(src) || !!document.querySelector('[data-animation-type="lottie"]')], ['Google Tag Manager', () => /googletagmanager\.com\/gtm/i.test(src)], ['Google Analytics', () => /gtag\/js|google-analytics/i.test(src)],
      ['HubSpot', () => /hs-scripts|hubspot/i.test(src)], ['Hotjar', () => /hotjar/i.test(src)], ['Intercom', () => /intercom/i.test(src)], ['YouTube / Vimeo', () => /youtube|vimeo/i.test(src)],
      ['Lumos (u- classes)', () => document.querySelectorAll('[class^="u-"], [class*=" u-"]').length >= 5], ['Client-First', () => !!document.querySelector('.padding-global, .container-large')]];
    const found = LIBS.filter(([, t]) => { try { return t(); } catch { return false; } }).map(([n]) => n);
    row('Tech', 'Detected', found.length ? found.join(', ') : 'nothing recognisable', 'info', '');
    const fonts = [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '')))];
    if (design) {
      row('Design', 'Font sizes', `${design.sizes.length} · ${short(design.sizes.join(', '), 80)}`, design.sizes.length > 10 ? 'warn' : 'ok', 'A tidy type scale has about 6–10');
      row('Design', 'Colours', `${design.colors} text and background colours`, design.colors > 16 ? 'warn' : 'ok', 'Near-identical ones are listed under Issues → Design consistency');
    }
    row('Tech', 'Console errors', pageLogs ? (pageLogs.length ? `${pageLogs.length} while loading` : 'none while loading') : 'not captured', pageLogs ? (pageLogs.some(l => l.type === 'js') ? 'bad' : pageLogs.length ? 'warn' : 'ok') : 'info', pageLogs ? '' : 'Reload & scan records errors from the first byte');
    row('Tech', 'Fonts loaded', fonts.length ? short(fonts.join(', '), 70) : 'system fonts only', fonts.length > 4 ? 'warn' : 'info', fonts.length > 4 ? 'Each font file is a request' : '');
    return rows;
  }

  // ---------- UI ----------
  const CATS = [
    ['contrast', 'Contrast'], ['images', 'Images'], ['links', 'Links & buttons'], ['forms', 'Forms'], ['headings', 'Headings'],
    ['layout', 'Layout'], ['keyboard', 'Keyboard'], ['motion', 'Motion'], ['performance', 'Performance'], ['aria', 'ARIA'], ['structure', 'Structure'], ['overflow', 'Overflow & reflow'], ['content', 'Leftover content'], ['platform', PNAME ? PNAME + ' hygiene' : 'Platform'], ['design', 'Design consistency'], ['errors', 'Console & network'], ['privacy', 'Tracking & cookies'], ['security', 'Security'], ['code', 'Custom code'], ['legal', 'Legal pages'], ['page', 'Page & SEO'], ['wcag', 'Other WCAG'],
  ];

  // compact, serialisable summary of a run — used for "compared to last run" and the site audit
  function summary(list) {
    const real = list.filter(i => i.sev !== 'info'), kinds = {};
    real.forEach(i => { const k = kinds[i.kind] || (kinds[i.kind] = { n: 0, sev: i.sev, cat: i.cat, t: (guideFor(i.kind) || {}).t || i.msg, occ: [] }); k.n++; if (i.sev === 'error') k.sev = 'error';
      if (k.occ.length < 10) k.occ.push({ msg: short(i.msg, 160), sel: i.el && i.el.isConnected ? selector(i.el) : '' }); }); // where: the site report lists every place
    return { platform: PLATFORM, url: location.href, path: location.pathname, title: document.title, at: Date.now(), score: score(list), errors: real.filter(i => i.sev === 'error').length, warns: real.filter(i => i.sev === 'warn').length, kinds,
      seo: pageAudit().filter(r => r.sec === 'SEO' && (r.st === 'bad' || r.st === 'warn')).map(r => `${r.k}: ${r.v}`),
    desc: ((document.querySelector('meta[name="description"]') || {}).content || '').trim(),
    og: shareData().img,
    links: [...new Set([...document.querySelectorAll('a[href]')].filter(a => !mine(a) && a.origin === location.origin).map(a => a.pathname.replace(/\/$/, '') || '/'))].slice(0, 800) };
  }
  if (HEADLESS) {
    self.__qaScan = async () => { await cssLoad; await ignLoad; let list = scan(); if (AXE) list = list.concat(await runAxe()); return summary(unignored(list)); };
    return;
  }
  host.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647'; // all:initial first, or it wipes the rest
  const root = host.attachShadow({ mode: 'open' });
  const ico = (d, w = 14) => `<svg width="${w}" height="${w}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    logo: ico('<rect x="3" y="3" width="10" height="10" rx="2.5"/><circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none"/>', 12),
    target: ico('<circle cx="8" cy="8" r="5"/><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"/>'),
    dock: ico('<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M9.5 3v10"/>'),
    min: ico('<path d="M3.5 8h9"/>'), max: ico('<path d="M8 3.5v9M3.5 8h9"/>'), x: ico('<path d="M4 4l8 8M12 4l-8 8"/>'),
    back: ico('<path d="M10 3.5L5.5 8l4.5 4.5"/>'), chev: ico('<path d="M6 4l4 4-4 4"/>', 12),
    eye: ico('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>'),
    copy: ico('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>', 13),
    ban: ico('<circle cx="8" cy="8" r="5.5"/><path d="M4.2 11.8l7.6-7.6"/>', 13),
    search: ico('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>', 13),
    check: ico('<path d="M3.5 8.5l3 3 6-7"/>', 14),
    kbd: ico('<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 7h1M7.5 7h1M11 7h1M5 10h6"/>'),
    hist: ico('<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.6h2.6"/><path d="M8 5v3.2l2 1.3"/>'),
    brand: ico('<rect x="2" y="2.5" width="12" height="11" rx="2"/><circle cx="6" cy="6.5" r="1.3"/><path d="M14 11l-3.5-3.5L4 13.5"/>'),
    spark: ico('<path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.8 1.8M10.2 10.2 12 12M12 4l-1.8 1.8M5.8 10.2 4 12"/>'),
    down: ico('<path d="M4 6l4 4 4-4"/>', 12),
    cmd: ico('<path d="M5.5 2.5a1.5 1.5 0 1 0 0 3h1.5v-1.5a1.5 1.5 0 0 0-1.5-1.5zM10.5 2.5a1.5 1.5 0 1 1 0 3h-1.5v-1.5a1.5 1.5 0 0 1 1.5-1.5zM5.5 13.5a1.5 1.5 0 1 1 0-3h1.5v1.5a1.5 1.5 0 0 1-1.5 1.5zM10.5 13.5a1.5 1.5 0 1 0 0-3h-1.5v1.5a1.5 1.5 0 0 0 1.5 1.5zM7 5.5h2v5H7z"/>'),
    refresh: ico('<path d="M13 3.5v3h-3"/><path d="M12.6 6.5A5 5 0 1 0 13 9"/>', 13),
    doc: ico('<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3M6.2 8.5h4M6.2 11h4"/>'),
    up: ico('<path d="M4 10l4-4 4 4"/>', 12),
    play: ico('<path d="M5 3.5l7 4.5-7 4.5z"/>', 12),
    sim: ico('<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11" /><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" stroke="none"/>'),
  };
  const proPill = '<span class="pro">Pro</span>';
  const MOD = /Mac|iP(hone|ad)/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl+';
  // severity: a shape and a colour, so colour is never the only signal (WCAG 1.4.1)
  const SEV = {
    blocker: '<svg class="sv sv-blocker" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6 15 14H1z" fill="currentColor"/><path d="M8 6v3.6" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".95" fill="var(--bg)"/></svg>',
    fix: '<svg class="sv sv-fix" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" fill="currentColor"/></svg>',
    polish: '<svg class="sv sv-polish" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  };
  root.innerHTML = `<style>
:host{all:initial;
  /* ---- design tokens (docs/design-system.md) ----
     neutrals and accents follow Radix Colors' 12-step roles: 1–2 backgrounds, 3–5 interactive fills, 6–8 borders, 9–10 solid, 11–12 text.
     every text/background pair is checked by test/tokens.mjs (WCAG AA 4.5:1, non-text 3:1) */
  --g1:#fcfcfd;--g2:#f9f9fb;--g3:#f0f0f3;--g4:#e8e8ec;--g5:#e0e1e6;--g6:#d9d9e0;--g7:#cdced6;--g8:#b9bbc6;--g9:#80838d;--g11:#5d6168;--g12:#1c2024;
  --bg:#fff;--bg2:var(--g2);--hv:var(--g3);--act:var(--g4);--ln:var(--g5);--ln2:var(--g7);--ctl:var(--g9);
  --tx:var(--g12);--tx2:#363a40;--mu:var(--g11);--mu2:#646870;
  --ac:#4c4cc9;--ac-s:#5b5bd6;--ac-bg:#f0f1fe;--ac-bg2:#e6e7ff;--on-ac:#fff;
  --er:#c42b30;--er-bg:#feebec;--er-s:#e5484d;--wa:#975a00;--wa-bg:#fff4d6;--wa-s:#c27c00;--po:#0d6fc4;--po-bg:#e9f3fd;--po-s:#0090ff;--ok:#1d7a50;--ok-bg:#e6f6eb;--ok-s:#30a46c;
  --ring:#5b5bd6;--shade:rgb(16 18 27 / .32);
  --sh:0 0 0 1px rgb(16 18 27 / .07),0 1px 2px rgb(16 18 27 / .04),0 8px 16px -4px rgb(16 18 27 / .08),0 24px 48px -12px rgb(16 18 27 / .18);
  --sh-pop:0 0 0 1px rgb(16 18 27 / .08),0 12px 32px -6px rgb(16 18 27 / .22);
  /* type 11/12/13/14/16/22, spacing 4/8/12/16/24, radii 4/6/8/12 */
  --t11:11px;--t12:12px;--t13:13px;--t14:14px;--t16:16px;--t22:22px;
  --s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;
  --r1:4px;--r2:6px;--r3:8px;--r4:12px;
  /* motion: Material 3 durations and easings */
  --d1:100ms;--d2:200ms;--d3:250ms;--e1:cubic-bezier(.2,0,0,1);--e-in:cubic-bezier(.05,.7,.1,1);--e-out:cubic-bezier(.3,0,.8,.15);
  --f:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;--mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:host{
  --g1:#111113;--g2:#18191b;--g3:#212225;--g4:#272a2d;--g5:#2e3135;--g6:#363a3f;--g7:#43484e;--g8:#5a6169;--g9:#7d828b;--g11:#b0b4ba;--g12:#edeef0;
  --bg:#18191b;--bg2:#1d1e21;--hv:#25272a;--act:#2c2f33;--ln:#2e3135;--ln2:#43484e;--ctl:#7d828b;
  --tx:var(--g12);--tx2:#d5d7da;--mu:var(--g11);--mu2:#9fa3aa;
  --ac:#a8a4ff;--ac-s:#5b5bd6;--ac-bg:#202248;--ac-bg2:#262a65;--on-ac:#fff;
  --er:#ff8f8b;--er-bg:#3b1219;--er-s:#e5484d;--wa:#f5c044;--wa-bg:#302008;--wa-s:#f5a524;--po:#70b8ff;--po-bg:#0d2847;--po-s:#0090ff;--ok:#4cd395;--ok-bg:#132d21;--ok-s:#30a46c;
  --ring:#8b87ff;--shade:rgb(0 0 0 / .5);
  --sh:0 0 0 1px rgb(255 255 255 / .09),0 8px 16px -4px rgb(0 0 0 / .4),0 24px 48px -12px rgb(0 0 0 / .6);
  --sh-pop:0 0 0 1px rgb(255 255 255 / .1),0 12px 32px -6px rgb(0 0 0 / .6)}}
*{box-sizing:border-box;margin:0}
:host,*,*::before,*::after{forced-color-adjust:none} /* Tests → Forced colors must change the page, not the overlay */
svg{display:block;flex:none}
/* ---------- on the page ---------- */
.layer,.tl{position:absolute;top:0;left:0;pointer-events:none}
.m{position:absolute;border:1.5px solid var(--c);border-radius:3px;background:color-mix(in srgb,var(--c) 7%,transparent)}
.m.mk-blocker{--c:#e5484d}.m.mk-fix{--c:#e8930c}.m.mk-polish{--c:#0090ff}.m.info{--c:#5b5bd6;border-style:dashed;border-width:1px;background:none}
.m.flash{animation:flash 1.4s var(--e1)}
@keyframes flash{0%,40%{box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 30%,transparent)}100%{box-shadow:0 0 0 0 transparent}}
.t{display:none}
.spot{position:absolute;border-radius:5px;pointer-events:none;box-shadow:0 0 0 2px #5b5bd6,0 0 0 6px rgb(91 91 214 / .24);transition:left var(--d2) var(--e1),top var(--d2) var(--e1),width var(--d2) var(--e1),height var(--d2) var(--e1),box-shadow var(--d2)}
.spot.dim{box-shadow:0 0 0 2px #5b5bd6,0 0 0 100vmax rgb(10 10 20 / .3)}
.spot[hidden],.hov[hidden]{display:none}
.hov{position:absolute;pointer-events:none;border:1.5px solid #5b5bd6;border-radius:3px;background:rgb(91 91 214 / .08)}
.hov.has{border-color:#e5484d;background:rgb(229 72 77 / .08)}
.hov span{zoom:var(--z,1);position:absolute;left:-1.5px;bottom:calc(100% + 6px);max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:500 12px/1 var(--f);padding:7px 9px;border-radius:6px;background:#1c2024;color:#fff;box-shadow:0 4px 14px rgb(0 0 0 / .22)}
.hov.low span{bottom:auto;top:calc(100% + 6px)}
.tl span{position:absolute;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#5b5bd6;color:#fff;font:600 10.5px/18px var(--f);text-align:center;box-shadow:0 0 0 2px #fff;transform:translate(-40%,-40%)}
.tl span.bad{background:#e5484d}
/* ---------- panel ---------- */
.p{zoom:var(--z,1);position:fixed;top:12px;right:12px;width:min(var(--pw,400px),calc((100vw - 24px * var(--z,1)) / var(--z,1)));height:min(760px,calc((100vh - 24px * var(--z,1)) / var(--z,1)));display:flex;flex-direction:column;
  background:var(--bg);color:var(--tx);border-radius:var(--r4);box-shadow:var(--sh);font:400 var(--t13)/1.45 var(--f);letter-spacing:-.006em;-webkit-font-smoothing:antialiased;font-feature-settings:"cv11","ss01";pointer-events:auto;overflow:hidden;overflow-wrap:anywhere;animation:enter var(--d3) var(--e-in)}
.p.left{right:auto;left:12px}
@keyframes enter{from{opacity:0;transform:translateY(-6px) scale(.99)}}
.p.min{height:auto}.p.min .body{display:none}.p.min .ttl b{display:none}.p:focus{outline:none}
.p.insub .hl,.p.insub .status{display:none} /* a detail view gets the height: the verdict is one Back away */
button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0;text-align:left}
button:focus-visible,input:focus-visible,a:focus-visible,summary:focus-visible,[tabindex]:not(.p):focus-visible{outline:2px solid var(--ring);outline-offset:-2px;border-radius:var(--r2)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 11px;border-radius:var(--r2);border:1px solid var(--ln2);background:var(--bg);font-weight:500;font-size:12.5px;white-space:nowrap;box-shadow:0 1px 0 rgb(16 18 27 / .04);transition:background var(--d1) var(--e1),border-color var(--d1) var(--e1)}
.btn:hover{background:var(--hv);border-color:var(--ctl)}
.btn:active{background:var(--act)}
.btn:disabled{opacity:.5;cursor:default}
.btn.pri{background:var(--tx);border-color:var(--tx);color:var(--bg)}
.btn.pri:hover{background:var(--tx2);border-color:var(--tx2)}
.btn:focus-visible{outline-offset:2px}
a.btn{text-decoration:none}
.btn.sm{height:26px;padding:0 9px;font-size:12px}
.bgrp{display:inline-flex}.bgrp .btn+.btn{margin-left:-1px}.bgrp .btn:first-child{border-radius:var(--r2) 0 0 var(--r2)}.bgrp .btn:last-child{border-radius:0 var(--r2) var(--r2) 0}.bgrp .btn:focus-visible{position:relative;z-index:1}
.ic{width:28px;height:28px;display:grid;place-items:center;border-radius:var(--r2);color:var(--mu);transition:background var(--d1),color var(--d1)}
.ic:hover{background:var(--hv);color:var(--tx)}
.ic:active{background:var(--act)}
.ic[aria-pressed=true]{background:var(--ac-bg2);color:var(--ac)}
.link{color:var(--ac);font-size:12px;font-weight:500;text-decoration:none;border-radius:var(--r1)}
.link:hover{text-decoration:underline;text-underline-offset:2px}
/* header */
.hd{display:flex;align-items:center;gap:var(--s2);min-height:48px;padding:var(--s2) var(--s2) var(--s2) var(--s3);border-bottom:1px solid var(--ln)}
.logo{width:24px;height:24px;border-radius:7px;background:linear-gradient(140deg,#6e6ade,#4c4cc9);color:#fff;display:grid;place-items:center;flex:none;box-shadow:inset 0 0 0 1px rgb(255 255 255 / .15)}
.ttl{flex:1;min-width:0;line-height:1.25}
.ttl b{font-weight:600;font-size:var(--t13);letter-spacing:-.01em}
.ttl small{display:block;font-size:var(--t12);color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini{display:none;gap:10px;font-size:var(--t12);color:var(--tx2);font-weight:500;font-variant-numeric:tabular-nums}
.p.min .mini{display:flex}
.mini i,.dot{display:inline-block;width:7px;height:7px;border-radius:50%;flex:none}
.mini span{display:inline-flex;align-items:center;gap:4px}
.hic{display:flex;align-items:center;gap:2px}
.hic .sep{width:1px;height:16px;background:var(--ln);margin:0 3px}
.b-blocker{background:var(--er)}.b-fix{background:var(--wa)}.b-polish{background:var(--po)}
.sv-blocker{color:var(--er-s)}.sv-fix{color:var(--wa-s)}.sv-polish{color:var(--po)}
.sv{flex:none;display:block}
.nav>svg.sv-blocker,.gh>svg.sv-blocker{color:var(--er-s)}.nav>svg.sv-fix,.gh>svg.sv-fix{color:var(--wa-s)}.nav>svg.sv-polish,.gh>svg.sv-polish{color:var(--po)}
.fr .sv,.sev .sv{display:inline-block;vertical-align:-1px;margin-right:3px}
.chips{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.chips:empty{display:none}
.chip{display:inline-flex;align-items:center;gap:4px;font-size:var(--t11);font-weight:600;padding:2px 7px;border-radius:99px;background:var(--ac-bg2);color:var(--ac)}
.chips::before{content:"Simulating";font-size:var(--t11);font-weight:600;color:var(--mu);margin-right:2px}
.body{display:flex;flex-direction:column;min-height:0;flex:1}
/* health: verdict + priority counts */
.hl{display:grid;gap:10px;padding:var(--s3) var(--s3) var(--s2)}
.verdict{display:flex;align-items:center;gap:var(--s3);min-height:40px}
.ring{position:relative;width:40px;height:40px;flex:none;color:var(--mu2)}
.ring svg{width:40px;height:40px;transform:rotate(-90deg)}
.ring .trk{stroke:var(--hv)}
.ring .val{stroke:currentColor;transition:stroke-dashoffset 600ms var(--e1)}
.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--t13);font-weight:650;color:var(--tx);font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.verdict.blocked .ring{color:var(--er-s)}.verdict.blocked .trk{stroke:color-mix(in srgb,var(--er-s) 22%,var(--bg))}.verdict.almost .trk{stroke:color-mix(in srgb,var(--wa-s) 22%,var(--bg))}.verdict.ready .trk{stroke:color-mix(in srgb,var(--ok-s) 22%,var(--bg))}.verdict.almost .ring{color:var(--wa-s)}.verdict.ready .ring{color:var(--ok-s)}
.vtx{flex:1;min-width:0;display:grid;gap:1px}
.vtx b{font-size:15px;font-weight:600;letter-spacing:-.015em;line-height:1.25}
.vtx small{font-size:var(--t12);color:var(--mu)}
.verdict.scanning .ring svg{animation:spin 1s linear infinite}
.verdict.scanning .ring .val{stroke-dashoffset:88!important}
.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s1);padding:3px;border-radius:var(--r3);background:var(--bg2);border:1px solid var(--ln)}
.stat{display:flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 8px;min-width:0;border-radius:var(--r2);transition:background var(--d1) var(--e1),box-shadow var(--d1)}
.stat:hover{background:var(--hv)}
.stat:focus-visible{outline-offset:2px}
.stat[aria-pressed=true]{background:var(--ac-bg2);box-shadow:inset 0 0 0 1.5px var(--ac-s)}.stat[aria-pressed=true] span{color:var(--ac)}
.stat b{flex:none;font-size:var(--t14);font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1}
.stat span{font-size:var(--t12);color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.stat.zero b,.stat.zero span{color:var(--mu2)}.stat.zero svg{color:var(--ctl)}
.status{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;padding:0 var(--s3) var(--s2);font-size:var(--t12);color:var(--mu)}
.status:has(.busy:empty):has(.delta[hidden]):has(.chips:empty){display:none}
.busy{display:inline-flex;align-items:center;gap:6px;color:var(--tx2)}
.busy:empty{display:none}
.busy::before{content:"";width:11px;height:11px;border-radius:50%;border:1.5px solid var(--ln2);border-top-color:var(--ac-s);animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.delta{color:var(--mu);border-radius:var(--r1)}.delta b{color:var(--ok);font-weight:600}.delta:hover{color:var(--tx)}
#scoretxt{display:none}
/* tabs */
.tabs{position:relative;z-index:3;display:flex;gap:var(--s1);padding:0 var(--s1);border-bottom:1px solid var(--ln);background:var(--bg);box-shadow:0 2px 0 var(--bg)} /* covers a subpixel bleed of scrolled rows */
.tab{position:relative;display:inline-flex;align-items:center;gap:5px;height:38px;padding:0 var(--s2);color:var(--mu);font-weight:500;border-radius:var(--r2) var(--r2) 0 0;transition:color var(--d1)}
.tab:hover{color:var(--tx)}
.tab::after{content:"";position:absolute;left:var(--s2);right:var(--s2);bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:transparent;transition:background var(--d2) var(--e1)}
.tab[aria-selected=true]{color:var(--tx)}
.tab[aria-selected=true]::after{background:var(--tx)}
.tab:focus-visible{outline-offset:-4px}
.tab span{min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:var(--hv);color:var(--mu);font-size:var(--t11);font-weight:600;line-height:18px;text-align:center;font-variant-numeric:tabular-nums}
.tab span:empty{display:none}
.pane{overflow:auto;min-height:0;flex:1;padding:0 var(--s2) var(--s4);scrollbar-width:thin;scrollbar-color:var(--ln2) transparent;scroll-padding:12px 0}
#p-issues{scroll-padding-top:calc(var(--barh,84px) + 44px)}#p-detail{scroll-padding-top:120px}
.pane[hidden]{display:none}
.sh{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 8px 4px;font-size:var(--t12);font-weight:600;color:var(--mu)}
.sh .n{font-weight:400;color:var(--mu2);font-variant-numeric:tabular-nums}
.note{padding:4px 8px;color:var(--mu);font-size:12.5px}
/* rows */
.nav{position:relative;display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:7px 10px;border-radius:var(--r2);transition:background var(--d1)}
.nav:hover{background:var(--hv)}
.nav:focus-visible{background:var(--hv);outline:none;box-shadow:inset 0 0 0 2px var(--ring)}
.kt{flex:1;min-width:0;display:grid;gap:1px}
.kt span{font-weight:500;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kt small{font-size:var(--t12);color:var(--mu2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.n{font-size:var(--t12);color:var(--mu);font-variant-numeric:tabular-nums}
.nav>.n{min-width:20px;height:18px;padding:0 6px;border-radius:99px;background:var(--hv);line-height:18px;text-align:center;font-weight:500}
.nav:hover>.n,.nav:focus-visible>.n{background:var(--bg)}
.nav>svg{color:var(--mu2)}
.nav>svg:last-child{opacity:.6;transition:transform var(--d1) var(--e1),opacity var(--d1)}
.nav:hover>svg:last-child{opacity:1;transform:translateX(2px)}
/* issues toolbar */
.bar{display:grid;gap:var(--s2);padding:var(--s3) var(--s1) var(--s2);position:sticky;top:0;background:var(--bg);z-index:2}
#groups .gh{top:var(--barh,84px)} /* group headers stick under the search bar */
.search{position:relative;flex:1;min-width:0}
.search svg{position:absolute;left:10px;top:9px;color:var(--mu2)}
.search input{width:100%;height:32px;padding:0 30px;border-radius:var(--r3);border:1px solid var(--ctl);background:var(--bg);color:var(--tx);font:inherit;font-size:var(--t13);transition:border-color var(--d1),box-shadow var(--d1)}
.search input:hover{border-color:var(--tx2)}
.search input:focus-visible{outline:none;border-color:var(--ring);box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 25%,transparent)}
.search input::placeholder{color:var(--mu2)}
.search input::-webkit-search-cancel-button{display:none}
.search kbd{position:absolute;right:8px;top:8px;font:500 11px/14px var(--mono);color:var(--mu2);border:1px solid var(--ln2);border-radius:var(--r1);padding:0 4px}
.search input:not(:placeholder-shown)~kbd{display:none}
.row-b{display:flex;align-items:center;justify-content:space-between;gap:8px}
.seg{display:flex;gap:2px;padding:2px;border-radius:var(--r3);background:var(--bg2);border:1px solid var(--ln)}
.seg button{font-size:var(--t12);height:24px;padding:0 9px;border-radius:var(--r2);color:var(--mu);font-weight:500;transition:background var(--d1),color var(--d1)}
.seg button:hover{color:var(--tx)}
.seg button[aria-pressed=true]{background:var(--bg);color:var(--tx);box-shadow:inset 0 0 0 1.5px var(--tx)}
.tgl{display:inline-flex;align-items:center;gap:7px;font-size:var(--t12);color:var(--mu);font-weight:500;cursor:pointer}
.sw{position:relative;width:30px;height:18px;border-radius:99px;background:var(--ln);box-shadow:inset 0 0 0 1px var(--ctl);flex:none;transition:background var(--d2) var(--e1),box-shadow var(--d2)}
.sw::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / .3);transition:transform var(--d2) var(--e1)}
.sw[aria-pressed=true]{background:var(--ac-s);box-shadow:none}
.sw[aria-pressed=true]::after{transform:translateX(12px)}
.sw:focus-visible{outline-offset:2px;border-radius:99px}
.sw.ext-only{opacity:.4}
/* detail */
.vh{position:sticky;top:0;z-index:2;display:flex;align-items:flex-start;gap:6px;padding:var(--s3) var(--s1) var(--s2);background:var(--bg)}
.vt{flex:1;min-width:0;padding-top:3px}
.vt b{display:block;font-size:var(--t16);font-weight:600;letter-spacing:-.015em;line-height:1.3}
.vt small{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;font-size:var(--t12);color:var(--mu)}
.pn{display:flex;align-items:center;gap:0;flex:none;font-size:var(--t12);color:var(--mu);font-variant-numeric:tabular-nums}
.pn span{padding:0 2px;min-width:38px;text-align:center}
.pn .ic:disabled{opacity:.35;cursor:default;background:none}
.sev{display:inline-flex;align-items:center;gap:5px;font-weight:600;padding:1px 7px 1px 6px;border-radius:99px;font-size:var(--t11)}
.sev.blocker{color:var(--er);background:var(--er-bg)}.sev.fix{color:var(--wa);background:var(--wa-bg)}.sev.polish{color:var(--po);background:var(--po-bg)}
.sev .sv{margin-right:0}
.tag{display:inline-flex;align-items:center;font-size:var(--t11);font-weight:500;padding:1px 6px;border-radius:var(--r1);border:1px solid var(--ln);color:var(--mu)}
.acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:0 var(--s1) var(--s3)}
.acts .tgl{margin-right:auto}
.gd{display:grid;font-size:12.5px;color:var(--tx2)}
.gd b{display:block;font-size:var(--t11);font-weight:600;color:var(--mu);margin-bottom:2px;text-transform:uppercase;letter-spacing:.04em}
.gd .wf{background:var(--ac-bg);color:var(--tx)}
.gd .wf b{color:var(--ac)}
.gd .ref{display:inline-flex;gap:4px;color:var(--ac);font-weight:500;text-decoration:none;font-size:12px}
.gd .ref:hover{text-decoration:underline}
.oc{display:flex;align-items:center}
.gl>.oc .nav{padding:9px 12px}
.oc:hover,.oc:focus-within{background:var(--hv)}
.oc .nav{display:grid;gap:2px;flex:1;min-width:0}
.oc .nav:hover,.oc .nav:focus-visible{background:none}
.oc .nav span{color:var(--tx2);font-size:12.5px}
.oc .nav small{font:11px/1.45 var(--mono);color:var(--mu2)}
.oc .nav.page{cursor:default}
.cr{display:flex;align-items:center;flex-wrap:wrap;gap:3px 6px;font-size:12.5px;color:var(--tx2)}.cr b{font-weight:650;font-variant-numeric:tabular-nums;color:var(--er)}.cr em{font-style:normal;color:var(--mu)}.cr small{flex-basis:100%;font:11px/1.4 var(--f);color:var(--mu2)}
.swc{display:inline-block;width:14px;height:14px;border-radius:4px;box-shadow:inset 0 0 0 1px rgb(0 0 0 / .18)}.swc+.swc{margin-left:-9px;box-shadow:inset 0 0 0 1px rgb(0 0 0 / .18),0 0 0 2px var(--bg)}
.oa{display:flex;gap:2px;padding-right:6px}
.oa .ic{color:var(--mu2)}.oc:hover .oa .ic,.oc:focus-within .oa .ic{color:var(--mu)}
.oa .ic{width:26px;height:26px}
.more{display:block;width:100%;padding:8px 12px;color:var(--ac);font-size:var(--t12);font-weight:500}
.more:hover{background:var(--hv)}
.gone{display:grid;justify-items:center;gap:6px;padding:32px 16px;text-align:center;color:var(--mu)}
.gone b{display:block;color:var(--tx);font-size:var(--t14);font-weight:600}
.gone .ok-ic{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--ok-bg);color:var(--ok);margin-bottom:4px}
.gone .btn{margin-top:8px}
/* groups: quiet cards, sticky section headers */
.grp{margin:var(--s2) var(--s1) var(--s3);border:1px solid var(--ln);border-radius:var(--r4);overflow:clip;background:var(--bg)}
.gh{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;min-height:36px;padding:8px 12px;background:var(--bg2);border-bottom:1px solid var(--ln);font-size:var(--t12);font-weight:600;color:var(--tx2)}
.gh .n{margin-left:auto;font-weight:500;color:var(--mu);font-variant-numeric:tabular-nums}
.gh .link,.gh .eye{margin-left:auto}
.gh .n+.eye{margin-left:4px}
.gh .n+.link{margin-left:8px}
.grp.blocker .gh,.grp.fix .gh,.grp.polish .gh{background:var(--bg2)}
.grp.blocker .gh{box-shadow:inset 3px 0 0 var(--er-s)}.grp.fix .gh{box-shadow:inset 3px 0 0 var(--wa-s)}.grp.polish .gh{box-shadow:inset 3px 0 0 var(--po-s)}
.gl>*+*{border-top:1px solid var(--ln)}
.gl .nav,.gl .ck,.gl .opt,.gl .row,.gl .oc{border-radius:0}
.gl>.nav,.gl>.opt,.gl>.row{padding:9px 12px}
.gl .nav:focus-visible{border-radius:0}
.gl .more{padding:9px 12px}
.it2>.ck{padding:10px 12px}
.it2>.res{padding:0 12px 10px}
.it2>.opt{padding:4px 12px 10px 24px}
.it2>.opt:hover{background:none}
.gd>*{padding:10px 12px}
.gd>.wf{border-radius:0}
/* checks */
.ck{display:flex;align-items:center;gap:10px;padding:8px 8px;border-radius:var(--r2)}
.ck:hover{background:var(--bg2)}
.ckn{flex:1;min-width:0;display:grid;gap:1px}
.ckn span{font-weight:500}
.ckn small{font-size:var(--t12);color:var(--mu)}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:var(--t11);font-weight:600;height:20px;padding:0 8px;border-radius:99px;white-space:nowrap;font-variant-numeric:tabular-nums}
.badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.9}
.badge.idle{display:none} /* "Not run" is what the Run button already says */
.badge.run{background:var(--ac-bg);color:var(--ac)}.badge.run::before{background:none;border:1.5px solid currentColor;border-top-color:transparent;width:8px;height:8px;box-sizing:border-box;animation:spin .7s linear infinite}
.badge.ok{background:var(--ok-bg);color:var(--ok)}.badge.bad{background:var(--er-bg);color:var(--er)}.badge.on{background:var(--ac-bg);color:var(--ac)}
.res{padding:0 8px 6px;font-size:var(--t12);color:var(--mu)}
.res:empty{display:none}
.opt{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 8px;border-radius:var(--r2);cursor:pointer}
.opt:hover{background:var(--bg2)}
.opt span{display:grid;font-weight:500}
.opt small{font-size:var(--t12);color:var(--mu);font-weight:400}
.opt.sub{padding-left:20px}
.vis{display:flex;flex-wrap:wrap;gap:4px;padding:10px 12px}
.gl>.shnote:empty+*{border-top:0}
.vis button{font-size:var(--t12);height:26px;padding:0 10px;border-radius:99px;border:1px solid var(--ln2);color:var(--tx2);font-weight:500;transition:background var(--d1)}
.vis button:hover{background:var(--hv)}
.vis button[aria-pressed=true]{background:var(--tx);border-color:var(--tx);color:var(--bg)}
.bp{display:grid;gap:2px;padding:0 0 6px}
.bp button{display:grid;grid-template-columns:42px 1fr auto;gap:8px;align-items:center;padding:6px 12px 6px 24px;border-radius:0}
.bp button:hover{background:var(--hv)}
.bp button[aria-pressed=true]{background:var(--ac-bg)}
.bp b{font-weight:600;font-variant-numeric:tabular-nums}
.bp small{color:var(--mu);font-size:var(--t12)}
.bp em{font-style:normal;font-size:var(--t12);font-variant-numeric:tabular-nums}
.bp em .e{color:var(--er)}.bp em .w{color:var(--wa)}
/* overview */
.sk{display:grid;gap:10px;padding:14px 10px}
.sk i{display:block;height:12px;border-radius:4px;background:linear-gradient(90deg,var(--hv),var(--bg2),var(--hv));background-size:200% 100%;animation:sk 1.2s ease-in-out infinite}
.sk i:nth-child(2){width:80%}.sk i:nth-child(3){width:60%}
@keyframes sk{to{background-position:-200% 0}}
.clean{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;align-items:center;margin:var(--s2) var(--s1);padding:14px;border-radius:var(--r4);background:var(--ok-bg);color:var(--tx2);font-size:12.5px}
.clean::before{content:"";grid-row:span 2;width:28px;height:28px;border-radius:50%;background:var(--ok-s) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5'/%3E%3C/svg%3E") center/16px no-repeat}
.clean b{display:block;color:var(--ok);font-size:var(--t14)}
.empty{display:grid;justify-items:center;gap:4px;color:var(--mu);padding:32px 12px;text-align:center}
.empty b{display:block;color:var(--tx);font-size:var(--t14);font-weight:600}
.empty .btn{margin-top:8px}
.chg{margin:var(--s2) var(--s1);padding:10px 12px;border-radius:var(--r3);background:var(--bg2);border:1px solid var(--ln);font-size:12.5px;display:grid;gap:3px}
.chg b{font-size:var(--t12);font-weight:600;color:var(--mu)}
.chg .fx{color:var(--ok)}.chg .nw{color:var(--er)}
.ignl{margin:var(--s3) var(--s2) 0;color:var(--mu);font-size:var(--t12)}
.ignl summary{cursor:pointer;padding:6px 0;font-weight:500}
.ignl .row2{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--ln)}
.ignl .row2 span{color:var(--tx2)}.ignl .row2 small{display:block;font:11px var(--mono);color:var(--mu2)}
/* page tab */
.sec{display:flex;justify-content:space-between;align-items:center;padding:14px 8px 4px;font-size:var(--t12);font-weight:600;color:var(--mu)}
.row{display:grid;grid-template-columns:108px minmax(0,1fr);gap:10px;padding:6px 8px;border-radius:var(--r2);font-size:12.5px}
.gl>.shw,.gl>.shnote{padding:10px 12px}
.gl>.ol{padding:4px 4px}
.row:hover{background:var(--bg2)}
.row .k2{color:var(--mu)}
.row .v small{display:block;color:var(--mu2);font-size:var(--t12);margin-top:1px}
.st{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;background:var(--po-s);vertical-align:0}
.st.ok{background:var(--ok-s)}.st.warn{background:var(--wa-s);border-radius:1px;transform:rotate(45deg) scale(.9)}.st.bad{background:var(--er-s);border-radius:1px}.st.info{background:var(--ac-s)}
.ol{padding:2px 0 8px}
.ol button{display:block;width:100%;border-radius:var(--r1);padding:5px 8px;font-size:12.5px}
.ol button:hover{background:var(--hv)}
.ol button span{font:500 11px var(--mono);color:var(--mu2);margin-right:7px}
.lnk{display:block;padding:2px 0;color:var(--ac);font-size:var(--t12);font-weight:500}
.lnk:hover{text-decoration:underline}
.eye{width:24px;height:24px;display:grid;place-items:center;border-radius:var(--r2);color:var(--mu2)}
.eye:hover{background:var(--hv);color:var(--tx)}
.eye[aria-pressed=true]{color:var(--ac);background:var(--ac-bg)}
.shnote{color:var(--mu);font-size:var(--t12);padding:2px 8px}.shnote:empty{display:none}
.shw{padding:8px}
.shl{font-size:var(--t12);font-weight:500;color:var(--mu);margin-bottom:6px}
.slk{border-left:3px solid #d0d0d0;background:#fff;color:#1d1c1d;padding:4px 10px;display:grid;gap:2px}
.slk .s1{font-size:12px}.slk .s2{color:#1264a3;font-weight:700;font-size:14px}.slk .s3{font-size:13px;color:#454245;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.slk img{max-width:100%;max-height:150px;border-radius:6px;margin-top:6px;object-fit:cover}
.lin{background:#fff;color:#000000e6;border-radius:8px;overflow:hidden;border:1px solid #e0dfdc}.lin img{display:block;width:100%;aspect-ratio:1.91;object-fit:cover;background:#eee}.lin .l2{padding:8px 12px}.lin .l3{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px}.lin .l4{color:#00000099;font-size:12px}
.tg{background:#2b5278;color:#fff;border-radius:12px;padding:8px 10px 8px 14px;position:relative;display:grid;gap:2px}.tg::before{content:"";position:absolute;left:6px;top:8px;bottom:8px;width:2px;border-radius:2px;background:#6ab3f3}.tg .t1{color:#6ab3f3;font-size:13px}.tg .t2{font-size:13px}.tg .t3{font-size:13px;opacity:.9;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.tg img{width:100%;border-radius:8px;margin-top:6px;max-height:180px;object-fit:cover}
/* reader */
.rsum{font-size:var(--t12);color:var(--mu);padding:4px 8px 8px}
.rsum .bad{color:var(--er)}.rsum .wn{color:var(--wa)}
.rf{display:flex;flex-wrap:wrap;gap:2px;padding:0 6px 8px}
.rf button{font-size:var(--t12);height:24px;padding:0 9px;border-radius:var(--r2);color:var(--mu);font-weight:500}
.rf button[aria-pressed=true]{background:var(--hv);color:var(--tx)}
.rd{display:grid;grid-template-columns:86px minmax(0,1fr);gap:8px;width:100%;border-radius:var(--r2);padding:5px 8px;align-items:baseline}
.rd:hover{background:var(--hv)}
.rd .role{font-size:11.5px;color:var(--mu2)}
.rd.lm .role,.rd.hd2 .role{color:var(--ac);font-weight:500}
.rd .lbl{font-size:12.5px}
.rd .lbl small{display:block;color:var(--mu2);font:11px var(--mono)}
.rd.flag .lbl{color:var(--er)}
.rd.lm{margin-top:6px;background:var(--bg2)}
.rd[aria-current]{background:var(--hv);box-shadow:inset 2px 0 0 var(--ac-s)}
.vo{display:flex;align-items:center;gap:6px;padding:4px 8px 8px}.vo #vo-now{margin-left:auto;font-size:var(--t12);color:var(--mu2)}
/* footer */
.ft{position:relative;display:flex;align-items:center;gap:6px;padding:10px 12px;container-type:inline-size;border-top:1px solid var(--ln);background:var(--bg)}
.ft .sp{flex:1}
.ft .btn{padding:0 10px}
@container (max-width:400px){.ft .btn{padding:0 8px;gap:5px}.ft #copy>svg,.ft #rescan>svg{display:none}}
@container (max-width:370px){.ft .xs{display:none}}
.toast{position:absolute;left:12px;right:12px;bottom:60px;z-index:7;display:flex;align-items:center;gap:8px;background:#1c2024;color:#fff;font:500 12.5px/1.4 var(--f);padding:10px 12px 10px 14px;border-radius:var(--r3);box-shadow:0 0 0 1px rgb(255 255 255 / .08),0 12px 28px rgb(0 0 0 / .28);pointer-events:none;opacity:0;transform:translateY(6px);transition:opacity var(--d2) var(--e1),transform var(--d2) var(--e1)} /* inside the panel, above the footer: never covers a focused button (WCAG 2.4.11) */
.p.min{overflow:visible}.p.min .toast{bottom:auto;top:calc(100% + 8px)}
.toast.on{opacity:1;transform:none}
.toast.act{pointer-events:auto}
.tact{flex:none;margin-left:6px;padding:3px 8px;border-radius:var(--r2);color:#c3c0ff;font-weight:600;background:rgb(255 255 255 / .08)}.tact:hover{background:rgb(255 255 255 / .16)}.tact:focus-visible{outline:2px solid #c3c0ff;outline-offset:1px}
/* resize handle on the inner edge */
.rz{position:absolute;top:0;bottom:0;left:-3px;width:7px;cursor:ew-resize;z-index:5}
.p.left .rz{left:auto;right:-3px}
.rz:hover,.rz.on{background:linear-gradient(90deg,transparent 3px,var(--ring) 3px,var(--ring) 4px,transparent 4px)}
/* Pro */
.pro{display:inline-flex;align-items:center;height:16px;padding:0 5px;border-radius:var(--r1);background:var(--ac-bg2);color:var(--ac);font:650 10px/1 var(--f);letter-spacing:.03em;vertical-align:1px;margin-left:5px}
.up{display:flex;align-items:center;gap:8px;margin:var(--s2) var(--s1);padding:8px 6px 8px 12px;border-radius:var(--r3);border:1px dashed var(--ln2);font-size:var(--t12);color:var(--mu)}
.up span{flex:1}
.ic.sm{width:24px;height:24px}
.pp{display:grid;gap:4px;margin:var(--s2) var(--s1);padding:16px;border-radius:var(--r4);background:var(--ac-bg);border:1px solid color-mix(in srgb,var(--ac-s) 25%,var(--ln))}
.pp .btn.acc{justify-self:stretch;height:36px;font-size:var(--t13)}.pp .pp2{margin:4px 0 0;text-align:center;color:var(--mu)}
.btn.acc{background:var(--ac-s);border-color:var(--ac-s);color:var(--on-ac)}.btn.acc:hover{background:color-mix(in srgb,var(--ac-s) 88%,#000)}
.up.free{border-style:solid;background:var(--bg2)}
.pp b{font-size:var(--t16);letter-spacing:-.01em}.pp small{color:var(--tx2);font-size:12.5px;margin-bottom:8px}.pp .btn{justify-self:start}
.row1{display:flex;gap:10px;align-items:flex-start;padding:10px 12px}.row1>svg{color:var(--ok);margin-top:2px}.row1 .kt span,.row1 .kt small{white-space:normal}
.lic,.frm{display:grid;gap:10px;padding:8px}
.lic label,.frm label{display:grid;gap:4px;font-size:var(--t12);font-weight:600;color:var(--mu)}
.frm label small{font-weight:400}
.lic input,.frm input:not([type=color]):not([type=file]){height:32px;padding:0 10px;border-radius:var(--r2);border:1px solid var(--ctl);background:var(--bg);color:var(--tx);font:13px var(--f)}
.lic input:focus-visible,.frm input:focus-visible{outline:none;border-color:var(--ring);box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 25%,transparent)}
.lic input{font-family:var(--mono);flex:1}
.frm input[type=color]{width:40px;height:28px;border:1px solid var(--ctl);border-radius:var(--r2);background:none;padding:2px}
.frm input[type=file]{font:12px var(--f);color:var(--mu)}
.frm.locked{opacity:.75}
.logo-prev{display:flex;align-items:center;gap:10px}.logo-prev img{max-height:36px;max-width:160px}
.locked-prev{margin:8px;padding:12px;border-radius:var(--r3);border:1px dashed var(--ln2);color:var(--mu2);opacity:.7;filter:blur(.4px)}
.spark{display:block;width:100%;height:56px;color:var(--ac-s)}
.hrow{display:flex;align-items:center;gap:10px;padding:9px 12px}
.hrow .fx{color:var(--ok)}.hrow .nw{color:var(--er)}
/* first run */
.fr{position:relative;margin:var(--s2) var(--s1) var(--s1);padding:14px 14px 12px 16px;border-radius:var(--r4);border:1px solid var(--ln);background:var(--bg2);box-shadow:inset 3px 0 0 var(--ac-s)}
.fr b{display:block;font-size:var(--t14);margin-bottom:8px;padding-right:24px}
.fr ol{margin:0 0 10px;padding:0;list-style:none;counter-reset:s;display:grid;gap:6px;font-size:12.5px;color:var(--tx2)}
.fr li{counter-increment:s;display:grid;grid-template-columns:20px 1fr;gap:8px;align-items:start}
.fr li::before{content:counter(s);width:20px;height:20px;border-radius:50%;background:var(--bg);border:1px solid var(--ln2);display:grid;place-items:center;font-size:var(--t11);font-weight:600;color:var(--mu)}
.fr .x{position:absolute;top:8px;right:8px}
.fr kbd,.keys kbd,.cmdk kbd,.tip kbd{font:500 11px/16px var(--mono);border:1px solid var(--ln2);border-bottom-width:2px;border-radius:var(--r1);padding:0 4px;color:var(--tx2);background:var(--bg)}
/* export menu */
.menu{position:absolute;bottom:calc(100% + 6px);right:12px;width:min(300px,calc(100% - 24px));padding:4px;border-radius:var(--r3);background:var(--bg);box-shadow:var(--sh-pop);display:grid;z-index:6;animation:pop var(--d2) var(--e-in);transform-origin:bottom right}
@keyframes pop{from{opacity:0;transform:translateY(4px) scale(.98)}}
.menu[hidden]{display:none}
.menu button{display:flex;align-items:flex-start;gap:10px;padding:8px 10px;border-radius:var(--r2)}.menu button>svg{margin-top:2px;color:var(--mu)}
.menu button:hover,.menu button:focus-visible{background:var(--hv)}
.menu .kt small{white-space:normal}
.menu hr{border:0;border-top:1px solid var(--ln);margin:4px 0}
/* shortcuts */
.keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;padding:12px 14px;font-size:12.5px;color:var(--tx2)}
.keys dt{text-align:right;white-space:nowrap}.keys dd{margin:0}
/* command menu (Ctrl/⌘ K) */
.cmdk{position:absolute;inset:0;z-index:8;display:grid;align-items:start;padding:52px 10px 10px;background:var(--shade);animation:fade var(--d2) var(--e1)}
.cmdk[hidden]{display:none}
@keyframes fade{from{opacity:0}}
.cmdk-in{display:grid;grid-template-rows:auto minmax(0,1fr) auto;max-height:min(100%,460px);border-radius:var(--r4);background:var(--bg);box-shadow:var(--sh-pop);overflow:hidden;animation:pop var(--d2) var(--e-in);transform-origin:top center}
.cmdk-q{display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1px solid var(--ln);color:var(--mu2)}
.cmdk-q input{flex:1;height:44px;border:0;background:none;color:var(--tx);font:inherit;font-size:var(--t14);outline:none}
.cmdk-q input::placeholder{color:var(--mu2)}
.cmdk-l{overflow:auto;padding:4px;scrollbar-width:thin;mask-image:linear-gradient(#000 calc(100% - 14px),transparent)}
.cmdk-l .cg{padding:8px 8px 4px;font-size:var(--t11);font-weight:600;color:var(--mu);text-transform:uppercase;letter-spacing:.04em}
.cmdk-l [role=option]{display:flex;align-items:center;gap:10px;min-height:34px;padding:6px 8px;border-radius:var(--r2);cursor:pointer;color:var(--tx)}
.cmdk-l [role=option] .kt span{font-weight:450}
.cmdk-l [role=option]>svg{color:var(--mu)}.cmdk-l [role=option]>svg.sv-blocker{color:var(--er-s)}.cmdk-l [role=option]>svg.sv-fix{color:var(--wa-s)}.cmdk-l [role=option]>svg.sv-polish{color:var(--po)}
.vh-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cmdk-l [role=option][aria-selected=true]{background:var(--hv);box-shadow:inset 2px 0 0 var(--ring)}
.cmdk-l [role=option] kbd{margin-left:auto}
.cmdk-in .none{padding:24px 8px;text-align:center;color:var(--mu)}.cmdk-l[hidden],.cmdk-in .none[hidden]{display:none}
.cmdk-f{display:flex;gap:12px;padding:8px 12px;border-top:1px solid var(--ln);font-size:var(--t11);color:var(--mu)}
.cmdk-f span{display:inline-flex;align-items:center;gap:4px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style>
<div class="layer" id="layer"></div>
<div class="spot" id="spot" hidden></div>
<div class="hov" id="hov" hidden><span></span></div>
<div class="tl" id="tl"></div>
<section class="p" role="dialog" aria-label="QA Overlay" tabindex="-1">
  <div class="rz" id="rz" title="Drag to resize" aria-hidden="true"></div>
  <header class="hd">
    <span class="logo" aria-hidden="true">${I.logo}</span>
    <div class="ttl"><b>QA Overlay</b><small id="url"></small></div>
    <div class="mini" id="mini"></div>
    <div class="hic">
      <button class="ic" id="cmdk" title="Commands (${MOD}K)" aria-label="Open commands" aria-haspopup="dialog" aria-expanded="false">${MOD === '⌘' ? I.cmd : I.search}</button>
      <button class="ic" id="insp" aria-pressed="false" title="Inspect: point at the page to see its issues (I)" aria-label="Inspect the page">${I.target}</button>
      <span class="sep" aria-hidden="true"></span>
      <button class="ic" id="dock" title="Move to the other side" aria-label="Move panel to the other side">${I.dock}</button>
      <button class="ic" id="min" title="Collapse" aria-label="Collapse">${I.min}</button>
      <button class="ic" id="x" title="Close (Esc)" aria-label="Close">${I.x}</button>
    </div>
  </header>
  <div class="body">
    <div class="hl">
      <div class="verdict scanning" id="verdict"><span class="ring" role="img" aria-label="Scanning"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="18" fill="none" stroke-width="4"/><circle class="val" id="ringv" cx="22" cy="22" r="18" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="113.1" stroke-dashoffset="113.1"/></svg><b id="ringn"></b></span><span class="vtx" role="status"><b id="vt">Scanning this page…</b><small id="vs">Accessibility, SEO, performance and ${PNAME || 'platform'} checks</small></span></div>
      <div class="sum" role="group" aria-label="Filter by priority">
        <button class="stat" id="s-blocker" aria-pressed="false" title="Breaks something for real users or search — fix before launch">${SEV.blocker}<b id="n-blocker">–</b><span>Blockers</span></button>
        <button class="stat" id="s-fix" aria-pressed="false" title="Real problems, less urgent">${SEV.fix}<b id="n-fix">–</b><span>Should fix</span></button>
        <button class="stat" id="s-polish" aria-pressed="false" title="Tidiness: design system, platform hygiene, leftovers">${SEV.polish}<b id="n-polish">–</b><span>Polish</span></button>
      </div>
    </div>
    <div class="status"><span class="busy" id="busy"></span><button class="delta" id="delta" hidden></button><span class="chips" id="chips"></span><span id="scoretxt"></span></div>
    <nav class="tabs" role="tablist">
      <button class="tab" role="tab" id="t-overview" aria-selected="true">Overview</button>
      <button class="tab" role="tab" id="t-issues" aria-selected="false">Issues<span id="ti"></span></button>
      <button class="tab" role="tab" id="t-tools" aria-selected="false">Checks</button>
      <button class="tab" role="tab" id="t-page" aria-selected="false">Page</button>
    </nav>
    <div class="pane" id="p-overview" role="tabpanel"></div>
    <div class="pane" id="p-issues" role="tabpanel" hidden>
      <div class="bar">
        <div class="row-b"><label class="search">${I.search}<input id="q" type="search" placeholder="Filter issues" aria-label="Filter issues" autocomplete="off"><kbd>/</kbd></label>
          <label class="tgl" title="Outline every issue on the page (H)">Outline<button class="sw" id="showall" aria-pressed="false" aria-label="Outline every issue on the page"></button></label></div>
      </div>
      <div id="groups"></div>
    </div>
    <div class="pane" id="p-detail" hidden></div>
    <div class="pane" id="p-reader" hidden><div class="vh"><button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button><div class="vt"><b>Screen reader view</b><small>What a screen reader announces, in order</small></div></div><div id="reader-body"></div></div>
    <div class="pane" id="p-tools" role="tabpanel" hidden>
      <div class="grp"><div class="gh"><span>Automated checks</span><button class="link" id="runall">Run all</button></div><div class="gl">
        <div class="it2"><div class="ck"><span class="ckn"><span>Keyboard</span><small>Real Tab presses: visible focus, Tab order, invisible stops</small></span><span class="badge idle" id="st-kb">Not run</span><button class="btn sm" id="kbrun">Run</button></div><p class="res" id="kbres"></p><label class="opt"><span>Show Tab order on the page</span><button class="sw" id="kbshow" aria-pressed="false" aria-label="Show Tab order"></button></label></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Menus &amp; modals</span><small>Opens each one: focus moves in, Esc closes, focus returns</small></span><span class="badge idle" id="st-pop">Not run</span><button class="btn sm" id="poprun">Run</button></div><p class="res" id="popres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Links</span><small>404s, redirects, dead domains</small></span><span class="badge idle" id="st-lk">Not run</span><button class="btn sm" id="lkrun">Run</button></div><p class="res" id="lkres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Forms</span><small>Sends empty and invalid input — never really submits</small></span><span class="badge idle" id="st-fm">Not run</span><button class="btn sm" id="fmrun">Run</button></div><p class="res" id="fmres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>SEO files</span><small>hreflang, robots.txt, sitemap, 404 page</small></span><span class="badge idle" id="st-seo">Not run</span><button class="btn sm" id="seorun">Run</button></div><p class="res" id="seores"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Breakpoints</span><small>Scans at 1440, 991, 767 and 479 px</small></span><span class="badge idle" id="st-bp">Not run</span><button class="btn sm" id="bprun">Run</button></div><div id="bpres"></div></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Launch readiness</span><small>Security headers, cookie flags, third-party services — details in the Page tab</small></span><span class="badge idle" id="st-ent">Not run</span><button class="btn sm" id="entrun">Run</button></div><p class="res" id="entres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Unused code</span><small>Like DevTools Coverage: how much JS and CSS never runs on a fresh load (background tab)</small></span><span class="badge idle" id="st-cov">Not run</span><button class="btn sm" id="covrun">Run</button></div><p class="res" id="covres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Content stress</span><small>200-character titles, German-length text, long words, CMS cards without images — at every breakpoint</small></span><span class="badge idle" id="st-stress">Not run</span><button class="btn sm" id="stressrun">Run</button></div><div id="stressres"></div></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Consent</span><small>Visits the page as a first-time visitor in a background tab: trackers and cookies before any click</small></span><span class="badge idle" id="st-cn">Not run</span><button class="btn sm" id="cnrun">Run</button></div><p class="res" id="cnres"></p></div>
      </div></div>
      <div class="grp"><div class="gh"><span>Simulate</span><span class="n">this tab only</span></div><div class="gl">
        <label class="opt"><span>Zoom 400%<small>Reflow: a 1280 px window becomes 320 px wide</small></span><button class="sw" id="zoom" aria-pressed="false" aria-label="Zoom 400%"></button></label>
        <label class="opt"><span>Large text<small>Chrome’s “Large” font size, 20 px</small></span><button class="sw" id="big" aria-pressed="false" aria-label="Large text"></button></label>
        <label class="opt"><span>Text spacing<small>WCAG 1.4.12 line, letter and word spacing</small></span><button class="sw" id="spacing" aria-pressed="false" aria-label="Text spacing"></button></label>
        <label class="opt"><span>Reduced motion<small>Lists animations that keep moving</small></span><button class="sw" id="m-motion" aria-pressed="false" aria-label="Reduced motion"></button></label>
        <label class="opt"><span>Dark mode<small>Does anything turn unreadable?</small></span><button class="sw" id="m-dark" aria-pressed="false" aria-label="Dark mode"></button></label>
        <label class="opt"><span>Forced colors<small>Windows high contrast: icons often vanish</small></span><button class="sw" id="m-forced" aria-pressed="false" aria-label="Forced colors"></button></label>
        <label class="opt"><span>Print<small>How the page prints or saves as PDF</small></span><button class="sw" id="m-print" aria-pressed="false" aria-label="Print"></button></label>
      </div></div>
      <div class="grp"><div class="gh"><span>Vision</span><span class="n">colour blindness and low vision</span></div><div class="vis" id="vision"><button data-v="" aria-pressed="true">Normal</button><button data-v="protan" aria-pressed="false">Protanopia</button><button data-v="deutan" aria-pressed="false">Deuteranopia</button><button data-v="tritan" aria-pressed="false">Tritanopia</button><button data-v="gray" aria-pressed="false">Greyscale</button><button data-v="blur" aria-pressed="false">Blurred</button></div></div>
      <div class="grp"><div class="gh"><span>More</span></div><div class="gl">
        <button class="nav" id="openreader"><span class="kt"><span>Screen reader view</span><small>Landmarks, headings, links and fields as announced</small></span>${I.chev}</button>
        <button class="nav" id="siterun"><span class="kt"><span>Audit the whole site</span><small id="site-sub">Every page in the sitemap, one report</small></span>${I.chev}</button>
        <button class="nav" id="openhist"><span class="kt"><span>History${proPill}</span><small>What each publish fixed and broke on this page</small></span>${I.chev}</button>
        <button class="nav" id="openbrand"><span class="kt"><span>Report branding${proPill}</span><small>Your logo and name on the client report</small></span>${I.chev}</button>
        <button class="nav" id="openpro"><span class="kt"><span id="pro-row">QA Overlay Pro</span><small id="pro-sub">Whole site, branded report, history, AI tasks</small></span>${I.chev}</button>
        <button class="nav" id="openkeys"><span class="kt"><span>Keyboard shortcuts</span><small>Press ? anywhere in the panel</small></span>${I.chev}</button>
      </div></div>
    </div>
    <div class="pane" id="p-page" role="tabpanel" hidden></div>
    <footer class="ft"><span class="bgrp"><button class="btn" id="rescan" title="Scan the page as it is now — keeps open menus, modals and form state (R)">${I.refresh}Rescan</button><button class="btn" id="reload" title="Reload the page and scan it fresh — after you publish, and for accurate LCP and layout shift. Shift-click skips the cache">Reload<span class="xs"> &amp; scan</span></button></span><span class="sp"></span><button class="btn" id="export" aria-haspopup="menu" aria-expanded="false" title="Report for the client, or tasks for an AI agent">Export ${I.down}</button><div class="menu" id="xmenu" role="menu" hidden><button role="menuitem" id="x-html">${I.doc}<span class="kt"><span>Client report</span><small>HTML with a Save as PDF button, screenshot included</small></span></button><button role="menuitem" id="x-ai">${I.spark}<span class="kt"><span>Tasks for an AI agent${proPill}</span><small>One task per problem, with selectors and HTML, for Claude Code or Cursor</small></span></button></div><button class="btn pri" id="copy" title="Copy the report as Markdown — paste it into a ticket">${I.copy}Copy report</button></footer>
  <div class="cmdk" id="cmdk-box" role="dialog" aria-modal="true" aria-label="Commands" hidden><div class="cmdk-in"><label class="cmdk-q">${I.search}<input id="cmdk-q" role="combobox" aria-expanded="true" aria-controls="cmdk-l" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Type a command or an issue…" aria-label="Search commands and issues"></label><div class="cmdk-l" id="cmdk-l" role="listbox" aria-label="Commands"></div><p class="none" id="cmdk-none" hidden>No command or issue matches</p><span class="vh-only" id="cmdk-n" role="status"></span><div class="cmdk-f"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span></div></div></div>
  </div>
  <div class="toast" id="toast" role="status" inert></div>
</section>`;
  document.documentElement.appendChild(host);

  const $ = id => root.getElementById(id);
  const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let issues = [], tab = 'overview', sub = null, stack = [], bucketF = 'all', query = '', showAll = false, kindMarks = true, showOutline = false, timer;
  const expanded = new Set();

  // ---- priority: what to fix first ----
  // Blocker = error. Polish = warnings about tidiness (design system, Webflow hygiene, leftovers). The rest: should fix.
  const POLISH = new Set(['design', 'platform', 'content']);
  const bucket = i => (i.sev === 'error' ? 'blocker' : POLISH.has(i.cat) ? 'polish' : 'fix');
  const BUCKETS = [['blocker', 'Blockers'], ['fix', 'Should fix'], ['polish', 'Polish']];
  const ORDER = { blocker: 0, fix: 1, polish: 2 };
  const catLabel = c => (CATS.find(x => x[0] === c) || [0, c])[1];
  function kindsOf(list) { // one entry per problem type, worst bucket wins, most urgent and most frequent first
    const m = new Map();
    list.forEach(i => { if (i.sev === 'info') return; let k = m.get(i.kind); if (!k) m.set(i.kind, (k = { kind: i.kind, occ: [], cat: i.cat, b: 'polish' })); k.occ.push(i); if (ORDER[bucket(i)] < ORDER[k.b]) k.b = bucket(i); });
    return [...m.values()].map(k => Object.assign(k, { t: (guideFor(k.kind) || {}).t || k.occ[0].msg })).sort((a, b) => ORDER[a.b] - ORDER[b.b] || b.occ.length - a.occ.length);
  }

  // ---- markers: nothing by default; the open issue type, or everything when "On page" is on ----
  function renderMarkers() {
    const layer = $('layer'); layer.replaceChildren();
    const sx = scrollX, sy = scrollY;
    const list = showAll ? issues.filter(i => i.sev !== 'info') : sub && sub.type === 'kind' && kindMarks ? issues.filter(i => i.kind === sub.kind) : [];
    if (showOutline) list.push(...issues.filter(i => i.kind === 'outline'));
    list.forEach(is => {
      if (!is.el || !is.el.isConnected || is.el === document.documentElement || is.el === document.body) return;
      const r = is.el.getBoundingClientRect(); if (r.width < 1 && r.height < 1) return;
      const m = document.createElement('div');
      m.className = 'm ' + (is.sev === 'info' ? 'info' : 'mk-' + bucket(is));
      m.style.cssText = `left:${r.left + sx}px;top:${r.top + sy}px;width:${Math.max(r.width, 4)}px;height:${Math.max(r.height, 4)}px`;
      is.m = m; layer.append(m);
    });
    placeSpot();
  }

  // ---- spotlight: the element you hover or picked, the rest of the page dimmed while previewing ----
  let spotEl = null, spotDim = false, pinEl = null;
  function placeSpot() {
    const s = $('spot'), el = spotEl;
    const r = el && el.isConnected ? el.getBoundingClientRect() : null;
    if (!r || (r.width < 1 && r.height < 1)) { s.hidden = true; return; }
    s.hidden = false; s.classList.toggle('dim', spotDim);
    s.style.cssText = `left:${r.left + scrollX - 3}px;top:${r.top + scrollY - 3}px;width:${r.width + 6}px;height:${r.height + 6}px`;
  }
  const preview = el => { spotEl = el || pinEl; spotDim = !!el; placeSpot(); };
  function reveal(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 && r.height < 1) { toast('Not visible at this width — try another breakpoint'); return; }
    el.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' });
    pinEl = el; spotEl = el; spotDim = false; placeSpot(); setTimeout(() => { placeSpot(); unhide(el); }, 450);
  }
  function unhide(el) { // the panel covers most of the element and the other side wouldn't: move the panel, once, without saving the choice
    const p = root.querySelector('.p'), pr = p.getBoundingClientRect(), r = el.getBoundingClientRect();
    const cover = x0 => Math.max(0, Math.min(r.right, x0 + pr.width) - Math.max(r.left, x0)) * Math.max(0, Math.min(r.bottom, pr.bottom) - Math.max(r.top, pr.top));
    const area = Math.max(1, r.width * r.height), now = cover(pr.left), other = cover(p.classList.contains('left') ? innerWidth - pr.width - 12 : 12);
    if (!unhide.done && now / area > 0.5 && other < now * 0.5) { unhide.done = true; dockTo(!p.classList.contains('left')); toast('Moved the panel so the element shows', { label: 'Move back', fn: () => dockTo(!p.classList.contains('left')) }); }
  }
  function focusIssue(is) { if (is.el) reveal(is.el); }
  const focusEl = reveal;

  // ---- header ----
  function renderHeader() {
    const real = issues.filter(i => i.sev !== 'info'), busy = !!$('busy').textContent, ks = kindsOf(real);
    const n = b => ks.filter(k => k.b === b).length, places = b => ks.filter(k => k.b === b).reduce((s, k) => s + k.occ.length, 0);
    BUCKETS.forEach(([b, label]) => {
      $('n-' + b).textContent = busy && !real.length ? '–' : n(b);
      $('s-' + b).classList.toggle('zero', !busy && !n(b));
      $('s-' + b).setAttribute('aria-pressed', String(tab === 'issues' && !sub && bucketF === b));
      $('s-' + b).setAttribute('aria-label', `${n(b)} ${label}${tab === 'issues' && !sub && bucketF === b ? ', filtered — press to show all' : ' — show only these'}`);
    });
    $('mini').innerHTML = BUCKETS.map(([b, label]) => `<span title="${label}">${SEV[b]}${n(b)}</span>`).join('');
    $('ti').textContent = ks.length || '';
    // verdict: the one sentence a developer wants before launch — can this page ship?
    const sc = score(), v = $('verdict'), scanning = busy && !real.length;
    const [cls, title, small] = scanning ? ['scanning', 'Scanning this page…', `Accessibility, SEO, performance${PNAME ? ' and ' + PNAME : ''} checks`]
      : n('blocker') ? ['blocked', 'Not ready to launch', `${n('blocker')} blocker${n('blocker') > 1 ? 's' : ''} in ${places('blocker')} place${places('blocker') > 1 ? 's' : ''} — fix these first`]
      : n('fix') ? ['almost', 'Almost ready', `No blockers · ${n('fix')} thing${n('fix') > 1 ? 's' : ''} worth fixing`]
      : ['ready', 'No blockers found', n('polish') ? `${n('polish')} polish item${n('polish') > 1 ? 's' : ''} left` : 'Nothing flagged by the scan'];
    const notRun = CHECKS.filter(c => !c.ran() && (!c.ext || EXT)).length; // a clean scan isn't a clean site until the real-browser checks ran
    const sm = small + (busy && !scanning ? ' · still checking' : cls === 'ready' && notRun ? ` · ${notRun} checks not run yet` : '');
    v.className = 'verdict ' + cls;
    if ($('vt').textContent !== title) $('vt').textContent = title; if ($('vs').textContent !== sm) $('vs').textContent = sm;
    $('ringn').textContent = scanning ? '' : sc;
    $('ringv').style.strokeDashoffset = scanning ? '' : String(113.1 * (1 - sc / 100));
    v.querySelector('.ring').setAttribute('aria-label', scanning ? 'Scanning' : `Health score ${sc} of 100`);
    v.querySelector('.ring').title = scanning ? '' : `Health score ${sc} / 100 — starts at 100, each problem type takes points off, blockers most`;
    root.querySelector('.p').classList.toggle('insub', !!sub);
    ['overview', 'issues', 'tools', 'page'].forEach(x => $('t-' + x).setAttribute('aria-selected', String(x === tab && (!sub || (sub.type === 'kind' || sub.type === 'el' || sub.type === 'reader')))));
    $('scoretxt').textContent = scanning ? '' : `Score ${sc}`;
    $('url').textContent = location.host + location.pathname + (PNAME ? ' · ' + PNAME : '');
    proRows();
    $('chips').innerHTML = [[tools.zoom, '400%'], [tools.big, 'Large text'], [tools.spacing, 'Spacing'], [vision, 'Vision'], [media.motion, 'Reduced motion'], [media.dark, 'Dark'], [media.forced, 'Forced colors'], [media.print, 'Print'], [bp.active, bp.active + 'px'], [stress.active, 'Stress ' + stress.active]].filter(x => x[0]).map(x => `<span class="chip">${esc(x[1])}</span>`).join('');
  }

  function score(list = issues) {
    const kinds = {};
    list.forEach(i => { if (i.sev === 'info') return; const k = i.kind; (kinds[k] = kinds[k] || { sev: i.sev, n: 0 }).n++; if (i.sev === 'error') kinds[k].sev = 'error'; });
    let p = 0; // penalty points: a blocker type 7 (+0.8 per extra place, up to 8), anything else 2.5 (+0.3)
    Object.values(kinds).forEach(k => { p += (k.sev === 'error' ? 7 : 2.5) + Math.min(k.n - 1, 8) * (k.sev === 'error' ? 0.8 : 0.3); });
    return Math.round(100 * Math.exp(-p / 50)); // exponential: one blocker ≈ 87, and on a page with many problems every fix still moves the number
  }

  // ---- rows ----
  function kindRow(k, grouped) {
    const b = document.createElement('button'); b.className = 'nav'; b.dataset.kind = k.kind;
    b.innerHTML = `${grouped ? '' : SEV[k.b]}<span class="kt"><span></span><small></small></span><span class="n"></span>${I.chev}`;
    b.querySelector('.kt span').textContent = k.t;
    const one = k.occ.length === 1 && k.occ[0].msg.replace(/\.$/, '').toLowerCase() !== k.t.toLowerCase();
    b.querySelector('small').textContent = catLabel(k.cat) + (one ? ' · ' + k.occ[0].msg.replace(/\.$/, '') : '');
    b.querySelector('.n').textContent = k.occ.length;
    b.title = `${k.t} — ${k.occ.length} on this page`;
    b.onclick = () => openSub({ type: 'kind', kind: k.kind });
    return b;
  }
  const backBtn = () => `<button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button>`;

  // ---- Overview: fix first + checks ----
  function renderOverview() {
    const pane = $('p-overview'), ks = kindsOf(issues), busy = !!$('busy').textContent, top = ks.filter(k => k.b !== 'polish').slice(0, 6);
    let h = firstRunCard();
    if (!ks.length) h += busy ? '<div class="sk"><i></i><i></i><i></i></div>' : '<div class="clean"><b>No problems found</b>Run the checks below, then do a quick keyboard and screen-reader pass.</div>';
    else if (!top.length) h += `<div class="clean"><b>No blockers</b>${ks.length} polish item${ks.length > 1 ? 's' : ''} left — design consistency and Webflow hygiene.</div>`;
    if (top.length) h += `<div class="grp"><div class="gh"><span>Fix first</span>${ks.length > top.length ? `<button class="link" data-go="issues">All ${ks.length} →</button>` : ''}</div><div class="gl" id="ov-top"></div></div>`;
    else if (ks.length) h += `<div class="grp polish"><div class="gh"><span>Polish</span><button class="link" data-go="issues">All →</button></div><div class="gl" id="ov-top"></div></div>`;
    if (ks.length && !busy) h += upsellLine('brand', 'Hand it over with your logo on the client report');
    h += `<div class="grp"><div class="gh"><span>Checks</span><button class="link" data-runall>Run all</button></div><div class="gl" id="ov-checks"></div></div>`;
    pane.innerHTML = h;
    (top.length ? top : ks.slice(0, 4)).forEach(k => $('ov-top') && $('ov-top').append(kindRow(k)));
    CHECKS.forEach(c => $('ov-checks').append(checkRow(c)));
  }

  // ---- Issues: search, priority filter, grouped by priority ----
  function renderIssues() {
    const box = $('groups'); box.replaceChildren();
    $('p-issues').style.setProperty('--barh', $('p-issues').querySelector('.bar').offsetHeight + 'px');
    if (showChanges && lastDiff) {
      const c = document.createElement('div'); c.className = 'chg';
      c.innerHTML = `<b>Since ${esc(ago(lastDiff.prev.at))} · score ${lastDiff.prev.score} → ${lastDiff.cur.score}</b>` + (lastDiff.fixed.map(f => `<span class="fx">✓ ${esc(f.t)} ${f.a} → ${f.b}</span>`).join('') + lastDiff.added.map(f => `<span class="nw">+ ${esc(f.t)} ${f.a} → ${f.b}</span>`).join('') || '<span>No changes</span>');
      box.append(c);
    }
    let ks = kindsOf(issues).filter(k => bucketF === 'all' || k.b === bucketF);
    if (query) { const q = query.toLowerCase(); ks = ks.filter(k => [k.t, k.kind, catLabel(k.cat), ...k.occ.map(i => i.msg + ' ' + (i.el ? selector(i.el) : ''))].join(' ').toLowerCase().includes(q)); }
    if (!ks.length) {
      const any = issues.some(i => i.sev !== 'info');
      box.insertAdjacentHTML('beforeend', any ? `<div class="empty"><b>Nothing matches</b><span>${query ? `No issue mentions “${esc(short(query, 30))}”` : 'No issues at this priority'}</span><button class="btn sm" id="clearf">Clear filters</button></div>`
        : '<div class="empty"><b>No problems found</b><span>Still worth a manual keyboard and screen-reader pass.</span></div>');
      if ($('clearf')) $('clearf').onclick = () => { query = ''; $('q').value = ''; bucketF = 'all'; renderIssues(); renderHeader(); $('q').focus(); };
    }
    BUCKETS.forEach(([b, label]) => {
      const list = ks.filter(k => k.b === b); if (!list.length) return;
      const g = document.createElement('div'); g.className = 'grp ' + b;
      const pl = list.reduce((n, k) => n + k.occ.length, 0);
      g.innerHTML = `<div class="gh">${SEV[b]}<span>${label}</span><span class="n">${list.length} type${list.length > 1 ? 's' : ''} · ${pl} place${pl > 1 ? 's' : ''}</span></div><div class="gl"></div>`;
      list.forEach(k => g.lastChild.append(kindRow(k, true)));
      box.append(g);
    });
    const il = ignoreList(); if (il) box.append(il);
  }

  // ---- one issue type: why, fix, where in Webflow, every occurrence ----
  function kindMd(kind) {
    const occ = issues.filter(i => i.kind === kind), g = guideFor(kind), out = [`### ${g ? g.t : occ[0].msg} ×${occ.length}`, location.href];
    if (g) { out.push(`Fix: ${g.fix}`); if (g.pl) out.push(`${g.plName}: ${g.pl}`); if (g.wcag) out.push(`Ref: ${g.wcag[0]} — ${g.wcag[1]}`); }
    occ.forEach(i => out.push(`- ${i.msg}${i.el ? `  \`${selector(i.el)}\`` : ''}`));
    return out.join('\n');
  }
  async function clip(t, msg) {
    try { await navigator.clipboard.writeText(t); }
    catch { const ta = document.createElement('textarea'); ta.value = t; root.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast(msg);
  }
  // Shift+J / Shift+K and the arrows in the detail header: walk the issue types in list order without going back (Linear)
  function visibleKinds() { // the Issues list as filtered now: prev / next walk the same list the user came from
    let ks = kindsOf(issues).filter(k => tab !== 'issues' || bucketF === 'all' || k.b === bucketF); // opened from Overview: walk everything
    if (query && tab === 'issues') { const q = query.toLowerCase(); ks = ks.filter(k => [k.t, k.kind, catLabel(k.cat), ...k.occ.map(i => i.msg + ' ' + (i.el ? selector(i.el) : ''))].join(' ').toLowerCase().includes(q)); }
    return ks;
  }
  function stepKind(d) {
    const ks = visibleKinds(), i = ks.findIndex(k => k.kind === sub.kind), n = ks[i + d];
    if (!n) { const more = kindsOf(issues).length - ks.length; toast(d > 0 ? 'That was the last one' + (more ? ' in this filter' : '') : 'This is the first one', more ? { label: `Show all ${more + ks.length}`, fn: () => { bucketF = 'all'; query = ''; $('q').value = ''; paint(true); } } : null); return; }
    sub = { type: 'kind', kind: n.kind }; kindMarks = true; paint(true);
    const b = $('d-' + (d > 0 ? 'next' : 'prev')), o = $('d-' + (d > 0 ? 'prev' : 'next'));
    (b && !b.disabled ? b : o && !o.disabled ? o : $('p-detail').querySelector('[data-back]')).focus();
  }
  let rechecking = null;
  const OWN = { kb: () => kbd.issues, pop: () => pop.issues, lk: () => links.issues, fm: () => forms.issues, seo: () => seo.issues, bp: () => bp.issues, ent: () => ent.issues, cov: () => cov.issues, stress: () => stress.issues, cn: () => consent.issues };
  async function recheck(kind) {
    if (blocked() || rechecking) return;
    const before = issues.filter(i => i.kind === kind).length, owner = CHECKS.find(c => OWN[c.id] && OWN[c.id]().some(i => i.kind === kind)); // found by a check: run that check, a rescan only repeats its old result
    rechecking = kind; renderPanel();
    try { if (owner) { await runCheck(owner); await run(); } else await run(); } finally { rechecking = null; }
    renderPanel();
    const after = issues.filter(i => i.kind === kind).length;
    if (!after) toast('Fixed — none of these left on the page');
    else if (after < before) toast(`${before - after} fixed, ${after} left`);
    else toast(`Still ${after}. Published the fix? Reload the page to scan the live version`, { label: 'Reload & scan', fn: () => $('reload').click() });
    const b = $('d-re') || $('d-nextfix'); if (b) b.focus();
  }
  // axe's colour-contrast message, as data: the ratio, the two colours, the target — instead of four lines of prose
  function occHtml(is) {
    const m = /contrast of ([\d.]+) \(foreground color: (#[0-9a-f]{3,8}), background color: (#[0-9a-f]{3,8}), font size: ([^,]+), font weight: ([^)]+)\)\. Expected contrast ratio of ([\d.:]+)/i.exec(is.msg);
    if (!m) return null;
    const sw = c => `<i class="swc" style="background:${c}" title="${c}"></i>`;
    return `<span class="cr"><b>${m[1]}:1</b>${sw(m[2])}${sw(m[3])}<em>needs ${esc(m[6])}</em><small>${esc(m[4].replace(/\s*\(.*\)/, ''))} · ${esc(m[5])}</small></span>`;
  }
  function renderKind(kind) {
    const pane = $('p-detail'), occ = issues.filter(i => i.kind === kind), g = guideFor(kind);
    const ks = visibleKinds(), at = ks.findIndex(k => k.kind === kind);
    if (!occ.length && axeBusy) { pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b>Checking…</b><small>Running WCAG checks again</small></div></div><div class="sk"><i></i><i></i><i></i></div>`; return; }
    if (!occ.length) {
      const nx = ks[0];
      const ign = ignore.some(x => x.k === kind && !x.s), bl = kindsOf(issues).filter(k => k.b === 'blocker').length;
      pane.innerHTML = `<div class="vh">${backBtn()}</div><div class="gone"><span class="ok-ic">${ign ? I.ban : I.check}</span><b>${ign ? 'Ignored on this site' : 'Fixed — none left on this page'}</b><span>${bl ? `${bl} blocker${bl > 1 ? 's' : ''} to go` : ks.length ? 'No blockers left' : 'Nothing left to fix'}</span>${nx ? `<button class="btn sm pri" id="d-nextfix">Next: ${esc(short(nx.t, 34))}</button>` : ''}</div>`;
      if (nx) $('d-nextfix').onclick = () => { sub = { type: 'kind', kind: nx.kind }; paint(true); };
      return;
    }
    const b = occ.reduce((m, i) => (ORDER[bucket(i)] < ORDER[m] ? bucket(i) : m), 'polish'), label = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[b];
    pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b></b><small><span class="sev ${b}">${SEV[b]}${label}</span><span class="tag"${occ[0].axe ? ` title="axe-core rule ${esc(kind)}"` : ''}>${esc(catLabel(occ[0].cat))}</span>${g && g.wcag ? `<span class="tag">WCAG ${esc(g.wcag[0].split(' ')[0])}</span>` : ''}</small></div>
        <div class="pn" role="group" aria-label="Issue types"><button class="ic sm" id="d-prev" title="Previous issue (Shift+K)" aria-label="Previous issue type"${at <= 0 ? ' disabled' : ''}>${I.up}</button><span>${at < 0 ? '–' : at + 1} / ${ks.length}</span><button class="ic sm" id="d-next" title="Next issue (Shift+J)" aria-label="Next issue type"${at < 0 || at >= ks.length - 1 ? ' disabled' : ''}>${I.down}</button></div></div>
      <div class="acts"><label class="tgl">Outline on page<button class="sw" id="d-show" aria-pressed="${kindMarks}" aria-label="Outline on page: these ${occ.length}"></button></label><button class="ic" id="d-copy" title="Copy as a ticket (Markdown)" aria-label="Copy as a ticket">${I.copy}</button><button class="btn sm" id="d-ign" title="Hide this issue on every page of ${esc(location.host)} — you can undo or restore it">${I.ban}Ignore</button><button class="btn sm" id="d-re" title="Check again after you change the page — keeps you on this issue"${rechecking === kind ? ' disabled' : ''}>${I.refresh}<span>${rechecking === kind ? 'Checking…' : 'Recheck'}</span></button></div>
      ${g ? `<div class="grp"><div class="gh"><span>How to fix</span>${g.wcag ? `<a class="ref link" href="${esc(g.wcag[1])}" target="_blank" rel="noopener">WCAG ${esc(g.wcag[0].split(' ')[0])} ↗</a>` : ''}</div><div class="gl gd"><p><b>Why it matters</b>${esc(g.why)}</p><p><b>Fix</b>${esc(g.fix)}</p>${g.pl ? `<div class="wf"><b>In ${esc(g.plName)}</b>${esc(g.pl)}</div>` : ''}</div></div>` : ''}
      <div class="grp"><div class="gh"><span>${occ.length === 1 ? 'Where' : occ.length + ' places'}</span><span class="n">${occ.some(i => i.el) ? 'hover to preview · click to show' : ''}</span></div><div class="gl" id="d-occ"></div></div>`;
    pane.querySelector('.vt b').textContent = g ? g.t : occ[0].msg;
    $('d-show').onclick = e => { e.preventDefault(); kindMarks = !kindMarks; e.currentTarget.setAttribute('aria-pressed', String(kindMarks)); renderMarkers(); };
    $('d-copy').onclick = () => clip(kindMd(kind), 'Copied — paste it into a ticket');
    $('d-re').onclick = () => recheck(kind);
    $('d-prev').onclick = () => stepKind(-1); $('d-next').onclick = () => stepKind(1);
    $('d-ign').onclick = () => { addIgnore({ k: kind }, `“${short(g ? g.t : kind, 40)}” ignored on ${location.host}`); back(); };
    const lim = expanded.has(kind) ? occ.length : 50, list = $('d-occ');
    occ.slice(0, lim).forEach(is => {
      const r = document.createElement('div'); r.className = 'oc';
      r.innerHTML = `<button class="nav${is.el ? '' : ' page'}"><span></span><small></small></button><span class="oa">${is.el ? `<button class="ic" data-a="sel" title="Copy selector" aria-label="Copy selector">${I.copy}</button>` : ''}<button class="ic" data-a="ign" title="Ignore this one" aria-label="Ignore this one">${I.ban}</button></span>`;
      const nb = r.querySelector('.nav');
      const oh = occHtml(is); if (oh) { nb.querySelector('span').outerHTML = oh; nb.title = is.msg; } else nb.querySelector('span').textContent = is.msg;
      nb.querySelector('small').textContent = is.el ? selector(is.el) : 'Whole page';
      if (is.el) { nb.onclick = () => focusIssue(is); nb.onmouseenter = nb.onfocus = () => preview(is.el); nb.onmouseleave = nb.onblur = () => preview(null); }
      r.querySelectorAll('[data-a]').forEach(x => (x.onclick = () => (x.dataset.a === 'sel' ? clip(selector(is.el), 'Selector copied') : addIgnore({ k: is.kind, s: where(is) }, 'Ignored on this site — restore it at the bottom of Issues'))));
      list.append(r);
    });
    if (occ.length > lim) { const m = document.createElement('button'); m.className = 'more'; m.textContent = `Show ${occ.length - lim} more`; m.onclick = () => { expanded.add(kind); renderKind(kind); }; list.append(m); }
  }
  function renderEl(el) { // picked with the inspector
    const pane = $('p-detail'), list = issues.filter(i => i.el === el && i.sev !== 'info');
    pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b></b><small>${list.length} issue${list.length === 1 ? '' : 's'} on this element</small></div></div><div class="grp"><div class="gl" id="e-list"></div></div>`;
    pane.querySelector('.vt b').textContent = selector(el);
    kindsOf(list).forEach(k => $('e-list').append(kindRow(k)));
    if (!list.length) $('e-list').innerHTML = '<p class="gone">Nothing here any more.</p>';
  }

  // ---- checks: one registry for the Checks tab and the Overview ----
  const CHECKS = [
    { id: 'kb', name: 'Keyboard', btn: 'kbrun', run: () => runKeyboard(), ran: () => kbd.ran, found: () => kbd.issues.length, ext: true },
    { id: 'pop', name: 'Menus & modals', btn: 'poprun', run: () => runPopups(), ran: () => pop.ran, found: () => pop.issues.length },
    { id: 'lk', name: 'Links', btn: 'lkrun', run: () => runLinks(), ran: () => links.ran, found: () => links.issues.length },
    { id: 'fm', name: 'Forms', btn: 'fmrun', run: () => runForms(), ran: () => forms.ran, found: () => forms.issues.length },
    { id: 'seo', name: 'SEO files', btn: 'seorun', run: () => runSeo(), ran: () => seo.ran, found: () => seo.issues.length },
    { id: 'bp', name: 'Breakpoints', btn: 'bprun', run: () => sweep(), ran: () => !!bp.results.length, found: () => bp.issues.length + bp.results.reduce((s, r) => s + r.errors, 0), ext: true, slow: true },
    { id: 'ent', name: 'Launch readiness', btn: 'entrun', run: () => runEnt(), ran: () => ent.ran, found: () => ent.issues.length },
    { id: 'cov', name: 'Unused code', btn: 'covrun', run: () => runCov(), ran: () => cov.ran, found: () => cov.issues.length, ext: true, slow: true },
    { id: 'stress', name: 'Content stress', btn: 'stressrun', run: () => runStress(), ran: () => stress.ran, found: () => stress.issues.length, ext: true, slow: true },
    { id: 'cn', name: 'Consent', btn: 'cnrun', run: () => runConsent(), ran: () => consent.ran, found: () => consent.issues.length, ext: true, slow: true },
  ];
  const running = new Set();
  const checkState = c => (running.has(c.id) ? ['run', 'Running…'] : !c.ran() ? ['idle', 'Not run'] : c.found() ? ['bad', c.found() + ' found'] : ['ok', 'Passed']);
  const blocked = () => { if (!running.size) return false; toast(`Wait until ${[...running].map(id => CHECKS.find(c => c.id === id).name).join(', ')} finishes`); return true; }; // checks change the page: one at a time, no simulations or rescans in between
  async function runCheck(c) {
    if (blocked()) return;
    if (c.ext && !EXT) { toast(c.name + ' needs the extension'); return; }
    if (stress.active) await stressWidth(stress.active); // back to the real content first
    running.add(c.id); renderChecks();
    try { await c.run(); } catch (e) { toast(c.name + ' failed: ' + e.message); }
    running.delete(c.id); renderChecks();
  }
  async function runAll() {
    const list = CHECKS.filter(c => !c.slow && (!c.ext || EXT));
    for (const c of list) await runCheck(c);
    toast('Checks done — the results are in Overview and Issues');
  }
  function checkRow(c) {
    const r = document.createElement('div'); r.className = 'ck';
    const [cls, txt] = checkState(c);
    r.innerHTML = `<span class="ckn"><span></span></span><span class="badge ${cls}">${txt}</span><button class="btn sm">${c.ran() ? 'Again' : 'Run'}</button>`;
    r.querySelector('.ckn span').textContent = c.name;
    const b = r.querySelector('button'); b.id = 'ov-run-' + c.id; b.disabled = running.has(c.id); b.onclick = () => runCheck(c);
    return r;
  }
  function renderChecks() {
    CHECKS.forEach(c => { const [cls, txt] = checkState(c), s = $('st-' + c.id); s.className = 'badge ' + cls; s.textContent = txt; $(c.btn).textContent = running.has(c.id) ? '…' : c.ran() ? 'Again' : 'Run'; });
    if (tab === 'overview' && !sub) renderPanel(); // through paint(): focus survives the re-render
  }

  // ---- ignore list ----
  function addIgnore(x, msg) { ignore.push(x); saveIgnore(); issues = unignored(issues); renderMarkers(); renderPanel(); toast(msg, { label: 'Undo', fn: () => { const n = ignore.indexOf(x); if (n >= 0) ignore.splice(n, 1); saveIgnore(); run(); } }); }
  function ignoreList() {
    if (!ignore.length) return null;
    const d = document.createElement('details'); d.className = 'ignl';
    d.innerHTML = `<summary>${ignore.length} ignored on ${esc(location.host)}</summary>`;
    ignore.forEach((x, n) => {
      const r = document.createElement('div'); r.className = 'row2';
      r.innerHTML = `<span>${esc((guideFor(x.k) || {}).t || x.k)}<small>${esc(x.s || 'every occurrence')}</small></span><button class="btn sm">Restore</button>`;
      r.querySelector('button').onclick = () => { ignore.splice(n, 1); saveIgnore(); run(); };
      d.append(r);
    });
    const all = document.createElement('button'); all.className = 'btn sm'; all.textContent = 'Restore all'; all.style.marginTop = '6px';
    all.onclick = () => { ignore = []; saveIgnore(); run(); };
    d.append(all);
    return d;
  }

  // ---- Page tab ----
  function renderPage() {
    const pane = $('p-page'), rows = pageAudit();
    let html = '', sec = '';
    rows.forEach(r => {
      if (r.sec !== sec) { html += (sec ? '</div></div>' : '') + `<div class="grp"><div class="gh"><span>${esc(r.sec)}</span></div><div class="gl">`; sec = r.sec; }
      html += `<div class="row"><span class="k2">${esc(r.k)}</span><span class="v"><span class="st ${r.st}"></span>${esc(r.v)}${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</span></div>`;
    });
    if (sec) html += '</div></div>';
    const outline = issues.filter(i => i.kind === 'outline');
    html += `<div class="grp"><div class="gh"><span>Heading outline</span><span class="n">${outline.length}</span><button class="eye" id="ol-eye" aria-pressed="${showOutline}" title="Outline the headings on the page" aria-label="Outline the headings on the page">${I.eye}</button></div><div class="gl"><div class="ol" id="ol"></div></div></div>`;
    if (!AXE) html += `<div class="grp"><div class="gh"><span>Contrast coverage</span></div><div class="gl"><div class="row"><span class="k2">Checked</span><span class="v">${stats.checked} text blocks<small>${stats.skipped} skipped: text over images or gradients — check those by eye</small></span></div></div></div>`;
    pane.innerHTML = html;
    outline.forEach(is => {
      const b = document.createElement('button');
      b.style.paddingLeft = 8 + (is.lvl - 1) * 12 + 'px';
      b.innerHTML = `<span>H${is.lvl}</span>`; b.append(is.msg);
      b.onclick = () => focusIssue(is); b.onmouseenter = () => preview(is.el); b.onmouseleave = () => preview(null);
      $('ol').append(b);
    });
    if (!outline.length) $('ol').innerHTML = '<p class="empty">No headings found.</p>';
    renderExtras(pane); renderDev(pane); renderEnt(pane);
    $('ol-eye').onclick = () => { showOutline = !showOutline; $('ol-eye').setAttribute('aria-pressed', String(showOutline)); renderMarkers(); };
  }

  // ---- navigation ----
  const PANES = ['overview', 'issues', 'tools', 'page', 'detail', 'reader'];
  const SUBVIEWS = {}; // extra full-height views (Pro, branding, history, shortcuts), filled in by their modules
  function paint(fresh) {
    const fa = root.activeElement, fid = fa && fa.id, fkind = fa && fa.dataset && fa.dataset.kind;
    const cur = sub ? (sub.type === 'reader' ? 'reader' : 'detail') : tab, pane = $('p-' + cur), y = fresh ? 0 : pane.scrollTop;
    PANES.forEach(x => ($('p-' + x).hidden = x !== cur));
    if (cur !== 'reader' && voOn) voStop();
    ['overview', 'issues', 'tools', 'page'].forEach(x => $('t-' + x).setAttribute('aria-selected', String(x === tab)));
    if (cur === 'overview') renderOverview();
    else if (cur === 'issues') renderIssues();
    else if (cur === 'page') renderPage();
    else if (cur === 'detail') (SUBVIEWS[sub.type] ? SUBVIEWS[sub.type]($('p-detail')) : sub.type === 'kind' ? renderKind(sub.kind) : renderEl(sub.el));
    else if (cur === 'reader' && fresh) renderReader();
    pane.scrollTop = y;
    renderHeader(); renderMarkers();
    const lost = fa && (!fa.isConnected || fa.closest('[hidden]') || !fa.getClientRects().length);
    if (lost || (fresh && fa === root.querySelector('.p'))) { // the focused control was re-rendered or hidden: keep the keyboard user in place
      const p2 = $('p-' + cur), f = (fid && $(fid) && !$(fid).closest('[hidden]') && $(fid)) || (fkind && !fresh && p2.querySelector(`[data-kind="${CSS.escape(fkind)}"]`))
        || (sub ? p2.querySelector('[data-back]') : (cameFrom && p2.querySelector(`[data-kind="${CSS.escape(cameFrom)}"]`)) || $('t-' + tab));
      if (f) f.focus({ preventScroll: !sub && !cameFrom }); }
    cameFrom = null;
  }
  function setTab(t) { tab = t; sub = null; stack = []; pinEl = null; preview(null); paint(true); }
  function openSub(s) { if (sub) stack.push(sub); sub = s; kindMarks = true; paint(true); }
  let cameFrom = null; // Back returns focus to the row you opened
  function back() { if (sub && sub.type === 'kind') cameFrom = sub.kind; sub = stack.pop() || null; if (!sub || sub.type !== 'el') { pinEl = null; preview(null); } paint(true); }
  function renderPanel() { paint(false); }

  // ---- inspector: point at the page, see what's wrong with that element ----
  let inspecting = false;
  const INSPECT_ID = '__qa-overlay-inspect';
  function issuesOn(t) { // the element itself or its closest flagged ancestor
    for (let e = t; e && e !== document.documentElement; e = e.parentElement) { const l = issues.filter(i => i.el === e && i.sev !== 'info'); if (l.length) return { el: e, list: l }; }
    return { el: t, list: [] };
  }
  const ours = e => e.composedPath().includes(host);
  function onInspectMove(e) {
    const t = e.composedPath()[0], h = $('hov');
    if (ours(e) || !(t instanceof Element)) { h.hidden = true; return; }
    const { el, list } = issuesOn(t), r = el.getBoundingClientRect(), ks = kindsOf(list);
    h.hidden = false; h.className = 'hov' + (list.length ? ' has' : '') + (r.top < 34 ? ' low' : '');
    h.style.cssText = `left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px`;
    h.querySelector('span').textContent = list.length ? `${ks[0].t}${ks.length > 1 ? ` +${ks.length - 1} more` : ''} — click for details` : `${selector(el)} · no issues`;
  }
  function onInspectClick(e) {
    if (ours(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    const { el, list } = issuesOn(e.composedPath()[0]);
    setInspect(false);
    if (!list.length) { toast('No issues on ' + selector(el)); return; }
    pinEl = el; preview(null);
    const ks = kindsOf(list);
    openSub(ks.length === 1 ? { type: 'kind', kind: ks[0].kind } : { type: 'el', el });
  }
  const BLOCK = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'];
  function setInspect(on) {
    if (on === inspecting) return;
    inspecting = on; $('insp').setAttribute('aria-pressed', String(on));
    if (on) {
      addEventListener('mousemove', onInspectMove, true); BLOCK.forEach(t => addEventListener(t, onInspectClick, true));
      const st = document.createElement('style'); st.id = INSPECT_ID; st.textContent = 'html *{cursor:crosshair!important}'; document.head.append(st);
      toast('Point at the page — click an element to see its issues. Esc to stop');
    } else {
      removeEventListener('mousemove', onInspectMove, true); BLOCK.forEach(t => removeEventListener(t, onInspectClick, true));
      const st = document.getElementById(INSPECT_ID); if (st) st.remove();
      $('hov').hidden = true;
    }
  }

  function report() {
    const real = issues.filter(i => i.sev !== 'info');
    const ks = kindsOf(real), nb = b => ks.filter(k => k.b === b), pl = l => l.reduce((n, k) => n + k.occ.length, 0), ig = ignore.length;
    const verdict = nb('blocker').length ? 'Not ready to launch' : nb('fix').length ? 'Almost ready' : 'No blockers found';
    const lines = [`QA report: ${location.href}`, `${new Date().toISOString().slice(0, 10)} · ${verdict} · health ${score()}/100${AXE ? ' · WCAG 2.2 A/AA via axe-core' : ''}`,
      `Blockers: ${nb('blocker').length} (${pl(nb('blocker'))} places) · Should fix: ${nb('fix').length} (${pl(nb('fix'))}) · Polish: ${nb('polish').length} (${pl(nb('polish'))})`, ...(ig ? [`Ignored on this site by the reviewer: ${ig}`] : []), ''];
    CATS.forEach(([cat, label]) => {
      const list = real.filter(i => i.cat === cat);
      if (!list.length) return;
      lines.push(`## ${label} (${list.length})`, '');
      [...new Set(list.map(i => i.kind))].forEach(kind => {
        const occ = list.filter(i => i.kind === kind), g = guideFor(kind);
        lines.push(`### ${g ? g.t : occ[0].msg} ×${occ.length}${occ[0].axe ? ` (axe: ${kind})` : ''}`);
        if (g) { lines.push(`Fix: ${g.fix}`); if (g.pl) lines.push(`${g.plName}: ${g.pl}`); if (g.wcag) lines.push(`Ref: ${g.wcag[0]} — ${g.wcag[1]}`); }
        occ.forEach(i => lines.push(`- [${i.sev}] ${i.msg}${i.el ? `  \`${selector(i.el)}\`` : ''}`));
        lines.push('');
      });
    });
    return lines.join('\n');
  }

  function toast(t, act) { // act: { label, fn } adds one button and keeps the toast up longer
    const el = $('toast'); el.replaceChildren(t);
    if (act) { const b = document.createElement('button'); b.className = 'tact'; b.textContent = act.label; b.onclick = () => { el.classList.remove('on', 'act'); el.inert = true; act.fn(); }; el.append(b); }
    el.classList.toggle('act', !!act); el.classList.add('on'); el.inert = !act; clearTimeout(toast.t);
    toast.t = setTimeout(() => { if (el.contains(root.activeElement)) root.querySelector('.p').focus(); el.classList.remove('on', 'act'); el.inert = true; }, act ? 7000 : 2600);
  }

  async function copy() {
    markHanded(); const t = report();
    try { await navigator.clipboard.writeText(t); }
    catch { const ta = document.createElement('textarea'); ta.value = t; root.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast('Report copied — paste it into a ticket or an AI assistant');
  }

  let axeBusy = false, axeLast = [], axeP = Promise.resolve();
  // a quick rescan while axe still runs keeps the last axe results (else axe kinds would vanish and Recheck would report them fixed);
  // run() resolves only when the axe pass in flight is done, so callers like Recheck see the whole picture
  const run = async () => {
    const withAxe = AXE && !axeBusy;
    if (withAxe) { axeBusy = true; $('busy').textContent = 'Running WCAG 2.2 checks (axe)…'; } // set before the first paint so groups auto-open with axe results
    await cssLoad; await ignLoad; // both cached after the first run
    issues = unignored(scan().concat(kbd.issues, links.issues, pop.issues, forms.issues, seo.issues, bp.issues, stress.issues, consent.issues, ent.issues, cov.issues).filter(i => !i.el || i.el.isConnected).concat(perfIssues()))
      .concat(unignored(axeLast.filter(i => !i.el || i.el.isConnected))); renderMarkers(); renderPanel(); if (showTabs) renderTabs();
    if (!withAxe) return axeP;
    axeP = (async () => {
      try {
        let a = await runAxe();
        if (motionTest) a = a.concat((await motionSample()).filter(m => !issues.some(i => i.kind === 'motion-ignored' && i.el && (i.el === m.el || m.el.contains(i.el)))));
        const old = new Set(axeLast); axeLast = a;
        if (host.isConnected) { issues = issues.filter(i => !old.has(i)).concat(unignored(a)); if (media.forced) issues = issues.filter(i => !/contrast/.test(i.kind)); renderMarkers(); } // forced colors: the user's system palette decides, page contrast isn't meaningful
      } catch (e) { toast('WCAG checks (axe) failed: ' + e.message); }
      axeBusy = false; $('busy').textContent = ''; if (host.isConnected) { renderPanel(); compareAndSave(); }
    })();
    return axeP;
  };

  // ---------- tools: zoom 400%, large text, text spacing ----------
  const tools = { zoom: false, big: false, spacing: false };
  const ask = msg => chrome.runtime.sendMessage(msg).then(r => { if (r && r.error) throw new Error(r.error); return r || {}; }, e => {
    // the page script is newer than the background worker: Chrome only reloads the worker when the extension is reloaded
    if (/Receiving end does not exist|context invalidated/i.test(e.message)) throw new Error('reload the extension (chrome://extensions → ↻), then reopen the overlay');
    throw e;
  });
  const later = () => setTimeout(run, 700); // let layout settle, then rescan (overflow at 320px = reflow failures)
  function press(id, on) { tools[id] = on; $(id).setAttribute('aria-pressed', String(on)); renderHeader(); }
  async function toggleZoom() {
    const on = !tools.zoom;
    try { const r = await ask({ type: 'zoom', on }); press('zoom', on); host.style.setProperty('--z', String(1 / (r.factor || 1))); toast(on ? 'Zoom 400% — rescanning. Check Issues → Overflow & reflow' : 'Zoom reset'); later(); }
    catch (e) { toast('Zoom failed: ' + e.message); }
  }
  async function toggleBig() {
    const on = !tools.big;
    try { await ask({ type: 'font', on }); press('big', on); toast(on ? 'Large text on (whole browser) — look for spilled or clipped text' : 'Text size reset'); later(); }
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


  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- keyboard test ----------
  const TABBABLE = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable=""], [contenteditable="true"], audio[controls], video[controls]';
  function tabbables() {
    const els = [...document.querySelectorAll(TABBABLE)].filter(el => !mine(el) && !el.disabled && el.tabIndex >= 0 && el.type !== 'hidden' && !el.closest('[inert]')
      && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && !(el.closest('details:not([open])') && !el.closest('summary')));
    return els.filter(e => e.tabIndex > 0).sort((a, b) => a.tabIndex - b.tabIndex).concat(els.filter(e => e.tabIndex === 0));
  }
  const FOCUS_PROPS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'color', 'textDecorationLine', 'opacity', 'transform', 'filter'];
  const snapEl = (el, pseudo) => { if (!el || el.nodeType !== 1) return ''; const cs = getComputedStyle(el, pseudo); return FOCUS_PROPS.map(k => cs[k]).join('|'); };
  // focus styles can sit on the element, its ::before/::after, a wrapper up to 3 levels (:focus-within) or the first child
  const snapAround = el => [snapEl(el), snapEl(el, '::before'), snapEl(el, '::after'), snapEl(el.parentElement), snapEl(el.parentElement && el.parentElement.parentElement),
    snapEl(el.parentElement && el.parentElement.parentElement && el.parentElement.parentElement.parentElement), snapEl(el.firstElementChild),
    snapEl(el.nextElementSibling), snapEl(el.labels && el.labels[0])].join('#'); // peer-focus-visible: a hidden radio/checkbox styles the span next to it
  let kbd = { issues: [], order: [], ran: false };
  const ringOf = el => { const cs = getComputedStyle(el); return cs.outlineStyle === 'auto' || (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 && (parseColor(cs.outlineColor) || [0, 0, 0, 1])[3] > 0); };
  const visibleNow = el => { const cs = getComputedStyle(el), r = el.getBoundingClientRect(), docW = document.documentElement.scrollWidth; return r.width >= 2 && r.height >= 2 && !srOnly(el, cs) && effOpacity(el) && r.right + scrollX > 0 && r.left + scrollX < docW && r.bottom + scrollY > 0; };
  // Real Tab presses through the DevTools protocol: the browser itself decides the order and applies :focus-visible,
  // so we read exactly what a keyboard user sees. Transitions are switched off meanwhile so final styles show at once.
  async function keyboardTest() {
    const still = document.createElement('style'); still.textContent = '*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important}';
    document.head.append(still);
    const list = tabbables(), base = new Map(list.map(el => [el, snapAround(el)])); // unfocused look of every stop
    const sx = scrollX, sy = scrollY, back = document.activeElement;
    const start = document.createElement('span'); start.tabIndex = -1; start.setAttribute('data-qa-ignore', ''); start.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:1px;outline:none';
    document.body.prepend(start); start.focus({ preventScroll: true }); // Tab starts from the top of the page
    const out = [], order = [], seen = new Set();
    let last = null, stuck = 0, real = true;
    try {
      for (let n = 0; n < 500 && host.isConnected; n++) { // stops if the overlay is closed mid-test
        await ask({ type: 'tab' });
        await wait(25);
        const el = document.activeElement;
        if (!el || el === document.body || el === host || el === start) break; // left the page or reached the overlay
        if (el === last) { if (++stuck > 150) { toast('Keyboard test stopped inside an iframe with many Tab stops — check the rest by hand'); break; } continue; } // inside an iframe: keep tabbing until focus comes back
        if (seen.has(el)) break; // wrapped around
        stuck = 0; last = el; seen.add(el);
        // custom radio/checkbox: the real input is hidden, the sibling span or label is what shows (and gets the focus ring)
        const visible = visibleNow(el) || (/^(radio|checkbox)$/.test(el.type) && [el.nextElementSibling, el.labels && el.labels[0]].some(x => x && visibleNow(x))), name = short(accName(el) || el.tagName.toLowerCase(), 34);
        order.push({ el, ok: visible });
        if (!visible) { out.push({ cat: 'keyboard', sev: 'warn', el, msg: `Tab stop ${order.length} is invisible · "${name}"`, tag: 'tab ' + order.length, kind: 'focus-hidden' }); continue; }
        const cover = coveredBy(el);
        if (cover) out.push({ cat: 'keyboard', sev: 'error', el, msg: `Tab stop ${order.length} is hidden behind ${short(selector(cover), 40)} · "${name}"`, tag: 'covered', kind: 'focus-obscured' });
        const before = base.get(el);
        if (before !== undefined && !ringOf(el) && snapAround(el) === before) out.push({ cat: 'keyboard', sev: 'error', el, msg: `Tab stop ${order.length} shows no focus · "${name}"`, tag: 'no focus', kind: 'focus-indicator' });
      }
    } catch (e) { real = false; toast('Real Tab failed (' + e.message + ') — reload the extension and try again'); }
    out.push(...focusOrder(order));
    start.remove(); still.remove();
    if (back && back !== document.body && back !== host && back.focus) back.focus({ preventScroll: true }); else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    scrollTo(sx, sy);
    await ask({ type: 'tabDone' }).catch(() => {});
    return { issues: out, order, ran: real };
  }
  // Reading order is rows, left to right. Compare the two blocks the stops sit in (children of their common ancestor),
  // not the stops: in a multi-column footer the last link of one column sits lower than the first link of the next — fine.
  // Flagged only when the later block in the HTML is shown first (fully above, or before it in the same row) AND CSS did it.
  function reorderCause(a, b) {
    let common = a.parentElement; while (common && !common.contains(b)) common = common.parentElement;
    for (const start of [a, b]) for (let e = start; e && e !== common; e = e.parentElement) {
      const cs = getComputedStyle(e), pcs = e.parentElement && getComputedStyle(e.parentElement);
      if (cs.order !== '0' && pcs && /flex|grid/.test(pcs.display)) return `order: ${cs.order}`;
      if (pcs && /grid/.test(pcs.display) && (cs.gridRowStart !== 'auto' || cs.gridColumnStart !== 'auto')) return 'grid placement';
      if (pcs && /reverse/.test(pcs.flexDirection) && /flex/.test(pcs.display)) return `flex-direction: ${pcs.flexDirection}`;
      if (pcs && /dense/.test(pcs.gridAutoFlow)) return 'grid-auto-flow: dense';
      if (cs.position === 'absolute') return 'position: absolute';
    }
    return '';
  }
  // WCAG 2.4.11: the focused element is entirely covered by something fixed/sticky (header, chat, cookie bar)
  function coveredBy(el) {
    const r = el.getBoundingClientRect(); let cover = null;
    for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.15], [0.9, 0.15], [0.1, 0.85], [0.9, 0.85]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null; // off screen: not our case
      const top = document.elementsFromPoint(x, y).find(e => !mine(e));
      if (!top || el.contains(top) || top.contains(el) || !pinned(top)) return null;
      cover = top;
    }
    return cover;
  }
  const pinned = el => { for (let e = el; e && e !== document.body; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
  function focusOrder(order) {
    const out = [], rtl = getComputedStyle(document.documentElement).direction === 'rtl';
    const stops = order.filter(o => o.ok && o.el.isConnected && !pinned(o.el)); // sticky headers / cookie bars sit anywhere on screen
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1].el, b = stops[i].el;
      if (a.contains(b) || b.contains(a) || a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING) continue; // tabindex order isn't ours to judge here
      let common = a.parentElement; while (common && !common.contains(b)) common = common.parentElement;
      const blockOf = el => { let e = el; while (e.parentElement !== common) e = e.parentElement; return e; };
      const ra = blockOf(a).getBoundingClientRect(), rb = blockOf(b).getBoundingClientRect();
      const vOver = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top), sameRow = vOver > Math.min(ra.height, rb.height) / 2;
      const up = rb.bottom <= ra.top + 2, back = sameRow && (rtl ? rb.left >= ra.right - 2 : rb.right <= ra.left + 2);
      if (!up && !back) continue;
      const cause = reorderCause(a, b); if (!cause) continue;
      const n = order.indexOf(stops[i]) + 1;
      out.push({ cat: 'keyboard', sev: 'warn', el: b, msg: `Tab ${n - 1} → ${n} jumps ${up ? 'back up' : 'backwards'} · ${cause} · "${short(accName(b) || b.tagName.toLowerCase(), 26)}"`, tag: 'order', kind: 'focus-order' });
    }
    return out;
  }
  let showTabs = false;
  function renderTabs() {
    const tl = $('tl'); tl.replaceChildren();
    if (!showTabs) return;
    const bad = new Set(kbd.issues.map(i => i.el));
    kbd.order.forEach((o, i) => {
      if (!o.ok || !o.el.isConnected) return;
      const r = o.el.getBoundingClientRect(), b = document.createElement('span');
      b.textContent = i + 1; b.style.left = r.left + scrollX + 'px'; b.style.top = r.top + scrollY + 'px';
      if (bad.has(o.el)) b.className = 'bad';
      tl.append(b);
    });
  }
  async function runKeyboard() {
    $('kbrun').disabled = true; $('kbres').textContent = 'Pressing Tab through the page…';
    kbd = await keyboardTest();
    $('kbrun').disabled = false;
    issues = issues.filter(i => !['focus-hidden', 'focus-indicator', 'focus-order', 'focus-obscured'].includes(i.kind)).concat(unignored(kbd.issues));
    showTabs = true; $('kbshow').setAttribute('aria-pressed', 'true');
    const nf = kbd.issues.filter(i => i.kind === 'focus-indicator').length, hid = kbd.issues.filter(i => i.kind === 'focus-hidden').length;
    $('kbres').textContent = `${kbd.order.length} Tab stops · ${nf} without visible focus · ${hid} invisible · ${kbd.issues.filter(i => i.kind === 'focus-obscured').length} hidden behind sticky elements · ${kbd.issues.filter(i => i.kind === 'focus-order').length} out of visual order`;
    renderMarkers(); renderTabs(); renderPanel();
    toast(kbd.issues.length ? 'Keyboard issues added under Issues → Keyboard' : 'Keyboard test passed — check menus and modals by hand');
  }

  // ---------- reader: the page as a screen reader announces it ----------
  const LANDMARK = { HEADER: 'banner', NAV: 'navigation', MAIN: 'main', FOOTER: 'contentinfo', ASIDE: 'complementary' };
    function readerItems() {
    const out = [];
    const walk = node => {
      for (const el of node.children) {
        if (mine(el) || el.id === '__qa-overlay-vision' || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg|SVG|IFRAME)$/.test(el.tagName)) continue;
        if (el.getAttribute('aria-hidden') === 'true' || el.hidden || el.inert) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        if (el.closest('details:not([open])') && !el.closest('summary') && el.tagName !== 'DETAILS') continue;
        const role = el.getAttribute('role'), tag = el.tagName;
        let lm = role && /^(banner|navigation|main|contentinfo|complementary|region|search|form)$/.test(role) ? role : LANDMARK[tag];
        if ((tag === 'HEADER' || tag === 'FOOTER') && !role && el.parentElement && el.parentElement.closest('article, aside, main, nav, section')) lm = null;
        if (!lm && (tag === 'SECTION' || tag === 'FORM') && (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby'))) lm = tag === 'FORM' ? 'form' : 'region';
        if (lm) out.push({ type: 'landmark', role: lm, label: el.getAttribute('aria-label') || '', el });
        const hidden = cs.visibility === 'hidden';
        if (!hidden && (/^H[1-6]$/.test(tag) || role === 'heading')) { const lvl = role === 'heading' ? +(el.getAttribute('aria-level') || 2) : +tag[1]; const t = text(el); out.push({ type: 'heading', role: 'heading ' + lvl, label: t || '(empty)', el, flag: !t }); continue; }
        if (!hidden && ((tag === 'A' && el.hasAttribute('href')) || role === 'link')) { const n = accName(el); out.push({ type: 'link', role: 'link', label: n || '(no name)', sub: (el.getAttribute('href') || '').slice(0, 40), el, flag: !n }); continue; }
        if (!hidden && (tag === 'BUTTON' || role === 'button' || (tag === 'INPUT' && /^(submit|button|reset)$/i.test(el.type)))) { const n = accName(el); out.push({ type: 'button', role: 'button', label: n || '(no name)', el, flag: !n }); continue; }
        if (!hidden && /^(INPUT|SELECT|TEXTAREA)$/.test(tag) && el.type !== 'hidden') {
          const lab = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label');
          const n = el.getAttribute('aria-label') || (lab ? text(lab) : '') || el.getAttribute('title') || '';
          out.push({ type: 'form', role: tag === 'SELECT' ? 'combobox' : el.type === 'checkbox' ? 'checkbox' : el.type === 'radio' ? 'radio button' : 'edit text', label: n || '(no label)', sub: el.placeholder ? 'placeholder “' + el.placeholder + '”' : '', el, flag: !n });
          continue;
        }
        if (!hidden && (tag === 'IMG' || role === 'img')) { if (el.getAttribute('alt') === '') continue; const n = accName(el); out.push({ type: 'image', role: 'image', label: n || '(no description)', el, flag: !n }); continue; }
        const own = hidden ? '' : ownText(el);
        if (own && tag !== 'LABEL') out.push({ type: 'text', role: tag === 'LI' ? 'list item' : 'text', label: short(own, 90), el });
        walk(el);
      }
    };
    walk(document.body);
    return out;
  }
  let rfilter = 'all', ax = null, axState = '', voList = [], voAt = -1, voOn = false;
  // Chrome's own accessibility tree (what VoiceOver / NVDA get), via the debugger; the background tags each node's element
  async function loadAx() {
    axState = 'loading';
    try {
      const r = await ask({ type: 'axTree' }), els = new Map();
      [document, root].forEach(d => d.querySelectorAll('[data-qa-ax]').forEach(e => { e.getAttribute('data-qa-ax').split(' ').forEach(i => els.set(+i, e)); e.removeAttribute('data-qa-ax'); }));
      const FORM = { textbox: 'edit text', searchbox: 'search text', combobox: 'combobox', checkbox: 'checkbox', radio: 'radio button', switch: 'switch', slider: 'slider', spinbutton: 'stepper', listbox: 'list box' };
      ax = r.items.map((it, i) => [it, els.get(i) || null]).filter(([, el]) => !el || (el.getRootNode() !== root && !mine(el))).map(([it, el]) => { // the panel itself is in the tree too
        const n = it.name.trim();
        if (it.lm) return { type: 'landmark', role: it.role, label: n, el };
        if (it.role === 'heading') return { type: 'heading', role: 'heading ' + (it.level || ''), label: n || '(empty)', el, flag: !n };
        if (it.role === 'link') return { type: 'link', role: 'link', label: n || '(no name)', sub: el && el.getAttribute('href') ? el.getAttribute('href').slice(0, 40) : '', el, flag: !n };
        if (FORM[it.role]) return { type: 'form', role: FORM[it.role] + (it.checked !== undefined ? (it.checked === 'true' || it.checked === true ? ', checked' : ', unchecked') : ''), label: n || '(no label)', el, flag: !n };
        if (it.role === 'image') return { type: 'image', role: 'image', label: n || '(no description)', el, flag: !n };
        if (it.role === 'text') return { type: 'text', role: 'text', label: short(n, 140), full: n, el };
        return { type: 'button', role: it.role === 'button' ? 'button' : it.role.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(), label: n || '(no name)', el, flag: !n };
      });
      axState = 'ok';
    } catch (e) { axState = 'fail'; }
    if (sub && sub.type === 'reader') renderReader();
  }
  const spoken = i => i.type === 'landmark' ? `${i.label ? i.label + ', ' : ''}${i.role} landmark` : i.type === 'text' ? (i.full || i.label)
    : i.type === 'image' && i.flag ? 'unlabelled image' : i.type === 'heading' ? `${i.flag ? '' : i.label + ', '}heading level ${i.role.split(' ')[1] || ''}` : `${i.flag ? '' : i.label + ', '}${i.role}`;
  function voStop() { voOn = false; try { speechSynthesis.cancel(); } catch (e) { /* no speech */ } const b = $('vo-play'); if (b) b.textContent = '▶ Listen'; }
  function voGo(n, speakOne) {
    if (!voList.length) return;
    voAt = Math.max(0, Math.min(voList.length - 1, n));
    const it = voList[voAt];
    $('rl').querySelectorAll('.rd').forEach((b, k) => b.toggleAttribute('aria-current', k === voAt));
    const row = $('rl').children[voAt]; if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
    if (it.el && it.el.isConnected) { it.el.scrollIntoView({ block: 'center' }); preview(it.el); }
    $('vo-now').textContent = `${voAt + 1} / ${voList.length}`;
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spoken(it)); u.rate = 1.1; u.lang = document.documentElement.lang || 'en';
    if (!speakOne) u.onend = () => { if (voOn && voAt < voList.length - 1) voGo(voAt + 1); else voStop(); };
    speechSynthesis.speak(u);
  }
  function renderReader() {
    if (EXT && !axState) { $('reader-body').innerHTML = '<p class="rsum">Reading Chrome\'s accessibility tree…</p>'; loadAx(); return; }
    if (axState === 'loading') return;
    voStop();
    const items = ax || readerItems(), pane = $('reader-body');
    const c = t => items.filter(i => i.type === t).length, bad = items.filter(i => i.flag).length;
    const src = ax ? 'From Chrome\'s accessibility tree — the same names VoiceOver and NVDA get. The voice is your browser\'s; confirm in real VoiceOver (⌘F5 on a Mac).' : 'Approximation from the HTML' + (axState === 'fail' ? ' (the accessibility tree could not be read)' : '') + '.';
    pane.innerHTML = `<div class="vo"><button class="btn sm" id="vo-prev" aria-label="Previous item">◀</button><button class="btn sm" id="vo-play">▶ Listen</button><button class="btn sm" id="vo-next" aria-label="Next item">▶▶</button><span id="vo-now"></span></div><p class="rsum">${src} ${c('landmark')} landmarks · ${c('heading')} headings · ${c('link')} links · ${c('button')} buttons · ${c('form')} fields · ${c('image')} images${bad ? ` · <span class="bad">${bad} with no name</span>` : ''}${!items.some(i => i.role === 'main') ? ' · <span class="wn">no main landmark</span>' : ''}</p><div class="rf" id="rf">${[['all', 'Everything'], ['landmark', 'Landmarks'], ['heading', 'Headings'], ['link', 'Links'], ['button', 'Buttons'], ['form', 'Forms'], ['image', 'Images']].map(([k, l]) => `<button data-r="${k}" aria-pressed="${rfilter === k}">${l}</button>`).join('')}</div><div id="rl"></div>`;
    const rl = $('rl');
    const shownItems = items.filter(i => rfilter === 'all' || i.type === rfilter);
    shownItems.slice(0, 700).forEach(i => {
      const b = document.createElement('button');
      b.className = 'rd' + (i.flag ? ' flag' : '') + (i.type === 'landmark' ? ' lm' : '') + (i.type === 'heading' ? ' hd2' : '');
      b.innerHTML = '<span class="role"></span><span class="lbl"></span>';
      b.querySelector('.role').textContent = i.role;
      const l = b.querySelector('.lbl'); l.textContent = i.label; if (i.sub) { const sm = document.createElement('small'); sm.textContent = i.sub; l.append(sm); }
      b.onclick = () => { voStop(); voGo(shownItems.indexOf(i), true); };
      rl.append(b);
    });
    voList = shownItems.slice(0, 700); voAt = -1;
    $('vo-play').onclick = () => { if (voOn) return voStop(); voOn = true; $('vo-play').textContent = '■ Stop'; voGo(voAt < 0 ? 0 : voAt); };
    $('vo-prev').onclick = () => { voStop(); voGo(voAt - 1, true); };
    $('vo-next').onclick = () => { voStop(); voGo(voAt + 1, true); };
    if (!shownItems.length) rl.innerHTML = '<p class="empty">Nothing of this kind on the page.</p>';
    $('rf').onclick = e => { const b = e.target.closest('button'); if (!b) return; rfilter = b.dataset.r; renderReader(); };
  }
  // ---------- user-setting emulation (extension, this tab only) ----------
  const media = { motion: false, dark: false, forced: false, print: false };
  const mediaOn = () => Object.values(media).some(Boolean);
  let mediaQueue = Promise.resolve();
  const toggleMedia = k => (mediaQueue = mediaQueue.then(() => applyMedia(k))); // fast clicks queue up instead of racing
  async function applyMedia(k) {
    const next = { ...media, [k]: !media[k] };
    const features = [];
    if (next.motion) features.push({ name: 'prefers-reduced-motion', value: 'reduce' });
    if (next.dark) features.push({ name: 'prefers-color-scheme', value: 'dark' });
    if (next.forced) features.push({ name: 'forced-colors', value: 'active' });
    try {
      await ask({ type: 'media', features, print: next.print });
      Object.assign(media, next); motionTest = media.motion;
      Object.keys(media).forEach(x => $('m-' + x).setAttribute('aria-pressed', String(media[x])));
      renderHeader(); later();
      toast(next[k] ? ({ motion: 'Reduced motion on — running CSS animations show up under Motion. Watch JS animations by eye', dark: 'Dark mode on — look for unreadable text and invisible logos', forced: 'Forced colors on — look for missing icons, borders and focus', print: 'Print view on — this is roughly what a PDF/print looks like' })[k] : 'Back to normal');
    } catch (e) { toast('Emulation failed: ' + e.message); }
  }

  // JS animations (GSAP, Webflow Interactions, marquees, autoplay sliders) don't show up in getAnimations():
  // sample what's on screen twice and list what moved by itself — no scroll, no input in between.
  async function motionSample() {
    const els = [...document.body.querySelectorAll('*')].filter(el => !mine(el) && el.getBoundingClientRect().height > 4 && vis(el)).slice(0, 2500);
    const read = el => { const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return [cs.transform, cs.opacity, Math.round(r.left), Math.round(r.top + scrollY)].join('|'); };
    const y0 = scrollY, a = els.map(read);
    await wait(900);
    if (Math.abs(scrollY - y0) > 2) return []; // the user scrolled: can't tell apart
    const moved = els.filter((el, i) => read(el) !== a[i]);
    const top = moved.filter(el => !moved.some(o => o !== el && o.contains(el))).slice(0, 12); // outermost moving element only
    return top.map(el => ({ cat: 'motion', sev: 'warn', el, msg: 'Moves by itself (script animation) with reduced motion on', tag: 'moving', kind: 'motion-ignored' }));
  }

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

  // ---------- breakpoint sweep (extension: this tab's zoom makes the CSS viewport exactly N px wide) ----------
  const BPS = [[1440, 'Desktop'], [991, 'Tablet'], [767, 'Mobile landscape'], [479, 'Mobile portrait']];
  let bp = { results: [], active: 0, busy: false, issues: [] };
  // content (not navigation, menus or sliders — those swap per width on purpose) visible at this width
  const BP_CONTENT = 'h1, h2, h3, h4, h5, h6, p, li, img, video, button, a.w-button';
  const BP_SKIP = 'nav, header, footer, .w-nav, [role="navigation"], [role="dialog"], .w-slider, .w-tab-pane, .w-dropdown-list, .w-condition-invisible';
  const contentNow = () => new Set([...document.querySelectorAll(BP_CONTENT)].filter(el => !mine(el) && !ariaHidden(el) && !el.closest(BP_SKIP) && (/^(IMG|VIDEO)$/.test(el.tagName) || text(el)) && vis(el)));
  function bpHidden(seen) { // seen: [[width, Set]]
    const every = new Set(seen.flatMap(([, s]) => [...s])), flagged = [];
    every.forEach(el => { const off = seen.filter(([, s]) => !s.has(el)).map(([w]) => w); if (off.length && el.isConnected) flagged.push({ el, off }); });
    return flagged.filter(f => !flagged.some(o => o !== f && o.el.contains(f.el))).slice(0, 40).map(({ el, off }) => ({ cat: 'layout', sev: 'warn', el,
      msg: `Hidden at ${off.join(', ')} px · ${/^H\d$/.test(el.tagName) ? el.tagName : el.tagName.toLowerCase()} "${short(text(el) || el.getAttribute('alt') || (el.currentSrc || '').split('/').pop() || '', 34)}"`, tag: 'hidden @' + off[off.length - 1], kind: 'bp-hidden' }));
  }
  async function zoomTo(factor) { const r = await ask({ type: 'zoomTo', factor }); host.style.setProperty('--z', String(1 / (r.factor || 1))); return r.factor || 1; }
  const topKinds = list => { const m = {}; list.forEach(i => { const t = (guideFor(i.kind) || {}).t || i.kind; m[t] = (m[t] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t, n]) => `${t} ×${n}`).join(' · '); };
  async function widthFactor(w) { const d = await zoomTo(0); await wait(250); return Math.min(5, Math.max(0.25, (innerWidth * d) / w)); }
  async function sweep() {
    if (bp.busy) return;
    bp.busy = true; $('bprun').disabled = true;
    if (tools.zoom) press('zoom', false);
    const results = [], seen = [], zoomed = [];
    try {
      for (const [w, label] of BPS) {
        if (!host.isConnected) return; // overlay closed mid-sweep
        $('bpres').innerHTML = `<p class="res">Scanning ${w}px…</p>`;
        await zoomTo(await widthFactor(w)); await wait(900);
        seen.push([w, contentNow()]);
        const all = unignored(scan()), real = all.filter(i => i.sev !== 'info');
        all.forEach(i => { if (i.kind === 'input-zoom' && !zoomed.some(z => z.el === i.el)) zoomed.push(i); });
        results.push({ w, label, actual: innerWidth, errors: real.filter(i => i.sev === 'error').length, warns: real.filter(i => i.sev === 'warn').length, top: topKinds(real) });
      }
    } finally { await zoomTo(0).catch(() => {}); bp.busy = false; $('bprun').disabled = false; }
    bp = { results, active: 0, busy: false, issues: bpHidden(seen).concat(zoomed) };
    renderBp(); renderHeader(); later();
    toast(bp.issues.length ? `Sweep done — ${bp.issues.length} blocks hidden at some widths, see Issues → Layout` : 'Sweep done — click a width to open its issues');
  }
  function renderBp() {
    const box = $('bpres');
    if (!bp.results.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="bp"></div><p class="res" style="color:#9b9ba5;margin-top:6px">Quick checks per width. Click one to open it with the full scan; click it again to go back.</p>';
    bp.results.forEach(r => {
      const b = document.createElement('button'); b.setAttribute('aria-pressed', String(bp.active === r.w));
      b.innerHTML = `<b>${r.w}</b><small></small><em><span class="e">${r.errors}</span> / <span class="w">${r.warns}</span></em>`;
      b.querySelector('small').textContent = r.label + (Math.abs(r.actual - r.w) > 2 ? ` (got ${r.actual}px)` : '') + (r.top ? ' · ' + r.top : ' · clean');
      b.onclick = () => blocked() || openWidth(r.w);
      box.firstChild.append(b);
    });
  }
  async function openWidth(w) {
    if (bp.active === w) { await zoomTo(0); bp.active = 0; renderBp(); renderHeader(); later(); toast('Back to your normal width'); return; }
    if (tools.zoom) press('zoom', false);
    await zoomTo(await widthFactor(w)); bp.active = w; renderBp(); renderHeader(); setTab('issues'); later();
    toast(`Showing ${w}px — issues rescanned at this width`);
  }

  // ---------- launch readiness: security headers, cookies, third parties (what enterprise security and legal ask for) ----------
  const CONSENT_COOKIE = /^(CookieConsent|OptanonConsent|OptanonAlertBoxClosed|fs-cc|cookieyes-consent|cmplz_|CookieScriptConsent|didomi_token|euconsent|axeptio|usercentrics|uc_|osano|termly|cookie_?consent)/i;
  const VENDORS = [[/google|gstatic|doubleclick|googleapis|youtube|ytimg/, 'Google'], [/facebook|fbcdn|instagram/, 'Meta'], [/webflow|website-files|wdfl\.co/, 'Webflow'], [/jsdelivr|unpkg|cdnjs|jquery\.com|skypack|esm\.sh/, 'Public CDN'],
    [/hotjar/, 'Hotjar'], [/clarity\.ms|bing\.com|microsoft/, 'Microsoft'], [/linkedin|licdn/, 'LinkedIn'], [/hubspot|hs-scripts|hs-analytics|hsforms/, 'HubSpot'], [/intercom/, 'Intercom'], [/vimeo/, 'Vimeo'], [/typekit|adobe/, 'Adobe'], [/cloudflare/, 'Cloudflare'],
    [/tiktok/, 'TikTok'], [/twitter|twimg|x\.com/, 'X'], [/stripe/, 'Stripe'], [/segment/, 'Segment'], [/cookiebot|onetrust|cookielaw|cookieyes|usercentrics|osano|termly|iubenda/, 'Consent tool'], [/finsweet/, 'Finsweet'], [/fonts\.|typography|fontawesome/, 'Fonts']];
  const vendorOf = h => (VENDORS.find(([rx]) => rx.test(h)) || [0, ''])[1];
  function thirdParties() {
    const base = location.hostname.replace(/^www\./, ''), m = new Map();
    performance.getEntriesByType('resource').forEach(r => {
      let u; try { u = new URL(r.name); } catch (e) { return; }
      if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname || u.hostname === base || u.hostname.endsWith('.' + base)) return;
      const e = m.get(u.hostname) || { host: u.hostname, vendor: vendorOf(u.hostname), n: 0, bytes: 0, types: new Set() };
      e.n++; e.bytes += r.transferSize || r.encodedBodySize || 0; e.types.add(r.initiatorType === 'xmlhttprequest' || r.initiatorType === 'fetch' || r.initiatorType === 'beacon' ? 'data' : r.initiatorType === 'link' ? 'css' : r.initiatorType); m.set(u.hostname, e);
    });
    return [...m.values()].sort((a, b) => b.n - a.n);
  }
  let ent = { issues: [], ran: false, headers: null, cookies: null };
  async function entTest() {
    const out = [], rows = [];
    let h = null;
    try { h = (await fetch(location.href, { cache: 'no-store', credentials: 'same-origin' })).headers; } catch (e) { /* blocked: headers stay unknown */ }
    if (h && LOCAL) rows.push({ k: 'Headers', v: 'not checked on a local dev server — run on the live domain', st: 'ok' });
    else if (h) {
      const hv = n => h.get(n) || '', check = (k, ok, good, bad, sev = 'warn') => { rows.push({ k, v: ok ? good : bad, st: ok ? 'ok' : 'warn' }); if (!ok) out.push({ cat: 'security', sev, el: null, msg: `${k}: ${bad}`, kind: 'sec-header' }); };
      const hsts = hv('strict-transport-security'), age = +((/max-age=(\d+)/i.exec(hsts) || [])[1] || 0), csp = hv('content-security-policy');
      check('HSTS', location.protocol === 'https:' && age >= 15552000, `max-age ${Math.round(age / 86400)} days`, location.protocol !== 'https:' ? 'the page is on http' : hsts ? `max-age only ${Math.round(age / 86400)} days (6 months or more expected)` : 'missing — the first visit can be downgraded to http');
      check('Content-Security-Policy', !!csp, short(csp, 60), hv('content-security-policy-report-only') ? 'report-only — nothing is blocked yet' : 'missing — injected scripts would run freely');
      check('Clickjacking', /frame-ancestors/i.test(csp) || /deny|sameorigin/i.test(hv('x-frame-options')), /frame-ancestors/i.test(csp) ? 'CSP frame-ancestors' : 'X-Frame-Options ' + hv('x-frame-options'), 'no X-Frame-Options or frame-ancestors — any site can frame this one');
      check('X-Content-Type-Options', /nosniff/i.test(hv('x-content-type-options')), 'nosniff', 'missing nosniff');
      check('Referrer-Policy', !!hv('referrer-policy'), hv('referrer-policy'), 'not set — full URLs can leak to other sites');
      check('Permissions-Policy', !!hv('permissions-policy'), short(hv('permissions-policy'), 50), 'not set — camera, microphone and location aren\'t locked down');
      const pw = hv('x-powered-by'), srv = /\d/.test(hv('server')) ? hv('server') : '';
      if (pw || srv) { const v = [pw && 'X-Powered-By: ' + pw, srv && 'Server: ' + srv].filter(Boolean).join(' · '); rows.push({ k: 'Server details', v, st: 'warn' }); out.push({ cat: 'security', sev: 'warn', el: null, msg: v, kind: 'sec-exposed' }); }
    }
    let cookies = [];
    if (EXT) {
      const urls = [...new Set(performance.getEntriesByType('resource').map(r => { try { return new URL(r.name).origin + '/'; } catch (e) { return ''; } }).concat(location.origin + '/').filter(u => u.startsWith('http')))].slice(0, 300);
      try { cookies = (await ask({ type: 'cookies', urls })).cookies || []; } catch (e) { /* no debugger: cookies unknown */ }
      cookies.forEach(c => { c.cat = TRACK_COOKIE.test(c.name) ? 'Analytics / ads' : CONSENT_COOKIE.test(c.name) ? 'Consent' : ''; c.first = ('.' + location.hostname).endsWith('.' + c.domain.replace(/^\./, '')); });
      const bad = cookies.filter(c => c.first && location.protocol === 'https:' && !c.secure);
      if (bad.length) out.push({ cat: 'privacy', sev: 'warn', el: null, msg: `${bad.length} cookie${bad.length > 1 ? 's' : ''} without Secure: ${bad.slice(0, 8).map(c => c.name).join(', ')}`, kind: 'cookie-insecure' });
    }
    return { issues: out, ran: true, headers: h ? rows : null, cookies: EXT ? cookies : null };
  }
  async function runEnt() {
    $('entres').textContent = 'Reading headers and cookies…';
    ent = await entTest();
    issues = issues.filter(i => !/^(sec-header|sec-exposed|cookie-insecure)$/.test(i.kind)).concat(unignored(ent.issues));
    $('entres').textContent = `${ent.headers ? `${ent.headers.filter(r => r.st === 'ok').length} of ${ent.headers.length} security headers` : 'headers not readable'} · ${ent.cookies ? ent.cookies.length + ' cookies' : 'cookies need the extension'} · ${thirdParties().length} third-party domains — details in the Page tab`;
    renderMarkers(); renderPanel();
    toast(ent.issues.length ? 'Launch problems added under Security and Tracking & cookies' : 'Headers and cookies look right');
  }
  const csv = rows => rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const cookieExp = c => (c.session || c.expires < 0 ? 'session' : Math.max(0, Math.round((c.expires * 1000 - Date.now()) / 86400000)) + ' days');
  function renderEnt(pane) { // Page tab: security headers, third parties, cookies
    const sec = (title, n, btn, body) => { const d = document.createElement('div'); d.className = 'grp'; d.innerHTML = `<div class="gh"><span>${title}</span><span class="n">${n}</span>${btn ? `<button class="ref link">${btn}</button>` : ''}</div><div class="gl">${body}</div>`; pane.append(d); return d; };
    const row = (k, v, st, hint) => `<div class="row"><span class="k2">${esc(k)}</span><span class="v"><span class="st ${st}"></span>${esc(v)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></div>`;
    const tp = thirdParties();
    const t = sec('Third parties', tp.length + ' domains', tp.length ? 'Copy CSV' : '', tp.length ? tp.slice(0, 40).map(e => row(e.vendor || e.host, `${e.n} request${e.n > 1 ? 's' : ''} · ${[...e.types].join(', ')}${e.bytes ? ' · ' + kb(e.bytes) : ''}`, 'info', e.vendor ? e.host : '')).join('') : '<p class="empty">Nothing loads from other domains.</p>');
    if (tp.length) t.querySelector('button').onclick = () => clip(csv([['Domain', 'Vendor', 'Requests', 'Types', 'Bytes']].concat(tp.map(e => [e.host, e.vendor, e.n, [...e.types].join(' '), e.bytes]))), 'Third parties copied as CSV — paste into a sheet');
    if (!ent.ran) { sec('Security & cookies', '', '', '<p class="empty">Run Checks → Launch readiness to read the security headers and list the cookies.</p>'); return; }
    if (ent.headers) sec('Security headers', `${ent.headers.filter(r => r.st === 'ok').length} / ${ent.headers.length}`, '', ent.headers.map(r => row(r.k, r.v, r.st)).join(''));
    if (ent.cookies) {
      const c = sec('Cookies', ent.cookies.length, ent.cookies.length ? 'Copy CSV' : '', ent.cookies.length ? ent.cookies.slice(0, 80).map(k => row(k.name, `${k.domain} · ${cookieExp(k)}`, k.cat === 'Analytics / ads' ? 'warn' : 'info', [k.cat, k.secure ? 'Secure' : 'not Secure', k.httpOnly ? 'HttpOnly' : '', k.sameSite ? 'SameSite=' + k.sameSite : ''].filter(Boolean).join(' · '))).join('') : '<p class="empty">No cookies for this page and its requests.</p>');
      if (ent.cookies.length) c.querySelector('button').onclick = () => clip(csv([['Name', 'Domain', 'Category', 'Expires', 'Secure', 'HttpOnly', 'SameSite', 'First party']].concat(ent.cookies.map(k => [k.name, k.domain, k.cat || 'Unknown', cookieExp(k), k.secure, k.httpOnly, k.sameSite || '', k.first]))), 'Cookies copied as CSV — a start for the cookie policy');
    }
  }

  // ---------- unused code (DevTools Coverage over a fresh load in a background tab) ----------
  let cov = { issues: [], ran: false, js: [], css: [] };
  const pctUnused = f => (f.total ? Math.round((1 - f.used / f.total) * 100) : 0);
  async function runCov() {
    $('covres').textContent = 'Loading the page in a background tab with coverage on…';
    const r = (await ask({ type: 'coverage' })).res, byWaste = (a, b) => (b.total - b.used) - (a.total - a.used);
    const name = u => (u === 'inline' ? 'Inline styles' : u === r.page ? 'Inline scripts on this page' : fileName(u));
    const sum = list => list.reduce((a, f) => ({ total: a.total + f.total, used: a.used + f.used }), { total: 0, used: 0 });
    cov = { ran: true, js: r.js.sort(byWaste).map(f => ({ ...f, name: name(f.url) })), css: r.css.sort(byWaste).map(f => ({ ...f, name: name(f.url) })), issues: [] };
    cov.issues = cov.js.filter(f => f.total > 51200 && pctUnused(f) >= 60).slice(0, 5).map(f => ({ cat: 'performance', sev: 'warn', el: null, msg: `${f.name}: ${kb(f.total)}, ${pctUnused(f)}% never runs on this page`, kind: 'unused-code' }));
    issues = issues.filter(i => i.kind !== 'unused-code').concat(unignored(cov.issues));
    const j = sum(cov.js), c = sum(cov.css);
    $('covres').textContent = `JS ${kb(j.total)} · ${pctUnused(j)}% unused · CSS ${kb(c.total)} · ${pctUnused(c)}% unused — files in the Page tab`;
    renderMarkers(); renderPanel();
    toast(cov.issues.length ? 'Big unused scripts added under Issues → Performance' : 'Coverage done — see the Page tab');
  }
  function codeList() { // every script on the page: where it comes from, size, how it loads
    const res = new Map(performance.getEntriesByType('resource').map(r => [r.name, r]));
    return [...document.scripts].filter(x => !mine(x) && !/json|template|html/i.test(x.type)).map(x => {
      const r = x.src && res.get(x.src);
      return { name: x.src ? fileName(x.src) : 'inline · ' + short(x.text.trim().replace(/\s+/g, ' '), 40), src: x.src, size: x.src ? (r ? r.decodedBodySize || r.encodedBodySize || 0 : 0) : x.text.length,
        where: x.closest('.w-embed') ? 'Embed' : x.closest('head') ? 'head' : 'body', mode: x.type === 'module' ? 'module' : x.async ? 'async' : x.defer ? 'defer' : x.src && x.closest('head') ? 'blocking' : '',
        webflow: /webflow|website-files|d3e54v103j8qbb\.cloudfront\.net/.test(x.src) };
    });
  }
  function renderDev(pane) { // Page tab: main thread at load, custom code, unused code
    const sec = (title, n, btn, body) => { const d = document.createElement('div'); d.className = 'grp'; d.innerHTML = `<div class="gh"><span>${title}</span><span class="n">${n}</span>${btn ? `<button class="ref link">${btn}</button>` : ''}</div><div class="gl">${body}</div>`; pane.append(d); return d; };
    const row = (k, v, st, hint) => `<div class="row"><span class="k2">${esc(k)}</span><span class="v"><span class="st ${st}"></span>${esc(v)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></div>`;
    const mt = mainThread();
    sec('Main thread at load', PerformanceObserver.supportedEntryTypes.includes('long-animation-frame') ? `${Math.round(mt.blocking)} ms blocking` : 'needs Chrome 123+', '',
      mt.scripts.length ? mt.scripts.map(x => row(fileName(x.src), Math.round(x.ms) + ' ms', x.ms >= 500 ? 'bad' : x.ms >= 150 ? 'warn' : 'ok', '')).join('') + `<p class="res" style="padding:6px 8px">Time each script ran inside long frames while the page loaded. Reload & scan for a clean measurement.</p>` : '<p class="empty">No long frames while loading — or the page loaded before the overlay could see them.</p>');
    const code = codeList(), embeds = [...document.querySelectorAll('.w-embed')].filter(e => !mine(e));
    const cs = sec('Custom code', `${code.length} scripts · ${embeds.length} embeds`, code.length ? 'Copy CSV' : '', code.length ? code.slice(0, 40).map(x => row(x.name, `${x.size ? kb(x.size) : 'size unknown'} · ${x.where}${x.mode ? ' · ' + x.mode : ''}${x.webflow ? ' · Webflow' : ''}`, x.mode === 'blocking' ? 'warn' : 'info', '')).join('') : '<p class="empty">No scripts.</p>');
    if (code.length) cs.querySelector('button').onclick = () => clip(csv([['Script', 'URL', 'Bytes', 'Where', 'Loading']].concat(code.map(x => [x.name, x.src || 'inline', x.size, x.where, x.mode || 'normal']))), 'Scripts copied as CSV');
    if (!cov.ran) { sec('Unused code', '', '', '<p class="empty">Run Checks → Unused code to see how much JS and CSS never runs.</p>'); return; }
    const files = cov.js.map(f => ['JS', f]).concat(cov.css.map(f => ['CSS', f])).sort((a, b) => (b[1].total - b[1].used) - (a[1].total - a[1].used)).slice(0, 30);
    sec('Unused code', 'fresh load', '', files.map(([t, f]) => row(f.name, `${t} · ${kb(f.total)} · ${pctUnused(f)}% unused`, t === 'JS' && f.total > 51200 && pctUnused(f) >= 60 ? 'warn' : 'info', '')).join('') + '<p class="res" style="padding:6px 8px">Code can run later — on scroll, click or another page. Treat it as a hint, not a delete list.</p>');
  }

  // ---------- content stress: real-world content at every breakpoint, nothing saved, the CMS untouched ----------
  // ponytail: text nodes are edited in place and restored; empty CMS lists aren't simulated (the empty-list check covers live ones)
  const LONG_HEAD = 'Everything your team needs to plan, write, review and publish content across every channel, region and language, without spreadsheets, endless threads or last-minute surprises';
  const LONG_WORD = 'Rechtsschutzversicherungsgesellschaften';
  const DE = 'Unsere Lösung unterstützt Unternehmen jeder Größe dabei, Arbeitsabläufe zuverlässig zu automatisieren und Entscheidungen nachvollziehbar zu dokumentieren. ';
  let stress = { issues: [], ran: false, results: [], active: 0, undo: null };
  function stressApply() {
    if (stress.undo) return;
    const undo = [], pick = q => [...document.body.querySelectorAll(q)].filter(el => !mine(el) && !el.closest(BP_SKIP));
    const longest = el => { let best = null; const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) if (n.data.trim() && (!best || n.data.length > best.data.length)) best = n; return best; };
    const set = (el, f) => { const n = longest(el); if (!n || n.__qaS) return; const o = n.data; n.__qaS = 1; n.data = o.replace(/\S(?:[\s\S]*\S)?/, f); undo.push(() => { n.data = o; delete n.__qaS; }); };
    pick('h1, h2').forEach(el => set(el, t => (t + ' ' + LONG_HEAD).slice(0, Math.max(200, t.length))));
    pick('h3, h4, h5, h6').forEach(el => set(el, t => t + ' ' + LONG_WORD));
    pick('p, li, blockquote, figcaption').forEach(el => set(el, t => t + ' ' + DE.repeat(4).slice(0, Math.max(24, Math.round(t.length * 0.4))).trim()));
    pick('button, a.w-button, a[class*="button"], a[class*="btn"]').forEach(el => set(el, t => t + ' jetzt kostenlos'));
    document.querySelectorAll('.w-dyn-item').forEach((it, i) => { if (i % 2) it.querySelectorAll('img').forEach(img => { const o = img.style.display; img.style.display = 'none'; undo.push(() => (img.style.display = o)); }); }); // every other card: empty image field
    stress.undo = () => { undo.reverse().forEach(f => f()); stress.undo = null; };
  }
  const layoutNow = () => unignored(scan()).filter(i => (i.cat === 'layout' || i.cat === 'overflow') && i.sev !== 'info' && i.el);
  async function runStress() {
    if (bp.busy) return;
    bp.busy = true; if (tools.zoom) press('zoom', false);
    if (stress.undo) stress.undo();
    const found = new Map(), results = [], key = i => i.kind + '|' + selector(i.el);
    try {
      for (const [w, label] of BPS) {
        if (!host.isConnected) return;
        $('stressres').innerHTML = `<p class="res">Checking ${w}px…</p>`;
        await zoomTo(await widthFactor(w)); await wait(700);
        const base = new Set(layoutNow().map(key));
        stressApply(); await wait(400);
        const fresh = layoutNow().filter(i => !base.has(key(i))); // only what the long content broke
        stress.undo();
        fresh.forEach(i => { const f = found.get(key(i)); f ? f.w.push(w) : found.set(key(i), { i, w: [w] }); });
        results.push({ w, label, n: fresh.length });
      }
    } finally { if (stress.undo) stress.undo(); await zoomTo(0); bp.busy = false; }
    stress = { ...stress, ran: true, results, active: 0, issues: [...found.values()].slice(0, 60).map(({ i, w }) => ({ cat: 'layout', sev: 'warn', el: i.el, msg: `${i.msg.replace(/\.$/, '')} · with long content at ${w.join(', ')} px`, tag: 'stress', kind: 'stress-break' })) };
    renderStress(); renderHeader(); later();
    toast(stress.issues.length ? `${stress.issues.length} places break with long content — see Issues → Layout` : 'The layout holds with long content at every width');
  }
  function renderStress() {
    const box = $('stressres');
    if (!stress.results.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="bp"></div><p class="res" style="color:#9b9ba5;margin-top:6px">Click a width to see the page with the long content; click it again to restore.</p>';
    stress.results.forEach(r => {
      const b = document.createElement('button'); b.setAttribute('aria-pressed', String(stress.active === r.w));
      b.innerHTML = `<b>${r.w}</b><small></small><em><span class="${r.n ? 'w' : ''}">${r.n}</span></em>`;
      b.querySelector('small').textContent = r.label + (r.n ? ` · ${r.n} broke` : ' · holds');
      b.onclick = () => blocked() || stressWidth(r.w);
      box.firstChild.append(b);
    });
  }
  async function stressWidth(w) {
    if (stress.active === w) { if (stress.undo) stress.undo(); stress.active = 0; await zoomTo(0); toast('Original content and width restored'); }
    else { if (tools.zoom) press('zoom', false); stressApply(); await zoomTo(await widthFactor(w)); stress.active = w; toast(`${w}px with long content — nothing is saved, close or click again to restore`); }
    renderStress(); renderHeader(); later();
  }

  // ---------- consent: a first visit with no cookies, every request and cookie recorded before any click ----------
  const TRACK_COOKIE = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_hj|_clck|_clsk|_uet|_ttp|_tt_|_pin_|_scid|li_|lidc$|bcookie$|bscookie$|AnalyticsSyncHistory$|IDE$|test_cookie$|MUID$|NID$|hubspotutk$|__hs|ajs_)/;
  let consent = { issues: [], ran: false };
  function consentResult(r) {
    const out = [], banner = r.banner ? consentBanner() || null : null; // r.banner: seen on the fresh visit; outline it here if it's showing
    const fired = TRACKERS.filter(([, rx]) => r.reqs.some(u => rx.test(u) && !/[?&]gcs=G100/.test(u))).map(([n]) => n);
    const cookies = [...new Set(r.cookies.filter(c => TRACK_COOKIE.test(c.name)).map(c => c.name))];
    if (fired.length) out.push({ cat: 'privacy', sev: r.banner ? 'error' : 'warn', el: banner, msg: `First visit, before any click: ${fired.join(', ')} ${r.banner ? 'fired while the banner waits' : 'fired, no cookie banner found'}`, tag: 'consent', kind: r.banner ? 'tracker-before-consent' : 'no-consent' });
    if (cookies.length) out.push({ cat: 'privacy', sev: r.banner ? 'error' : 'warn', el: banner, msg: `First visit, before any click: ${cookies.slice(0, 12).join(', ')}${cookies.length > 12 ? '…' : ''}`, tag: 'cookies', kind: 'cookie-before-consent' });
    consent = { issues: out, ran: true };
    $('cnres').textContent = `${r.reqs.length} requests · ${r.cookies.length} cookies · ${r.banner ? 'banner found' : 'no banner found'} · trackers before consent: ${fired.join(', ') || 'none'} · tracking cookies: ${cookies.join(', ') || 'none'}`;
    issues = issues.filter(i => !/^(tracker-before-consent|no-consent|cookie-before-consent)$/.test(i.kind)).concat(unignored(out));
    renderMarkers(); renderPanel();
    toast(out.length ? 'Tracking before consent — see Issues → Tracking & cookies' : 'Nothing tracks before consent on a first visit');
  }
  async function runConsent() { // a background tab visits the page with this site's cookies cleared; this tab isn't reloaded
    $('cnres').textContent = 'Visiting as a first-time visitor in a background tab…';
    let saved = []; try { saved = Object.entries(localStorage); } catch (e) { /* storage blocked */ }
    try { consentResult((await ask({ type: 'consentRun', cmp: CMP })).res); }
    finally { try { localStorage.clear(); saved.forEach(([k, v]) => localStorage.setItem(k, v)); } catch (e) { /* storage blocked */ } } // the visit cleared it profile-wide: put the user's back
  }

  // ---------- compared with the last run (extension storage, per page) ----------
  const RUN_KEY = 'qa-run:' + location.origin + location.pathname;
  let lastDiff = null, showChanges = false;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  function diffRuns(prev, cur) {
    const fixed = [], added = [];
    new Set([...Object.keys(prev.kinds), ...Object.keys(cur.kinds)]).forEach(k => {
      const a = (prev.kinds[k] || {}).n || 0, b = (cur.kinds[k] || {}).n || 0, t = (cur.kinds[k] || prev.kinds[k]).t;
      if (b < a) fixed.push({ t, a, b }); if (b > a) added.push({ t, a, b });
    });
    return { prev, cur, fixed, added };
  }
  const sameRun = (a, b) => a && b && a.errors === b.errors && a.warns === b.warns && JSON.stringify(a.kinds) === JSON.stringify(b.kinds);
  async function compareAndSave() {
    if (!EXT || !chrome.storage || tools.zoom || tools.big || tools.spacing || bp.active || vision || mediaOn()) return; // only clean runs are comparable
    try {
      const cur = summary(issues), store = await chrome.storage.local.get([RUN_KEY, RUN_KEY + ':prev']);
      let last = store[RUN_KEY], base = store[RUN_KEY + ':prev'];
      // the baseline moves only when the results actually change, so repeated rescans keep comparing with the real "before"
      if (!sameRun(last, cur)) { base = last || null; await chrome.storage.local.set({ [RUN_KEY]: cur, [RUN_KEY + ':prev']: base }); saveHistory(cur); }
      if (!base) { $('delta').hidden = true; lastDiff = null; return; }
      lastDiff = diffRuns(base, cur);
      $('delta').hidden = false;
      $('delta').innerHTML = `vs ${ago(base.at)}: ${base.errors + base.warns} → <b>${cur.errors + cur.warns}</b>${lastDiff.fixed.length ? ` · ${lastDiff.fixed.length} fixed` : ''}${lastDiff.added.length ? ` · ${lastDiff.added.length} new` : ''} ›`;
    } catch (e) { /* storage unavailable — the comparison is a nice-to-have */ }
  }

  // ---------- export: standalone HTML report (print → PDF) ----------
  function reportHtml(shot) {
    const real = issues.filter(i => i.sev !== 'info'), sc = score(), e = real.filter(i => i.sev === 'error').length;
    const verdict = sc >= 90 ? 'Looks great' : sc >= 75 ? 'Good, a few fixes' : sc >= 50 ? 'Needs work' : 'Serious problems';
    const col = sc >= 90 ? '#16733a' : sc >= 60 ? '#9a5800' : '#c4271f';
    const B = brandOn(), acc = B && /^#[0-9a-f]{6}$/i.test(brand.color) ? brand.color : '#1b1b1f';
    let body = '';
    CATS.forEach(([cat, label]) => {
      const list = real.filter(i => i.cat === cat); if (!list.length) return;
      body += `<section><h2>${esc(label)} <span>${list.length}</span></h2>`;
      [...new Set(list.map(i => i.kind))].forEach(kind => {
        const occ = list.filter(i => i.kind === kind), g = guideFor(kind), sev = occ.some(i => i.sev === 'error') ? 'error' : 'warn';
        body += `<article class="${sev}"><h3>${esc(g ? g.t : occ[0].msg)} <span>×${occ.length}${occ[0].axe ? ' · axe: ' + esc(kind) : ''}</span></h3>`;
        if (g) body += `<dl><dt>Why it matters</dt><dd>${esc(g.why)}</dd><dt>Fix</dt><dd>${esc(g.fix)}</dd>${g.pl ? `<dt>In ${esc(g.plName)}</dt><dd>${esc(g.pl)}</dd>` : ''}${g.wcag ? `<dt>Reference</dt><dd><a href="${esc(g.wcag[1])}">${esc(g.wcag[0])}</a></dd>` : ''}</dl>`;
        body += '<ul>' + occ.slice(0, 40).map(i => `<li>${esc(i.msg)}${i.el ? ` <code>${esc(selector(i.el))}</code>` : ''}</li>`).join('') + (occ.length > 40 ? `<li>…and ${occ.length - 40} more</li>` : '') + '</ul></article>';
      });
      body += '</section>';
    });
    const audit = pageAudit().map(r => `<tr><td>${esc(r.sec)}</td><td>${esc(r.k)}</td><td><i class="${r.st}"></i>${esc(r.v)}</td></tr>`).join('');
    const changes = lastDiff ? `<section><h2>Since ${esc(new Date(lastDiff.prev.at).toLocaleString())}</h2><p>${lastDiff.prev.errors + lastDiff.prev.warns} → <b>${lastDiff.cur.errors + lastDiff.cur.warns}</b> issues · score ${lastDiff.prev.score} → <b>${lastDiff.cur.score}</b></p><ul>${lastDiff.fixed.map(f => `<li class="fx">Fixed: ${esc(f.t)} (${f.a} → ${f.b})</li>`).join('')}${lastDiff.added.map(f => `<li class="nw">New: ${esc(f.t)} (${f.a} → ${f.b})</li>`).join('')}</ul></section>` : '';
    const bps = bp.results.length ? `<section><h2>Breakpoints</h2><table>${bp.results.map(r => `<tr><td><b>${r.w}px</b> ${esc(r.label)}</td><td>${r.errors} errors · ${r.warns} warnings</td><td>${esc(r.top || 'clean')}</td></tr>`).join('')}</table></section>` : '';
    const kbs = kbd.ran ? `<section><h2>Keyboard</h2><p>${kbd.order.length} Tab stops · ${kbd.issues.filter(i => i.kind === 'focus-indicator').length} without visible focus · ${kbd.issues.filter(i => i.kind === 'focus-hidden').length} invisible. Focus traps in menus and modals need a manual check.</p></section>` : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${B && brand.name ? esc(brand.name) + ' · ' : ''}QA report · ${esc(location.hostname)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f8f8f9;color:#1b1b1f;font:15px/1.55 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.w{max-width:940px;margin:0 auto;padding:40px 24px 64px}
.k{font-size:13px;font-weight:500;color:#6f6f7a}
h1{font-size:30px;letter-spacing:-.03em;line-height:1.15;margin:10px 0 4px}
.url{color:#77766f;font:13px ui-monospace,Menlo,monospace;word-break:break-all;margin:0}
.hero{display:flex;align-items:center;gap:20px;flex-wrap:wrap;margin:24px 0;padding:20px 24px;background:#fff;color:#1b1b1f;border-radius:12px;box-shadow:0 0 0 1px rgb(0 0 0 / .07)}
.hero b.s{font-size:48px;line-height:1;font-weight:600;letter-spacing:-.03em;color:${col}}
.hero p{margin:0}.hero .v{font-size:17px;font-weight:600}.hero .m{color:#6f6f7a;font-size:13px}
.br{display:flex;align-items:center;gap:12px;margin-bottom:28px}.br img{max-height:40px;max-width:180px}.br b{font-size:15px}
h2{color:${acc}}
button{font:500 13px/1 inherit;padding:9px 14px;border-radius:7px;border:0;background:${acc};color:#fff;cursor:pointer;margin-left:auto}
figure{margin:0 0 28px}figure img{width:100%;border-radius:14px;border:1px solid #deddd6}figcaption{color:#77766f;font-size:13px;margin-top:6px}
section{margin:0 0 28px}h2{font-size:17px;font-weight:600;letter-spacing:-.01em;padding-bottom:8px;border-bottom:1px solid #e6e6ea}h2 span{font-size:14px;font-weight:400;color:#9b9ba5}
article{background:#fff;box-shadow:0 0 0 1px rgb(0 0 0 / .07);border-radius:10px;padding:14px 16px;margin:10px 0;break-inside:avoid}article h3::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#e5484d;margin-right:8px;vertical-align:2px}
article.warn h3::before{background:#e8930c}h3{margin:0 0 8px;font-size:15px;font-weight:600}h3 span{font-size:13px;font-weight:400;color:#9b9ba5}
dl{display:grid;grid-template-columns:120px 1fr;gap:4px 12px;margin:0 0 10px;font-size:14px}dt{color:#77766f;font-size:12px;text-transform:uppercase;letter-spacing:.06em;padding-top:2px}dd{margin:0}
ul{margin:0;padding-left:18px;font-size:14px}code{font:12px ui-monospace,Menlo,monospace;background:#f1f0ea;padding:1px 5px;border-radius:4px;color:#55544e}
table{width:100%;border-collapse:collapse;font-size:14px;background:#fff;border-radius:12px;overflow:hidden}td{padding:8px 12px;border-bottom:1px solid #eeede7;vertical-align:top}
i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;background:#bbb}i.ok{background:#5d9a00}i.warn{background:#d58a00}i.bad{background:#c0331f}i.info{background:#4a72d6}
.fx{color:#3f7d00}.nw{color:#c0331f}a{color:#141413}footer{color:#77766f;font-size:13px;margin-top:40px}
@media print{body{background:#fff}.w{padding:0}button{display:none}.hero{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="w">
${B ? `<div class="br">${brand.logo ? `<img src="${esc(brand.logo)}" alt="${esc(brand.name || 'Logo')}">` : ''}${brand.name ? `<b>${esc(brand.name)}</b>` : ''}</div>` : ''}<p class="k">Launch readiness report: accessibility, privacy, SEO and performance</p><h1>${esc(document.title || location.hostname)}</h1><p class="url">${esc(location.href)}</p>
<div class="hero"><b class="s">${sc}</b><div><p class="v">${verdict}</p><p class="m">${e} errors · ${real.length - e} warnings · ${esc(new Date().toLocaleString())}${AXE ? ' · WCAG 2.2 A/AA (axe-core)' : ''}</p></div><button onclick="print()">Save as PDF</button></div>
${shot ? `<figure><img src="${shot}" alt="Screenshot of the page with issues outlined"><figcaption>The page during the audit, issues outlined.</figcaption></figure>` : ''}
${changes}${body || '<p>No issues found by the automated checks.</p>'}${kbs}${bps}<section><h2>Page audit</h2><table>${audit}</table></section>
<footer>Automated checks catch part of WCAG problems. A manual pass with keyboard and screen reader is still needed. ${B ? `Prepared by ${esc(brand.name || '')}${brand.contact ? ' · ' + esc(brand.contact) : ''}.` : 'Generated by QA Overlay.'}</footer></div></body></html>`;
  }
  async function exportReport() {
    markHanded();
    let shot = '';
    if (EXT) {
      const p = root.querySelector('.p'); p.style.visibility = 'hidden'; await wait(120);
      try { shot = (await ask({ type: 'capture' })).dataUrl || ''; } catch (e) { /* the screenshot is optional */ }
      p.style.visibility = '';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([reportHtml(shot)], { type: 'text/html' }));
    a.download = `qa-report-${location.hostname}-${new Date().toISOString().slice(0, 10)}.html`;
    root.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Report downloaded — open it, then "Save as PDF" for a PDF');
  }

  // ---------- whole-site audit (extension): sitemap → report page ----------
  async function sitemapLocs(start = location.origin + '/sitemap.xml') { // [] when there's no sitemap
    const get = async u => { const r = await fetch(u, { credentials: 'omit' }); if (!r.ok) return []; const x = new DOMParser().parseFromString(await r.text(), 'application/xml'); return [...x.querySelectorAll('loc')].map(l => l.textContent.trim()); };
    let locs = await get(start);
    const nested = locs.filter(u => /\.xml(\?|$)/i.test(u)); // sitemap index
    if (nested.length) { locs = locs.filter(u => !nested.includes(u)); for (const n of nested.slice(0, 5)) locs = locs.concat(await get(n).catch(() => [])); }
    return locs;
  }
  async function sitemapUrls() {
    const locs = await sitemapLocs();
    // staging sitemaps often list production URLs: keep the path, audit it on this host
    return locs.map(u => { try { const x = new URL(u); return location.origin + x.pathname + x.search; } catch { return null; } }).filter(Boolean);
  }
  async function siteAudit() {
    $('siterun').disabled = true; toast('Reading the sitemap…');
    let urls = [], from = 'sitemap.xml';
    try { urls = await sitemapUrls(); } catch (e) { urls = []; }
    if (!urls.length) { from = 'links on this page'; urls = [...document.querySelectorAll('a[href]')].map(a => a.href.split('#')[0]).filter(h => h.startsWith(location.origin)); }
    urls = [...new Set([location.href.split('#')[0], ...urls])];
    const total = urls.length;
    await proLoad; urls = urls.slice(0, pro.on ? 1000 : FREE_PAGES); // Free: the first 10 pages; Pro: the whole site
    const cut = total > urls.length ? ` (${total} found — Pro audits all of them)` : '';
    try { await ask({ type: 'siteAudit', origin: location.origin, urls, from, total }); toast(`${urls.length} pages from ${from}${cut} — the site report opened in a new tab`); }
    catch (e) { toast('Site audit failed: ' + e.message); }
    $('siterun').disabled = false;
  }


  // ---------- broken links ----------
  // same-origin URL → { status } or { redirect: true, status of the final page, to }
  async function headStatus(u) {
    let r = await fetch(u, { method: 'HEAD', redirect: 'manual', credentials: 'same-origin' });
    if (r.status === 405 || r.status === 501) r = await fetch(u, { redirect: 'manual', credentials: 'same-origin' }); // server refuses HEAD
    if (r.type !== 'opaqueredirect') return { status: r.status };
    const f = await fetch(u, { method: 'HEAD', credentials: 'same-origin' }).catch(() => null);
    return { redirect: true, status: f ? f.status : 0, to: f ? f.url : '' };
  }
  const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); })); };
  let links = { issues: [], ran: false };
  async function linkCheck() {
    const first = new Map();
    const RISKY = /log-?out|sign-?out|log-?off|unsubscribe|delete|remove|destroy|cancel|cart\/clear|[?&](action|do)=/i; // a GET with cookies could act on these
    document.querySelectorAll('a[href]').forEach(a => { if (mine(a)) return; const h = a.href.split('#')[0]; if (/^https?:/.test(h) && !RISKY.test(h) && !first.has(h)) first.set(h, a); });
    const hrefs = [...first.keys()].slice(0, 300), out = [];
    let done = 0;
    const rel = h => short(h.replace(location.origin, '') || '/', 48);
    const one = async h => {
      const el = first.get(h), same = new URL(h).origin === location.origin;
      try {
        if (same) {
          const r = await headStatus(h);
          if (r.redirect) {
            if (r.status >= 400) out.push({ cat: 'links', sev: 'error', el, msg: `${rel(h)} redirects to a ${r.status}`, tag: String(r.status), kind: 'link-broken' });
            else out.push({ cat: 'links', sev: 'warn', el, msg: `${rel(h)} → ${r.to ? rel(r.to) : 'another URL'}`, tag: 'redirect', kind: 'link-redirect' });
          } else if (r.status >= 400) out.push({ cat: 'links', sev: 'error', el, msg: `${r.status} · ${rel(h)}`, tag: String(r.status), kind: 'link-broken' });
        } else if (EXT) {
          const r = await ask({ type: 'ping', url: h });
          if (!r.ok) out.push({ cat: 'links', sev: 'warn', el, msg: `Can't reach ${short(h.replace(/^https?:\/\//, ''), 48)}`, tag: 'dead?', kind: 'link-unreachable' });
        }
      } catch (e) { if (same) out.push({ cat: 'links', sev: 'error', el, msg: `Doesn't load · ${rel(h)}`, tag: '×', kind: 'link-broken' }); }
      $('lkres').textContent = `Checked ${++done} of ${hrefs.length}…`;
    };
    await pool(hrefs, 6, one);
    const ext = hrefs.filter(h => new URL(h).origin !== location.origin).length;
    return { issues: out, ran: true, checked: hrefs.length, ext };
  }
  async function runLinks() {
    $('lkrun').disabled = true;
    links = await linkCheck();
    issues = issues.filter(i => !/^link-(broken|redirect|unreachable)$/.test(i.kind)).concat(unignored(links.issues));
    const b = links.issues.filter(i => i.kind === 'link-broken').length, r = links.issues.filter(i => i.kind === 'link-redirect').length, u = links.issues.filter(i => i.kind === 'link-unreachable').length;
    $('lkres').textContent = `${links.checked} links · ${b} broken · ${r} redirects${EXT ? ` · ${u} unreachable` : links.ext ? ` · ${links.ext} external not checked (needs the extension)` : ''}`;
    $('lkrun').disabled = false; renderMarkers(); renderPanel();
    toast(links.issues.length ? 'Link problems added under Issues → Links & buttons' : 'All links answer fine');
  }

  // ---------- menus & modals ----------
  let pop = { issues: [], ran: false };
  const TRIGGERS = '[aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded], [aria-controls], .w-nav-button, .w-dropdown-toggle, .w-lightbox, [data-modal-open], [data-open-modal], [data-modal-trigger]';
  const OPENED = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open], .w-nav-overlay, .w-dropdown-list.w--open, .w-lightbox-backdrop, [role="menu"], [role="listbox"]';
  const shown2 = el => vis(el) && effOpacity(el);
  const openSet = () => new Set([...document.querySelectorAll(OPENED)].filter(e => !mine(e) && shown2(e)));
  const esc27 = () => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
  // Esc is required for things that pop up over the page (dialogs, menus, listboxes, dropdowns, popovers),
  // not for disclosures/accordions that open inside the page flow (WAI-ARIA APG disclosure pattern).
  const POPUP_ROLES = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog, [role="menu"], [role="listbox"], .w-dropdown-list, .w-nav-overlay, .w-lightbox-backdrop';
  const isPopup = box => { if (box.matches(POPUP_ROLES)) return true; for (let e = box; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'absolute' || p === 'fixed') return true; } return false; };
  async function popupTest() {
    // never click real navigation, tabs or slider arrows
    const triggers = [...document.querySelectorAll(TRIGGERS)].filter(el => !mine(el) && vis(el) && !el.matches('[role="tab"], [class*="w-slider-"]') && !(el.tagName === 'A' && el.getAttribute('href') && !/^#/.test(el.getAttribute('href')))).slice(0, 12);
    const out = [], sx = scrollX, sy = scrollY;
    let tested = 0, disclosures = 0;
    for (const t of triggers) {
      if (!host.isConnected) break;
      const before = openSet(), expBefore = t.getAttribute('aria-expanded'), name = short(accName(t) || t.tagName.toLowerCase(), 30);
      t.focus({ preventScroll: true }); t.click(); await wait(700);
      const opened = [...openSet()].filter(e => !before.has(e));
      const ctrl = t.getAttribute('aria-controls') && document.getElementById(t.getAttribute('aria-controls'));
      if (ctrl && shown2(ctrl) && !opened.includes(ctrl)) opened.unshift(ctrl);
      if (!opened.length) continue; // opened nothing we can recognise — not a popup trigger
      tested++;
      const box = opened[0];
      if (!isPopup(box)) { // accordion / disclosure: only the expanded state matters, then fold it back
        disclosures++;
        if (expBefore !== null && t.getAttribute('aria-expanded') !== 'true') out.push({ cat: 'keyboard', sev: 'warn', el: t, msg: `"${name}" expands content, aria-expanded stays "${t.getAttribute('aria-expanded')}"`, tag: 'expanded?', kind: 'expanded-state' });
        t.click(); await wait(500);
        continue;
      }
      const isDialog = box.matches('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog, .w-lightbox-backdrop');
      if (expBefore !== null && t.getAttribute('aria-expanded') !== 'true') out.push({ cat: 'keyboard', sev: 'warn', el: t, msg: `"${name}" opens something, aria-expanded stays "${t.getAttribute('aria-expanded')}"`, tag: 'expanded?', kind: 'expanded-state' });
      if (isDialog && !box.contains(document.activeElement)) out.push({ cat: 'keyboard', sev: 'error', el: t, msg: `Focus stays behind the dialog opened by "${name}"`, tag: 'focus?', kind: 'dialog-focus' });
      esc27(); await wait(600);
      const stillOpen = shown2(box) && (!box.classList.contains('w-dropdown-list') || box.classList.contains('w--open'));
      if (stillOpen) {
        out.push({ cat: 'keyboard', sev: isDialog ? 'error' : 'warn', el: t, msg: `Esc doesn't close what "${name}" opens`, tag: 'Esc', kind: 'esc-close' });
        t.click(); await wait(600); // put the page back the way it was
        if (shown2(box)) { const c = box.querySelector('[aria-label*="close" i], [class*="close"]') || [...box.querySelectorAll('button, a, [role="button"]')].find(b => /^(close|×|✕|x)$/i.test(text(b))); if (c) { c.click(); await wait(500); } }
      } else if (isDialog && document.activeElement !== t) out.push({ cat: 'keyboard', sev: 'warn', el: t, msg: `Focus doesn't return to "${name}" after closing`, tag: 'return?', kind: 'focus-return' });
    }
    scrollTo(sx, sy);
    return { issues: out, ran: true, tested, disclosures, found: triggers.length };
  }
  async function runPopups() {
    $('poprun').disabled = true; $('popres').textContent = 'Opening menus and dialogs…';
    pop = await popupTest();
    issues = issues.filter(i => !['expanded-state', 'dialog-focus', 'esc-close', 'focus-return'].includes(i.kind)).concat(unignored(pop.issues));
    $('popres').textContent = `${pop.found} possible triggers · ${pop.tested - pop.disclosures} popups · ${pop.disclosures} accordions/disclosures (no Esc needed) · ${pop.issues.length} problems`;
    $('poprun').disabled = false; renderMarkers(); renderPanel();
    toast(pop.tested ? (pop.issues.length ? 'Menu/modal problems added under Issues → Keyboard' : 'Menus and dialogs behave — still try Tab inside them by hand') : 'No menus or dialogs recognised on this page');
  }

  // ---------- forms: try to send empty and with a wrong email — the submit event is always swallowed ----------
  let forms = { issues: [], ran: false };
  const FIELD = 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea';
  const labelOf = f => { const l = (f.id && document.querySelector(`label[for="${CSS.escape(f.id)}"]`)) || f.closest('label'); return (l ? text(l) : '') || f.getAttribute('aria-label') || ''; };
  const emailish = f => f.type === 'email' || (/^(text|)$/.test(f.type) && /e-?mail/i.test([f.name, f.id, f.placeholder, f.getAttribute('autocomplete'), labelOf(f)].join(' ')));
  const required = f => f.required || f.getAttribute('aria-required') === 'true';
  const textsIn = box => new Set([...box.querySelectorAll('*')].filter(e => !mine(e) && ownText(e) && vis(e) && effOpacity(e)));
  const announced = (e, fields) => !!e.closest('[role="alert"], [role="status"], [aria-live]:not([aria-live="off"])')
    || fields.some(f => `${f.getAttribute('aria-describedby') || ''} ${f.getAttribute('aria-errormessage') || ''}`.split(/\s+/).some(id => { const r = id && document.getElementById(id); return r && r.contains(e); }));
  async function attempt(form, box, fields, fill) {
    let sent = false;
    const block = e => { if (e.target === form) { sent = true; e.preventDefault(); e.stopImmediatePropagation(); } }; // capture on window runs before every page handler
    addEventListener('submit', block, true);
    const before = textsIn(box);
    fields.forEach(fill);
    try { form.requestSubmit(); } catch (e) { /* nothing to submit with */ }
    await wait(500);
    removeEventListener('submit', block, true);
    return { sent, fresh: [...textsIn(box)].filter(e => !before.has(e)) };
  }
  async function formTest() {
    const list = [...document.forms].filter(f => !mine(f) && vis(f) && f.querySelector(FIELD) && !f.matches('[role="search"], [action*="search"]') && ![...f.querySelectorAll(FIELD)].every(x => x.type === 'search')).slice(0, 10);
    const out = [], sx = scrollX, sy = scrollY, back = document.activeElement;
    for (const form of list) {
      const box = form.closest('.w-form') || form, fields = [...form.querySelectorAll(FIELD)].filter(f => !f.disabled && vis(f));
      const name = short(form.getAttribute('aria-label') || form.getAttribute('name') || form.getAttribute('data-name') || form.id || 'form', 24);
      const saved = fields.map(f => [f.value, f.checked, f.selectedIndex]);
      const restore = () => fields.forEach((f, i) => { if (f.tagName === 'SELECT') f.selectedIndex = saved[i][2]; else if (/^(checkbox|radio)$/.test(f.type)) f.checked = saved[i][1]; else if (f.type !== 'file') f.value = saved[i][0]; });
      fields.filter(required).forEach(f => { if (!/\*|required|обязат|обов|pflicht|requis|obligator/i.test(labelOf(f) + ' ' + (f.placeholder || ''))) out.push({ cat: 'forms', sev: 'warn', el: f, msg: `Required, but the label doesn't say so · "${short(labelOf(f) || f.name || f.type, 28)}"`, tag: 'req?', kind: 'form-required-unmarked' }); });
      const silent = (r, fs) => r.fresh.filter(e => !announced(e, fs)).slice(0, 3).forEach(e => out.push({ cat: 'forms', sev: 'error', el: e, msg: `Error shown but not announced · "${short(ownText(e), 34)}"`, tag: 'silent', kind: 'form-error-silent' }));
      // 1 · everything empty
      const empty = await attempt(form, box, fields, f => { if (f.tagName === 'SELECT') f.selectedIndex = 0; else if (/^(checkbox|radio)$/.test(f.type)) f.checked = false; else if (f.type !== 'file') f.value = ''; });
      if (empty.sent) out.push({ cat: 'forms', sev: 'warn', el: form, msg: `"${name}" sends with every field empty${form.noValidate ? ' (novalidate — check the script by hand)' : ''}`, tag: 'empty ok', kind: 'form-no-validation' });
      else silent(empty, fields);
      restore();
      // 2 · required fields filled, emails wrong
      const mails = fields.filter(emailish);
      if (mails.length) {
        const bad = await attempt(form, box, fields, f => {
          if (emailish(f)) f.value = 'not-an-email';
          else if (!required(f)) return;
          else if (f.tagName === 'SELECT') f.selectedIndex = f.options.length - 1;
          else if (/^(checkbox|radio)$/.test(f.type)) f.checked = true;
          else if (f.type !== 'file') f.value = ({ number: '1', tel: '123456789', url: 'https://example.com', date: '2026-01-01' })[f.type] || 'QA test';
        });
        if (bad.sent) mails.forEach(f => out.push({ cat: 'forms', sev: 'error', el: f, msg: `Accepts "not-an-email"${f.type === 'email' ? '' : ` · field is type="${f.type || 'text'}"`}`, tag: 'bad email', kind: 'form-invalid-accepted' }));
        else silent(bad, fields);
        restore();
      }
    }
    if (back && back.focus && back !== document.body) back.focus({ preventScroll: true }); else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    scrollTo(sx, sy);
    return { issues: out, ran: true, tested: list.length };
  }
  async function runForms() {
    $('fmrun').disabled = true; $('fmres').textContent = 'Trying the forms…';
    forms = await formTest();
    issues = issues.filter(i => !/^form-(no-validation|invalid-accepted|error-silent|required-unmarked)$/.test(i.kind)).concat(unignored(forms.issues));
    $('fmres').textContent = forms.tested ? `${forms.tested} forms · ${forms.issues.length} problems · nothing was sent` : 'No forms on this page';
    $('fmrun').disabled = false; renderMarkers(); renderPanel();
    toast(forms.issues.length ? 'Form problems added under Issues → Forms' : forms.tested ? 'Forms stop empty and invalid input' : 'No forms on this page');
  }

  // ---------- SEO files: hreflang, robots.txt, sitemap ----------
  let seo = { issues: [], ran: false };
  const bare = u => u.split('#')[0].replace(/\/$/, '');
  function robotsBlocks(txt, path) { // Google rules: group for *, longest matching pattern wins, Allow wins a tie
    const groups = [], maps = []; let g = null, ua = false;
    txt.split(/\r?\n/).forEach(line => {
      const m = /^\s*([\w-]+)\s*:\s*([^#]*?)\s*(#.*)?$/.exec(line); if (!m) return;
      const k = m[1].toLowerCase(), v = m[2];
      if (k === 'user-agent') { if (!ua) groups.push(g = { ua: [], rules: [] }); g.ua.push(v.toLowerCase()); ua = true; return; }
      ua = false;
      if (k === 'sitemap') maps.push(v); else if (g && (k === 'allow' || k === 'disallow') && v) g.rules.push({ allow: k === 'allow', p: v });
    });
    const rx = p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    const hit = groups.filter(x => x.ua.includes('*')).flatMap(x => x.rules).filter(r => rx(r.p).test(path)).sort((a, b) => b.p.length - a.p.length || b.allow - a.allow)[0];
    return { block: hit && !hit.allow ? hit.p : '', maps };
  }
  async function seoTest() {
    const out = [], P = (kind, sev, msg) => out.push({ cat: 'page', sev, el: null, msg, kind });
    const note = t => ($('seores').textContent = t);
    // hreflang
    const alts = [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(l => ({ lang: l.getAttribute('hreflang').trim(), href: l.href }));
    const here = bare((document.querySelector('link[rel="canonical"]') || {}).href || location.href);
    let altOther = 0;
    if (alts.length) {
      note('hreflang…');
      const langs = alts.map(a => a.lang.toLowerCase());
      alts.forEach(a => { if (!/^(x-default|[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|\d{3}))?)$/i.test(a.lang)) P('hreflang', 'error', `Invalid code "${a.lang}"`); else if (/-uk$/i.test(a.lang)) P('hreflang', 'error', `"${a.lang}" — the UK region code is GB`); });
      [...new Set(langs.filter((l, i) => langs.indexOf(l) !== i))].forEach(l => P('hreflang', 'warn', `"${l}" is listed more than once`));
      if (!alts.some(a => bare(a.href) === here)) P('hreflang', 'warn', 'This page is missing from its own hreflang list');
      if (!langs.includes('x-default')) P('hreflang', 'warn', 'No x-default for visitors in other languages');
      await pool(alts.filter(a => bare(a.href) !== here), 4, async a => {
        if (new URL(a.href).origin !== location.origin) { altOther++; return; } // other domains: CORS blocks reading them
        try {
          const r = await fetch(a.href, { credentials: 'omit' });
          if (!r.ok) return P('hreflang', 'error', `${a.lang} version returns ${r.status} · ${short(a.href.replace(location.origin, ''), 40)}`);
          const d = new DOMParser().parseFromString(await r.text(), 'text/html');
          const backs = [...d.querySelectorAll('link[rel="alternate"][hreflang]')].map(l => bare(new URL(l.getAttribute('href'), a.href).href));
          if (!backs.includes(here) && !backs.includes(bare(location.href))) P('hreflang', 'error', `${a.lang} version doesn't link back to this page`);
        } catch (e) { P('hreflang', 'error', `${a.lang} version doesn't load`); }
      });
    }
    // robots.txt
    note('robots.txt…');
    let maps = [];
    const rr = await fetch(location.origin + '/robots.txt', { credentials: 'omit' }).catch(() => null);
    if (!rr || !rr.ok) P('robots', 'warn', `No robots.txt (${rr ? rr.status : 'no answer'})`);
    else if (!STAGING) { // staging is blocked on purpose
      const rb = robotsBlocks(await rr.text(), location.pathname + location.search); maps = rb.maps;
      if (rb.block === '/') P('robots', 'error', 'robots.txt blocks the whole site (Disallow: /)');
      else if (rb.block) P('robots', 'error', `This page is blocked by Disallow: ${rb.block}`);
      if (!maps.length) P('robots', 'warn', 'No Sitemap: line in robots.txt');
      maps.forEach(m => { try { if (new URL(m).host !== location.host) P('robots', 'warn', `Sitemap: points to ${new URL(m).host}`); } catch (e) { P('robots', 'warn', `Sitemap: "${short(m, 40)}" isn't a full URL`); } });
    }
    // a page that can't exist must answer 404; the other trailing-slash spelling must redirect, not serve a copy
    note('404 page…');
    const miss = await fetch(location.origin + '/qa-overlay-missing-' + Date.now(), { credentials: 'omit' }).catch(() => null);
    if (miss && miss.ok) P('site-404', 'error', `A page that doesn't exist answers ${miss.status} (soft 404)`);
    if (miss && WF && /The page you are looking for doesn.t exist or has been moved/i.test(await miss.clone().text().catch(() => ''))) P('default-404', 'warn', 'The 404 page still has Webflow\'s default text');
    else if (miss && miss.status !== 404 && miss.status !== 410) P('site-404', 'warn', `Missing pages answer ${miss.status}, not 404`);
    if (location.pathname !== '/') {
      const other = location.pathname.endsWith('/') ? location.pathname.slice(0, -1) : location.pathname + '/';
      const r = await fetch(location.origin + other + location.search, { credentials: 'omit' }).catch(() => null);
      if (r && r.ok && !r.redirected) P('url-duplicate', 'warn', `Both ${short(location.pathname, 30)} and ${short(other, 30)} answer 200`);
    }
    // sitemap
    note('sitemap…');
    const start = maps.find(m => { try { return new URL(m).origin === location.origin; } catch (e) { return false; } });
    const locs = await sitemapLocs(start).catch(() => []);
    if (!locs.length) P('sitemap-broken', 'warn', 'No sitemap.xml (or it lists no URLs)');
    const own = [];
    let foreign = 0;
    locs.forEach(u => { let x; try { x = new URL(u); } catch (e) { return P('sitemap-broken', 'error', `Not a URL: "${short(u, 40)}"`); }
      if (x.host === location.host) own.push(u);
      else if (STAGING || LOCAL) own.push(location.origin + x.pathname + x.search); // staging lists the live domain: check the path here
      else if (++foreign <= 10) P('sitemap-host', 'warn', `${short(u.replace(/^https?:\/\//, ''), 50)}`); });
    if (foreign > 10) P('sitemap-host', 'warn', `…and ${foreign - 10} more on other domains`);
    const urls = [...new Set(own)].slice(0, 500);
    const UTIL_PAGE = /\/(style-?guide|styleguide|components?|templates?|ui-kit|design-system|utility|untitled(-[\w-]*)?|test(-[\w-]*)?|[\w-]+-copy(-\d+)?|[\w-]+-old|old-[\w-]+)\/?$/i;
    urls.filter(u => UTIL_PAGE.test(new URL(u).pathname)).slice(0, 15).forEach(u => P('sitemap-utility', 'warn', short(new URL(u).pathname, 50)));
    let done = 0;
    await pool(urls, 6, async u => {
      const rel = short(u.replace(location.origin, '') || '/', 48);
      try { const r = await headStatus(u);
        if (r.redirect && r.status < 400) P('sitemap-redirect', 'warn', `${rel} → ${r.to ? short(r.to.replace(location.origin, ''), 40) : 'another URL'}`);
        else if (r.status >= 400) P('sitemap-broken', 'error', `${r.status} · ${rel}`);
      } catch (e) { P('sitemap-broken', 'error', `Doesn't load · ${rel}`); }
      note(`Sitemap: ${++done} of ${urls.length}…`);
    });
    return { issues: out, ran: true, alts: alts.length, altOther, sitemap: urls.length, capped: own.length > 500 };
  }
  async function runSeo() {
    $('seorun').disabled = true;
    seo = await seoTest();
    issues = issues.filter(i => !/^(hreflang|robots|sitemap-(broken|redirect|host|utility)|site-404|default-404|url-duplicate)$/.test(i.kind)).concat(unignored(seo.issues));
    $('seores').textContent = `${seo.alts ? `${seo.alts} hreflang${seo.altOther ? ` (${seo.altOther} on other domains not fetched)` : ''} · ` : 'no hreflang · '}${seo.sitemap} sitemap URLs${seo.capped ? ' (first 500)' : ''} · ${seo.issues.length} problems`;
    $('seorun').disabled = false; renderMarkers(); renderPanel();
    toast(seo.issues.length ? 'SEO file problems added under Issues → Page & SEO' : 'hreflang, robots.txt and sitemap look fine');
  }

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
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && letter(e) === 'k' && inPanel) { e.preventDefault(); e.stopPropagation(); cmdOpen() ? closeCmd() : openCmd(); return; } // e.code: works on Cyrillic and other layouts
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

  // ---------- Pro: licence, what's included, upsell lines ----------
  // Free stays complete for one page. Pro adds what you need to hand a site over: the whole site, a branded report,
  // history and tasks for an AI agent. The licence is checked by background.js against LICENCE_API (server/), once a week.
  const PRO_FEATURES = [
    ['site', 'Whole site, every page', 'Free audits the first 10 pages of the sitemap'],
    ['brand', 'Your logo on the client report', 'Your name, logo and colour instead of QA Overlay'],
    ['history', 'History of every run', 'See what each publish fixed and broke, per page'],
    ['ai', 'Tasks for your AI agent', 'Selectors, HTML and the fix for Claude Code or Cursor, one task per problem'],
  ];
  const FREE_PAGES = 10;
  const BUY_URL = 'https://vladlypystii.com/qa-overlay'; // the page with the Paddle checkout (see docs/LAUNCH.md)
  let pro = { on: false, key: '', email: '', plan: '', checked: 0 };
  const proLoad = EXT && chrome.storage ? chrome.storage.local.get('qa-licence').then(r => { Object.assign(pro, r['qa-licence'] || {}); }, () => {}) : Promise.resolve();
  let upsellOff = {}; // per feature, remembered for 14 days
  if (EXT && chrome.storage) chrome.storage.local.get('qa-upsell-off').then(r => { upsellOff = r['qa-upsell-off'] || {}; }, () => {});
  let handedOver = false; // the branding line helps only once someone has handed a report over
  if (EXT && chrome.storage) chrome.storage.local.get('qa-handed').then(r => { handedOver = !!r['qa-handed']; }, () => {});
  function markHanded() { if (handedOver) return; handedOver = true; if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-handed': Date.now() }).catch(() => {}); }
  const upsellShown = f => !pro.on && !(upsellOff[f] > Date.now()) && (f !== 'brand' || handedOver);
  function dismissUpsell(f) { upsellOff[f] = Date.now() + 14 * 864e5; if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-upsell-off': upsellOff }).catch(() => {}); }
  // one quiet line at the moment it would help; never during the first run or a scan
  function upsellLine(f, text) {
    if (!upsellShown(f) || !!$('busy').textContent || firstRun) return '';
    return `<div class="up" data-up="${f}"><span>${text}</span><button class="link" data-pro>See Pro</button><button class="ic sm" data-upx="${f}" aria-label="Not now" title="Not now">${I.x}</button></div>`;
  }
  async function activate(key) {
    const r = await ask({ type: 'licence', key: key.trim() });
    if (!r || !r.valid) throw new Error((r && r.error) || 'This key isn\'t valid');
    pro = { on: true, key: key.trim(), email: r.email || '', plan: r.plan || 'Pro', checked: Date.now() };
    await chrome.storage.local.set({ 'qa-licence': pro });
  }
  async function deactivate() { pro = { on: false, key: '', email: '', plan: '', checked: 0 }; await chrome.storage.local.remove('qa-licence'); }
  SUBVIEWS.pro = pane => {
    pane.innerHTML = `<div class="vh"><button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button><div class="vt"><b>QA Overlay Pro</b><small>${pro.on ? `Active${pro.email ? ' · ' + esc(pro.email) : ''}` : 'Everything you need to hand a site over'}</small></div></div>
      <div class="grp"><div class="gl">${PRO_FEATURES.map(([, t, d]) => `<div class="row1">${I.check}<span class="kt"><span>${esc(t)}</span><small>${esc(d)}</small></span></div>`).join('')}</div></div>
      ${pro.on ? `<div class="acts"><button class="btn" id="pro-off">Remove licence from this browser</button></div>`
      : `<div class="pp"><b>$7 a month or $49 a year</b><small>Free keeps every check, every issue and the Markdown report.</small>
        <a class="btn acc" href="${BUY_URL}" target="_blank" rel="noopener">Get Pro</a><small class="pp2">Yearly is $49 — 42% less than monthly.</small></div>
        <div class="up free"><span>On Free, <b>Copy report</b> gives your AI agent the same issues as Markdown.</span><button class="link" id="pro-copy">Copy report</button></div>
        <form class="lic" id="lic"><label for="lic-k">Already have a key?</label><div class="row-b"><input id="lic-k" autocomplete="off" spellcheck="false" placeholder="QAO-XXXX-XXXX-XXXX"><button class="btn" type="submit">Activate</button></div><p class="res" id="lic-r" role="status"></p></form>`}`;
    const f = $('lic');
    if (f) f.onsubmit = async e => { e.preventDefault(); const k = $('lic-k').value; if (!k.trim()) return; $('lic-r').textContent = 'Checking…'; try { await activate(k); toast('Pro is on — thank you!'); paint(true); } catch (err) { $('lic-r').textContent = err.message; } };
    if ($('pro-copy')) $('pro-copy').onclick = () => copy();
    if ($('pro-off')) $('pro-off').onclick = async () => { await deactivate(); toast('Licence removed'); paint(true); };
  };
  root.addEventListener('click', e => {
    if (e.target.closest('[data-pro]')) { openSub({ type: 'pro' }); return; }
    const x = e.target.closest('[data-upx]'); if (x) { dismissUpsell(x.dataset.upx); x.closest('.up').remove(); }
  });
  // ---------- tasks for an AI coding agent (Pro): one task per problem type, with selectors, HTML and the fix ----------
  const snippet = el => { // the element's opening tag and a little text: enough for the agent to grep the source
    if (!el || !el.isConnected) return '';
    const c = el.cloneNode(false), t = short(text(el), 80);
    let h = c.outerHTML.replace(/\s+/g, ' ');
    const close = h.lastIndexOf('</'); if (close > 0) h = h.slice(0, close) + (t ? t : '') + h.slice(close);
    return short(h, 300);
  };
  function aiTasks(list = issues) {
    const real = list.filter(i => i.sev !== 'info'), ks = kindsOf(real);
    const out = [
      `# Fix website issues found by QA Overlay`,
      ``,
      `Page: ${location.href}`,
      `Platform: ${PNAME || 'not detected (hand-coded or custom)'}`,
      `Scanned: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${ks.length} problem types`,
      ``,
      `Instructions for the agent:`,
      `- Work through the tasks in order: Blockers first. Each task lists every place it occurs with a CSS selector and the element's HTML as it rendered.`,
      `- Find the source of each element (component, template, CMS field or stylesheet), fix the cause once, and keep the visual design unless the task says the design itself is the problem.`,
      `- Don't change unrelated code. If a fix needs content or a decision from a person (alt text, copy, a colour), leave a TODO and list it at the end.`,
      `- When done, list what you changed per task, and what still needs a person.`,
      ``,
    ];
    ks.forEach((k, n) => {
      const g = guideFor(k.kind), label = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[k.b];
      out.push(`## Task ${n + 1} · ${label} · ${k.t} (${k.occ.length} ${k.occ.length === 1 ? 'place' : 'places'})`);
      if (g) {
        out.push(`Why: ${g.why}`, `Fix: ${g.fix}`);
        if (g.pl) out.push(`${g.plName}: ${g.pl}`);
        if (g.wcag) out.push(`WCAG: ${g.wcag[0]} (${g.wcag[1]})`);
      }
      out.push('Places:');
      k.occ.slice(0, 15).forEach(i => {
        out.push(`- ${i.msg}${i.el && i.el.isConnected ? ` — \`${selector(i.el)}\`` : ''}`);
        const s = snippet(i.el); if (s) out.push('  ```html', '  ' + s, '  ```');
      });
      if (k.occ.length > 15) out.push(`- …and ${k.occ.length - 15} more with the same cause`);
      out.push('');
    });
    if (!ks.length) out.push('No problems found by the automated checks.');
    return out.join('\n');
  }
  async function copyAi() {
    if (!pro.on) { openSub({ type: 'pro' }); return; }
    await clip(aiTasks(), `${kindsOf(issues.filter(i => i.sev !== 'info')).length} tasks copied — paste them into Claude Code or Cursor`);
  }
  // ---------- report branding (Pro): your name, logo, colour and contact on the client report ----------
  let brand = { name: '', logo: '', color: '#4f46e5', contact: '' };
  if (EXT && chrome.storage) chrome.storage.local.get('qa-brand').then(r => { Object.assign(brand, r['qa-brand'] || {}); }, () => {});
  const brandOn = () => pro.on && !!(brand.name || brand.logo);
  SUBVIEWS.brand = pane => {
    const lock = !pro.on;
    pane.innerHTML = `<div class="vh"><button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button><div class="vt"><b>Report branding ${proPill}</b><small>Your name and logo on the exported report, instead of QA Overlay</small></div></div>
      <form class="frm${lock ? ' locked' : ''}" id="brandf">
        <label>Studio or your name<input id="b-name" maxlength="60" value="${esc(brand.name)}" placeholder="Northwind Studio"></label>
        <label>Contact line<input id="b-contact" maxlength="80" value="${esc(brand.contact)}" placeholder="hello@northwind.studio · northwind.studio"></label>
        <label>Accent colour<span class="row-b"><input id="b-color" type="color" value="${esc(brand.color)}"><span class="note">used for the score and headings</span></span></label>
        <label>Logo <small>PNG or SVG, up to 200 KB</small><input id="b-logo" type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp"></label>
        <div class="logo-prev" id="b-prev">${brand.logo ? `<img src="${esc(brand.logo)}" alt="Current logo"><button class="link" type="button" id="b-rm">Remove</button>` : ''}</div>
        <div class="acts"><button class="btn pri" type="submit">${lock ? 'Unlock with Pro' : 'Save'}</button></div>
      </form>`;
    $('b-logo').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 200 * 1024) { toast('That logo is over 200 KB'); e.target.value = ''; return; }
      const r = new FileReader(); r.onload = () => { brand.logo = r.result; $('b-prev').innerHTML = `<img src="${esc(brand.logo)}" alt="New logo">`; }; r.readAsDataURL(f);
    };
    if ($('b-rm')) $('b-rm').onclick = () => { brand.logo = ''; $('b-prev').innerHTML = ''; };
    $('brandf').onsubmit = async e => {
      e.preventDefault();
      if (lock) { openSub({ type: 'pro' }); return; }
      Object.assign(brand, { name: $('b-name').value.trim(), contact: $('b-contact').value.trim(), color: $('b-color').value });
      try { await chrome.storage.local.set({ 'qa-brand': brand }); toast('Saved — your next export uses it'); back(); } catch (err) { toast('Couldn\'t save: ' + err.message); }
    };
  };
  // ---------- history of runs (Pro): every clean run on this page, what each one fixed and broke ----------
  const HIST_KEY = 'qa-hist:' + location.origin + location.pathname, HIST_MAX = 60;
  async function saveHistory(cur) { // called from compareAndSave with the run it stored; free users keep it too, Pro shows it
    try {
      const h = (await chrome.storage.local.get(HIST_KEY))[HIST_KEY] || [];
      const lean = { at: cur.at, score: cur.score, errors: cur.errors, warns: cur.warns, kinds: Object.fromEntries(Object.entries(cur.kinds).map(([k, v]) => [k, { n: v.n, t: v.t, sev: v.sev }])) };
      h.push(lean); await chrome.storage.local.set({ [HIST_KEY]: h.slice(-HIST_MAX) });
    } catch (e) { /* storage full or unavailable: history is a nice-to-have */ }
  }
  function spark(h) { // issues per run, oldest → newest
    const v = h.map(r => r.errors + r.warns), max = Math.max(1, ...v), w = 340, ht = 56, step = v.length > 1 ? w / (v.length - 1) : 0;
    const pts = v.map((y, i) => `${(i * step).toFixed(1)},${(ht - 4 - (y / max) * (ht - 12)).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${ht}" role="img" aria-label="Issues per run, from ${v[0]} to ${v[v.length - 1]}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  SUBVIEWS.history = async pane => {
    pane.innerHTML = `<div class="vh"><button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button><div class="vt"><b>History ${proPill}</b><small>Every run of ${esc(location.pathname)}, newest first</small></div></div><div id="h-body"><div class="sk"><i></i><i></i><i></i></div></div>`;
    const h = EXT && chrome.storage ? ((await chrome.storage.local.get(HIST_KEY))[HIST_KEY] || []) : [];
    const body = $('h-body'); if (!body) return;
    if (!pro.on) {
      body.innerHTML = `<div class="locked-prev" aria-hidden="true">${spark(h.length > 2 ? h : [{ errors: 9, warns: 14 }, { errors: 6, warns: 12 }, { errors: 7, warns: 9 }, { errors: 2, warns: 8 }, { errors: 0, warns: 5 }])}</div>
        <div class="pp"><b>See what each publish fixed and broke</b><small>${h.length ? `${h.length} run${h.length > 1 ? 's' : ''} of this page ${h.length > 1 ? 'are' : 'is'} already saved in this browser.` : 'Runs are saved in this browser as you scan.'}</small><button class="btn pri" data-pro>See Pro</button></div>`;
      return;
    }
    if (!h.length) { body.innerHTML = '<div class="empty"><b>No runs yet</b>Each clean scan of this page is saved here.</div>'; return; }
    const rows = h.slice().reverse().map((r, i, a) => {
      const prev = a[i + 1], d = prev ? diffRuns(prev, r) : null;
      const ch = d ? [d.fixed.length && `<span class="fx">${d.fixed.length} fixed</span>`, d.added.length && `<span class="nw">${d.added.length} new</span>`].filter(Boolean).join(' · ') : 'first run';
      return `<div class="hrow"><span class="kt"><span>${esc(new Date(r.at).toLocaleString())}</span><small>${ch || 'no change'}</small></span><span class="n">${r.errors + r.warns} issues · ${r.score}</span></div>`;
    }).join('');
    body.innerHTML = `<div class="grp"><div class="gh"><span>Issues per run</span><span class="n">${h.length} runs</span></div><div class="shw">${spark(h)}</div></div><div class="grp"><div class="gl">${rows}</div></div>`;
  };
  // ---------- first run, shortcuts sheet, resize, export menu ----------
  let firstRun = false;
  if (EXT && chrome.storage) chrome.storage.local.get('qa-seen').then(r => { firstRun = !r['qa-seen']; if (firstRun && tab === 'overview' && !sub) renderPanel(); }, () => {});
  function firstRunCard() {
    if (!firstRun) return '';
    return `<div class="fr" id="fr" role="region" aria-label="Getting started"><b>Three steps to a launch-ready page</b><button class="ic sm x" data-frx aria-label="Dismiss" title="Dismiss">${I.x}</button><ol>
      <li><span>Fix the Blockers first — open one to see why it matters, how to fix it, and every place.</span></li>
      <li><span>Run the Checks: real keyboard, menus, forms, consent.</span></li>
      <li><span>Export the client report — or, with Pro, tasks for your AI agent.</span></li></ol>
      <div class="row-b"><span class="note tip"><kbd>${MOD}K</kbd> any action · <kbd>?</kbd> shortcuts</span><button class="btn sm" id="fr-ok">Got it</button></div></div>`;
  }
  root.addEventListener('click', e => {
    if (e.target.closest('#fr-ok, [data-frx]')) { firstRun = false; setTimeout(() => { const f = $('p-overview').querySelector('.nav') || $('t-overview'); f.focus(); }); if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-seen': Date.now() }).catch(() => {}); renderPanel(); }
  });
  SUBVIEWS.keys = pane => {
    const K = [['Alt+Shift+A', 'Open or close the panel'], [MOD + 'K', 'Commands: every action and issue'], ['1 2 3 4', 'Overview, Issues, Checks, Page'], ['J K  or  ↓ ↑', 'Move through rows'], ['Enter', 'Open'], ['Shift+J Shift+K', 'Next or previous issue type'], ['Esc  or  ←', 'Back, then close'],
      ['/', 'Filter issues'], ['I', 'Inspect: point at the page'], ['H', 'Outline every issue on the page'], ['R', 'Rescan'], ['Z', 'Undo, while the toast offers it'], ['?', 'This sheet']];
    pane.innerHTML = `<div class="vh"><button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button><div class="vt"><b>Keyboard shortcuts</b><small>When the panel has focus</small></div></div>
      <div class="grp"><dl class="keys">${K.map(([k, d]) => `<dt>${k.split('  or  ').map(x => x.split(/(?<=\S) (?=\S)/).map(y => `<kbd>${esc(y)}</kbd>`).join(' ')).join(' or ')}</dt><dd>${esc(d)}</dd>`).join('')}</dl></div>`;
  };
  // resize from the inner edge: 340–600 px, remembered
  const setW = w => { const v = Math.round(Math.max(340, Math.min(600, w))); root.querySelector('.p').style.setProperty('--pw', v + 'px'); return v; };
  if (EXT && chrome.storage) chrome.storage.local.get('qa-ui-w').then(r => { if (r['qa-ui-w']) setW(r['qa-ui-w']); }, () => {});
  $('rz').addEventListener('pointerdown', e => {
    e.preventDefault(); const p = root.querySelector('.p'), z = parseFloat(getComputedStyle(host).getPropertyValue('--z')) || 1, left = p.classList.contains('left');
    const r = p.getBoundingClientRect(); let w = r.width / z; $('rz').classList.add('on'); $('rz').setPointerCapture(e.pointerId);
    const mv = ev => { w = setW((left ? ev.clientX - r.left : r.right - ev.clientX) / z); };
    const up = () => { $('rz').classList.remove('on'); $('rz').removeEventListener('pointermove', mv); $('rz').removeEventListener('pointerup', up); if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-ui-w': Math.round(w) }).catch(() => {}); };
    $('rz').addEventListener('pointermove', mv); $('rz').addEventListener('pointerup', up);
  });
  // export menu
  const menuOpen = on => { $('xmenu').hidden = !on; $('export').setAttribute('aria-expanded', String(on)); if (on) $('x-html').focus(); };
  root.addEventListener('click', e => { if (!$('xmenu').hidden && !e.target.closest('#xmenu, #export')) menuOpen(false); });
  $('xmenu').addEventListener('keydown', e => {
    const items = [...$('xmenu').querySelectorAll('button')], i = items.indexOf(root.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); menuOpen(false); $('export').focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
  });
  function proRows() { // Pro state in the Checks tab
    if ($('pro-row')) $('pro-row').innerHTML = pro.on ? `QA Overlay Pro <span class="pro">On</span>` : 'QA Overlay Pro';
    if ($('pro-sub')) $('pro-sub').textContent = pro.on ? (pro.email || 'Licence active') + ' · manage' : 'Whole site, branded report, history, AI tasks · from $7/month';
    if ($('site-sub')) $('site-sub').textContent = pro.on ? 'Every page in the sitemap, one report' : `Every page in the sitemap, one report · Free: first ${FREE_PAGES} pages`;
  }
  proLoad.then(proRows);
  // ---------- command menu: Ctrl/⌘+K, every action and every issue type in one searchable list (Raycast, Linear) ----------
  let cmdItems = [], cmdSel = 0, cmdReturn = null;
  const cmdOpen = () => !$('cmdk-box').hidden;
  function commands() {
    const go = (t, label, key) => ({ g: 'Go to', t: label, k: key, run: () => setTab(t) });
    const simOn = { zoom: tools.zoom, big: tools.big, spacing: tools.spacing, motion: media.motion, dark: media.dark, forced: media.forced, print: media.print };
    const sim = (id, label, fn, ext = true) => ({ g: 'Simulate', t: (simOn[id] ? 'Stop: ' : '') + label, ic: I.sim, run: () => { if (blocked()) return; if (ext && !EXT) return toast('Needs the extension'); fn(); } });
    const SEVN = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' };
    const here = sub && sub.type === 'kind' && issues.some(i => i.kind === sub.kind) ? sub.kind : null, ht = here && ((guideFor(here) || {}).t || here);
    const list = [
      ...(here ? [ // the issue that's open: its actions first, so the keyboard needs no Tab hunt
        { g: 'This issue', t: 'Recheck: ' + ht, ic: I.refresh, run: () => recheck(here) },
        { g: 'This issue', t: 'Copy as a ticket', ic: I.copy, run: () => clip(kindMd(here), 'Copied — paste it into a ticket') },
        { g: 'This issue', t: 'Ignore on this site', ic: I.ban, run: () => $('d-ign').click() },
        { g: 'This issue', t: 'Next issue', k: '⇧J', ic: I.down, run: () => stepKind(1) },
      ] : []),
      { g: 'Actions', t: 'Rescan this page', k: 'R', ic: I.refresh, run: () => $('rescan').click() },
      { g: 'Actions', t: 'Reload and scan fresh', ic: I.refresh, run: () => $('reload').click() },
      { g: 'Actions', t: inspecting ? 'Stop inspecting' : 'Inspect: point at the page', k: 'I', ic: I.target, run: () => setInspect(!inspecting) },
      { g: 'Actions', t: showAll ? 'Hide outlines on the page' : 'Outline every issue on the page', k: 'H', ic: I.eye, run: () => $('showall').click() },
      { g: 'Actions', t: 'Copy report as Markdown', ic: I.copy, run: () => copy() },
      { g: 'Actions', t: 'Export client report', ic: I.doc, run: () => exportReport() },
      { g: 'Actions', t: 'Copy tasks for an AI agent', pro: true, ic: I.spark, run: () => copyAi() },
      { g: 'Actions', t: 'Audit the whole site', ic: I.chev, run: () => $('siterun').click() },
      ...kindsOf(issues).map(k => ({ g: 'Issues', id: 'k-' + k.kind, t: k.t, sub: `${SEVN[k.b]} · ${catLabel(k.cat)} · ${k.occ.length} place${k.occ.length > 1 ? 's' : ''}`, sev: k.b, run: () => { setTab('issues'); openSub({ type: 'kind', kind: k.kind }); } })),
      { g: 'Checks', t: 'Run all quick checks', ic: I.play, run: () => runAll() },
      ...CHECKS.map(c => ({ g: 'Checks', t: (c.ran() ? 'Run again: ' : 'Run: ') + c.name, sub: checkState(c)[1], ic: I.play, run: () => runCheck(c) })),
      sim('zoom', 'Zoom 400%', toggleZoom), sim('big', 'Large text', toggleBig), sim('spacing', 'Text spacing', toggleSpacing, false),
      sim('motion', 'Reduced motion', () => toggleMedia('motion')), sim('dark', 'Dark mode', () => toggleMedia('dark')),
      sim('forced', 'Forced colors', () => toggleMedia('forced')), sim('print', 'Print', () => toggleMedia('print')),
      ...[['protan', 'Protanopia'], ['deutan', 'Deuteranopia'], ['tritan', 'Tritanopia'], ['gray', 'Greyscale'], ['blur', 'Blurred vision'], ['', 'Normal vision']]
        .map(([v, l]) => ({ g: 'Simulate', t: 'Vision: ' + l, ic: I.eye, run: () => { if (!blocked()) setVision(v); } })),
      go('overview', 'Overview', '1'), go('issues', 'Issues', '2'), go('tools', 'Checks', '3'), go('page', 'Page', '4'),
      { g: 'Go to', t: 'Screen reader view', ic: I.chev, run: () => $('openreader').click() },
      { g: 'Go to', t: 'History', pro: true, ic: I.hist, run: () => openSub({ type: 'history' }) },
      { g: 'Go to', t: 'Report branding', pro: true, ic: I.brand, run: () => openSub({ type: 'brand' }) },
      { g: 'Go to', t: 'QA Overlay Pro', ic: I.spark, run: () => openSub({ type: 'pro' }) },
      { g: 'Go to', t: 'Keyboard shortcuts', k: '?', ic: I.kbd, run: () => openSub({ type: 'keys' }) },
      { g: 'Panel', t: 'Move panel to the other side', ic: I.dock, run: () => $('dock').click() },
      { g: 'Panel', t: 'Collapse panel', ic: I.min, run: () => $('min').click() },
      { g: 'Panel', t: 'Close QA Overlay', ic: I.x, run: () => destroy() },
    ];
    return list;
  }
  function renderCmd() {
    const q = $('cmdk-q').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const all = commands();
    cmdItems = all.filter(c => words.every(w => (c.g + ' ' + c.t + ' ' + (c.sub || '')).toLowerCase().includes(w)));
    if (!q) { // empty query: actions first, then the 5 most urgent issues and a way to the rest — no 26-row wall
      const iss = cmdItems.filter(c => c.g === 'Issues');
      cmdItems = cmdItems.filter(c => c.g !== 'Issues' || iss.indexOf(c) < 5);
      if (iss.length > 5) cmdItems.splice(cmdItems.indexOf(iss[4]) + 1, 0, { g: 'Issues', id: 'all-issues', t: `All ${iss.length} issues`, ic: I.chev, run: () => setTab('issues') });
    }
    const l = $('cmdk-l'); l.replaceChildren();
    $('cmdk-n').textContent = q ? `${cmdItems.length} result${cmdItems.length === 1 ? '' : 's'}` : '';
    $('cmdk-none').hidden = !!cmdItems.length; l.hidden = !cmdItems.length; $('cmdk-q').setAttribute('aria-expanded', String(!!cmdItems.length));
    if (!cmdItems.length) { $('cmdk-q').removeAttribute('aria-activedescendant'); return; } // no options: no empty listbox either
    cmdSel = Math.min(cmdSel, cmdItems.length - 1);
    let g = '', grp = null;
    cmdItems.forEach((c, i) => {
      if (c.g !== g) {
        g = c.g; grp = document.createElement('div'); grp.setAttribute('role', 'group');
        const h = document.createElement('div'); h.className = 'cg'; h.id = 'cg-' + g.replace(/\W/g, ''); h.textContent = g; grp.setAttribute('aria-labelledby', h.id); grp.append(h); l.append(grp);
      }
      const o = document.createElement('div'); o.id = 'cmd-' + (c.id || (c.g + '-' + c.t).replace(/[^\w-]/g, '_')); o.dataset.i = i; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === cmdSel));
      o.innerHTML = `${c.sev ? SEV[c.sev] : c.ic || I.chev}<span class="kt"><span></span>${c.sub ? '<small></small>' : ''}</span>${c.k ? `<kbd aria-hidden="true">${esc(c.k)}</kbd>` : ''}`;
      o.querySelector('.kt span').textContent = c.t; if (c.pro) o.querySelector('.kt span').insertAdjacentHTML('beforeend', proPill);
      if (c.sev) o.querySelector('.kt span').insertAdjacentHTML('afterbegin', `<span class="vh-only">${{ blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[c.sev]}: </span>`); if (c.sub) o.querySelector('small').textContent = c.sub;
      o.onpointermove = () => { if (cmdSel !== i) { cmdSel = i; markCmd(); } };
      o.onclick = () => runCmd(i);
      grp.append(o);
    });
    markCmd();
  }
  function markCmd() {
    let cur = null; $('cmdk-l').querySelectorAll('[role=option]').forEach(o => { const on = +o.dataset.i === cmdSel; o.setAttribute('aria-selected', String(on)); if (on) cur = o; });
    if (cur) { $('cmdk-q').setAttribute('aria-activedescendant', cur.id); cur.scrollIntoView({ block: 'nearest' }); }
  }
  function openCmd() {
    if (root.querySelector('.p').classList.contains('min')) $('min').click();
    cmdReturn = root.activeElement; menuOpen(false);
    $('cmdk-box').hidden = false; $('cmdk').setAttribute('aria-expanded', 'true'); $('cmdk-q').value = ''; cmdSel = 0; renderCmd(); $('cmdk-q').focus();
  }
  function closeCmd(refocus = true) { $('cmdk-box').hidden = true; $('cmdk').setAttribute('aria-expanded', 'false'); if (!refocus) return; if (cmdReturn && cmdReturn.isConnected) cmdReturn.focus(); else $('cmdk').focus(); }
  function runCmd(i) {
    const c = cmdItems[i]; if (!c) return; closeCmd(false);
    try { const r = c.run(); if (r && r.catch) r.catch(e => toast(e.message)); } catch (e) { toast(e.message); }
    // focus goes where the command took you, not back to the header
    const a = root.activeElement; if (a && a !== $('cmdk-q') && a.isConnected && a.offsetParent) return;
    const pane = root.querySelector('.pane:not([hidden])'), t = sub ? pane && pane.querySelector('[data-back]') : $('t-' + tab);
    (t || root.querySelector('.p')).focus({ preventScroll: true });
  }
  $('cmdk').onclick = () => (cmdOpen() ? closeCmd() : openCmd());
  $('cmdk-q').oninput = () => { cmdSel = 0; renderCmd(); };
  $('cmdk-box').addEventListener('pointerdown', e => { if (e.target === $('cmdk-box')) closeCmd(); });
  $('cmdk-box').addEventListener('keydown', e => {
    e.stopPropagation(); // the panel's own J/K, 1–4 and / keys must not fire while typing here
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (cmdItems.length) { cmdSel = (cmdSel + (e.key === 'ArrowDown' ? 1 : cmdItems.length - 1)) % cmdItems.length; markCmd(); } }
    else if (e.key === 'Enter') { e.preventDefault(); runCmd(cmdSel); }
    else if (e.key === 'Tab') e.preventDefault(); // focus stays in the dialog
  });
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
    document.removeEventListener('pointerdown', onOutside, true);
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
    const k = letter(e);
    if (k === 'z' && $('toast').classList.contains('act')) { e.preventDefault(); const u = $('toast').querySelector('.tact'); if (u) u.click(); return; } // Z: the toast's action (Undo)
    if (e.key === '/') { e.preventDefault(); if (tab !== 'issues' || sub) setTab('issues'); $('q').focus(); return; }
    if (k === 'i') { setInspect(!inspecting); return; }
    if (e.key === '?') { e.preventDefault(); openSub({ type: 'keys' }); return; }
    if (k === 'h') { $('showall').click(); return; }
    if (k === 'r' && !e.shiftKey) { e.preventDefault(); $('rescan').click(); return; }
    if (e.shiftKey && (k === 'j' || k === 'k') && sub && sub.type === 'kind') { e.preventDefault(); stepKind(k === 'j' ? 1 : -1); return; }
    if (/^[1-4]$/.test(e.key)) { e.preventDefault(); setTab(['overview', 'issues', 'tools', 'page'][+e.key - 1]); return; }
    if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && sub) { e.preventDefault(); back(); return; }
    const dir = k === 'j' || e.key === 'ArrowDown' ? 1 : k === 'k' || e.key === 'ArrowUp' ? -1 : 0;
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
  const dockTo = left => root.querySelector('.p').classList.toggle('left', left);
  $('dock').onclick = () => { const left = !root.querySelector('.p').classList.contains('left'); dockTo(left); if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-ui-left': left }).catch(() => {}); };
  if (EXT && chrome.storage) chrome.storage.local.get('qa-ui-left').then(r => dockTo(!!r['qa-ui-left']), () => {});
  $('insp').onclick = () => setInspect(!inspecting);
  ['overview', 'issues', 'tools', 'page'].forEach(t => ($('t-' + t).onclick = () => setTab(t)));
  BUCKETS.forEach(([b]) => ($('s-' + b).onclick = () => { bucketF = tab === 'issues' && !sub && bucketF === b ? 'all' : b; setTab('issues'); $('s-' + b).focus(); })); // the counters are the one priority filter; press again for all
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
  document.addEventListener('pointerdown', onOutside, true);
  function onOutside(e) { if (e.composedPath().includes(host)) return; if (cmdOpen()) { cmdReturn = null; $('cmdk-box').hidden = true; $('cmdk').setAttribute('aria-expanded', 'false'); } if (!$('xmenu').hidden) menuOpen(false); } // a click on the page closes our menus
  root.querySelector('.p').focus({ preventScroll: true }); // shortcuts work right away; Esc and Tab start in the panel
  if (innerWidth < 600) $('min').click(); // on phones the panel would cover the page — start collapsed, markers stay visible
})();
