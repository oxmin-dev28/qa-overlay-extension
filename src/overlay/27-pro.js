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
