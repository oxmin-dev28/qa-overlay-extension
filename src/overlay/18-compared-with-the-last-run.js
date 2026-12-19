  // ---------- compared with the last run (extension storage, per page) ----------
  const RUN_KEY = 'qa-run:' + location.origin + location.pathname;
  let lastDiff = null, showChanges = false;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  function diffRuns(prev, cur) {
    const fixed = [], added = [];
    new Set([...Object.keys(prev.kinds), ...Object.keys(cur.kinds)]).forEach(k => {
      const a = (prev.kinds[k] || {}).n || 0, b = (cur.kinds[k] || {}).n || 0, t = (cur.kinds[k] || prev.kinds[k]).t;
      if (b < a) fixed.push({ t, a, b }); if (b > a) added.push({ t, a, b });
    });
    return { prev, cur, fixed, added };
  }
  const sameRun = (a, b) => a && b && a.errors === b.errors && a.warns === b.warns && JSON.stringify(a.kinds) === JSON.stringify(b.kinds);
  async function compareAndSave() {
    if (!EXT || !chrome.storage || tools.zoom || tools.big || tools.spacing || bp.active || vision || mediaOn()) return; // only clean runs are comparable
    try {
      const cur = summary(issues), store = await chrome.storage.local.get([RUN_KEY, RUN_KEY + ':prev']);
      let last = store[RUN_KEY], base = store[RUN_KEY + ':prev'];
      // the baseline moves only when the results actually change, so repeated rescans keep comparing with the real "before"
      if (!sameRun(last, cur)) { base = last || null; await chrome.storage.local.set({ [RUN_KEY]: cur, [RUN_KEY + ':prev']: base }); saveHistory(cur); }
      if (!base) { $('delta').hidden = true; lastDiff = null; return; }
      lastDiff = diffRuns(base, cur);
      $('delta').hidden = false;
      $('delta').innerHTML = `vs ${ago(base.at)}: ${base.errors + base.warns} → <b>${cur.errors + cur.warns}</b>${lastDiff.fixed.length ? ` · ${lastDiff.fixed.length} fixed` : ''}${lastDiff.added.length ? ` · ${lastDiff.added.length} new` : ''} ›`;
    } catch (e) { /* storage unavailable — the comparison is a nice-to-have */ }
  }

