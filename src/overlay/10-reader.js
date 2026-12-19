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
