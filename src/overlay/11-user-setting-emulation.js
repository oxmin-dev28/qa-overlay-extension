  // ---------- user-setting emulation (extension, this tab only) ----------
  const media = { motion: false, dark: false, forced: false, print: false };
  const mediaOn = () => Object.values(media).some(Boolean);
  let mediaQueue = Promise.resolve();
  const toggleMedia = k => (mediaQueue = mediaQueue.then(() => applyMedia(k))); // fast clicks queue up instead of racing
  async function applyMedia(k) {
    const next = { ...media, [k]: !media[k] };
    const features = [];
    if (next.motion) features.push({ name: 'prefers-reduced-motion', value: 'reduce' });
    if (next.dark) features.push({ name: 'prefers-color-scheme', value: 'dark' });
    if (next.forced) features.push({ name: 'forced-colors', value: 'active' });
    try {
      await ask({ type: 'media', features, print: next.print });
      Object.assign(media, next); motionTest = media.motion;
      Object.keys(media).forEach(x => $('m-' + x).setAttribute('aria-pressed', String(media[x])));
      renderHeader(); later();
      toast(next[k] ? ({ motion: 'Reduced motion on — running CSS animations show up under Motion. Watch JS animations by eye', dark: 'Dark mode on — look for unreadable text and invisible logos', forced: 'Forced colors on — look for missing icons, borders and focus', print: 'Print view on — this is roughly what a PDF/print looks like' })[k] : 'Back to normal');
    } catch (e) { toast('Emulation failed: ' + e.message); }
  }

  // JS animations (GSAP, Webflow Interactions, marquees, autoplay sliders) don't show up in getAnimations():
  // sample what's on screen twice and list what moved by itself — no scroll, no input in between.
  async function motionSample() {
    const els = [...document.body.querySelectorAll('*')].filter(el => !mine(el) && el.getBoundingClientRect().height > 4 && vis(el)).slice(0, 2500);
    const read = el => { const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return [cs.transform, cs.opacity, Math.round(r.left), Math.round(r.top + scrollY)].join('|'); };
    const y0 = scrollY, a = els.map(read);
    await wait(900);
    if (Math.abs(scrollY - y0) > 2) return []; // the user scrolled: can't tell apart
    const moved = els.filter((el, i) => read(el) !== a[i]);
    const top = moved.filter(el => !moved.some(o => o !== el && o.contains(el))).slice(0, 12); // outermost moving element only
    return top.map(el => ({ cat: 'motion', sev: 'warn', el, msg: 'Moves by itself (script animation) with reduced motion on', tag: 'moving', kind: 'motion-ignored' }));
  }

