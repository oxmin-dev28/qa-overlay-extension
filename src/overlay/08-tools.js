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

