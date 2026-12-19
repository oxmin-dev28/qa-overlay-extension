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

