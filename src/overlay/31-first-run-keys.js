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
