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
