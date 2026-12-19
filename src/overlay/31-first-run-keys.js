  // ---------- first run, shortcuts sheet, resize, export menu ----------
  let firstRun = false;
  if (EXT && chrome.storage) chrome.storage.local.get('qa-seen').then(r => { firstRun = !r['qa-seen']; if (firstRun && tab === 'overview' && !sub) renderPanel(); }, () => {});
  function firstRunCard() {
    if (!firstRun) return '';
    return `<div class="fr" id="fr"><b>Three steps to a launch-ready page</b><ol>
      <li>Fix the ${SEV.blocker} Blockers first — open one to see why, how, and every place.</li>
      <li>Run the Checks: real keyboard, menus, forms, consent.</li>
      <li>Export the client report, or hand the tasks to your AI agent.</li></ol>
      <div class="row-b"><span class="note">Press <kbd>?</kbd> for shortcuts</span><button class="btn sm" id="fr-ok">Got it</button></div></div>`;
  }
  root.addEventListener('click', e => {
    if (e.target.closest('#fr-ok')) { firstRun = false; if (EXT && chrome.storage) chrome.storage.local.set({ 'qa-seen': Date.now() }).catch(() => {}); renderPanel(); }
  });
  SUBVIEWS.keys = pane => {
    const K = [['Alt+Shift+A', 'Open or close the panel'], ['1 2 3 4', 'Overview, Issues, Checks, Page'], ['J K  or  ↓ ↑', 'Move through rows'], ['Enter', 'Open'], ['Esc  or  ←', 'Back, then close'],
      ['/', 'Filter issues'], ['I', 'Inspect: point at the page'], ['H', 'Outline every issue on the page'], ['?', 'This sheet']];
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
    if ($('pro-sub')) $('pro-sub').textContent = pro.on ? (pro.email || 'Licence active') + ' · manage' : 'Whole site, branded report, history, AI tasks · $49/year';
    if ($('site-sub')) $('site-sub').textContent = pro.on ? 'Every page in the sitemap, one report' : `Every page in the sitemap, one report · Free: first ${FREE_PAGES} pages`;
  }
  proLoad.then(proRows);
