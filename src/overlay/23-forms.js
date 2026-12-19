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

