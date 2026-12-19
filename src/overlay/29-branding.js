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
