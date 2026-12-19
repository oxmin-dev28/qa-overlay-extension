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

