  // ---------- UI ----------
  const CATS = [
    ['contrast', 'Contrast'], ['images', 'Images'], ['links', 'Links & buttons'], ['forms', 'Forms'], ['headings', 'Headings'],
    ['layout', 'Layout'], ['keyboard', 'Keyboard'], ['motion', 'Motion'], ['performance', 'Performance'], ['aria', 'ARIA'], ['structure', 'Structure'], ['overflow', 'Overflow & reflow'], ['content', 'Leftover content'], ['platform', PNAME ? PNAME + ' hygiene' : 'Platform'], ['design', 'Design consistency'], ['errors', 'Console & network'], ['privacy', 'Tracking & cookies'], ['security', 'Security'], ['code', 'Custom code'], ['legal', 'Legal pages'], ['page', 'Page & SEO'], ['wcag', 'Other WCAG'],
  ];

  // compact, serialisable summary of a run — used for "compared to last run" and the site audit
  function summary(list) {
    const real = list.filter(i => i.sev !== 'info'), kinds = {};
    real.forEach(i => { const k = kinds[i.kind] || (kinds[i.kind] = { n: 0, sev: i.sev, cat: i.cat, t: (guideFor(i.kind) || {}).t || i.msg, occ: [] }); k.n++; if (i.sev === 'error') k.sev = 'error';
      if (k.occ.length < 10) k.occ.push({ msg: short(i.msg, 160), sel: i.el && i.el.isConnected ? selector(i.el) : '' }); }); // where: the site report lists every place
    return { platform: PLATFORM, url: location.href, path: location.pathname, title: document.title, at: Date.now(), score: score(list), errors: real.filter(i => i.sev === 'error').length, warns: real.filter(i => i.sev === 'warn').length, kinds,
      seo: pageAudit().filter(r => r.sec === 'SEO' && (r.st === 'bad' || r.st === 'warn')).map(r => `${r.k}: ${r.v}`),
    desc: ((document.querySelector('meta[name="description"]') || {}).content || '').trim(),
    og: shareData().img,
    links: [...new Set([...document.querySelectorAll('a[href]')].filter(a => !mine(a) && a.origin === location.origin).map(a => a.pathname.replace(/\/$/, '') || '/'))].slice(0, 800) };
  }
  if (HEADLESS) {
    self.__qaScan = async () => { await cssLoad; await ignLoad; let list = scan(); if (AXE) list = list.concat(await runAxe()); return summary(unignored(list)); };
    return;
  }
  host.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647'; // all:initial first, or it wipes the rest
  const root = host.attachShadow({ mode: 'open' });
  const ico = (d, w = 14) => `<svg width="${w}" height="${w}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    logo: ico('<rect x="3" y="3" width="10" height="10" rx="2.5"/><circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none"/>', 12),
    target: ico('<circle cx="8" cy="8" r="5"/><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"/>'),
    dock: ico('<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M9.5 3v10"/>'),
    min: ico('<path d="M3.5 8h9"/>'), max: ico('<path d="M8 3.5v9M3.5 8h9"/>'), x: ico('<path d="M4 4l8 8M12 4l-8 8"/>'),
    back: ico('<path d="M10 3.5L5.5 8l4.5 4.5"/>'), chev: ico('<path d="M6 4l4 4-4 4"/>', 12),
    eye: ico('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>'),
    copy: ico('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>', 13),
    ban: ico('<circle cx="8" cy="8" r="5.5"/><path d="M4.2 11.8l7.6-7.6"/>', 13),
    search: ico('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>', 13),
    check: ico('<path d="M3.5 8.5l3 3 6-7"/>', 14),
    kbd: ico('<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 7h1M7.5 7h1M11 7h1M5 10h6"/>'),
    hist: ico('<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.6h2.6"/><path d="M8 5v3.2l2 1.3"/>'),
    brand: ico('<rect x="2" y="2.5" width="12" height="11" rx="2"/><circle cx="6" cy="6.5" r="1.3"/><path d="M14 11l-3.5-3.5L4 13.5"/>'),
    spark: ico('<path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.8 1.8M10.2 10.2 12 12M12 4l-1.8 1.8M5.8 10.2 4 12"/>'),
    down: ico('<path d="M4 6l4 4 4-4"/>', 12),
    cmd: ico('<path d="M5.5 2.5a1.5 1.5 0 1 0 0 3h1.5v-1.5a1.5 1.5 0 0 0-1.5-1.5zM10.5 2.5a1.5 1.5 0 1 1 0 3h-1.5v-1.5a1.5 1.5 0 0 1 1.5-1.5zM5.5 13.5a1.5 1.5 0 1 1 0-3h1.5v1.5a1.5 1.5 0 0 1-1.5 1.5zM10.5 13.5a1.5 1.5 0 1 0 0-3h-1.5v1.5a1.5 1.5 0 0 0 1.5 1.5zM7 5.5h2v5H7z"/>'),
    refresh: ico('<path d="M13 3.5v3h-3"/><path d="M12.6 6.5A5 5 0 1 0 13 9"/>', 13),
    doc: ico('<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3M6.2 8.5h4M6.2 11h4"/>'),
    up: ico('<path d="M4 10l4-4 4 4"/>', 12),
    play: ico('<path d="M5 3.5l7 4.5-7 4.5z"/>', 12),
    sim: ico('<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11" /><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" stroke="none"/>'),
  };
  const proPill = '<span class="pro">Pro</span>';
  const MOD = /Mac|iP(hone|ad)/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl+';
  // severity: a shape and a colour, so colour is never the only signal (WCAG 1.4.1)
  const SEV = {
    blocker: '<svg class="sv sv-blocker" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6 15 14H1z" fill="currentColor"/><path d="M8 6v3.6" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".95" fill="var(--bg)"/></svg>',
    fix: '<svg class="sv sv-fix" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" fill="currentColor"/></svg>',
    polish: '<svg class="sv sv-polish" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  };
  root.innerHTML = `<style>
:host{all:initial;
  /* ---- design tokens (docs/design-system.md) ----
     neutrals and accents follow Radix Colors' 12-step roles: 1–2 backgrounds, 3–5 interactive fills, 6–8 borders, 9–10 solid, 11–12 text.
     every text/background pair is checked by test/tokens.mjs (WCAG AA 4.5:1, non-text 3:1) */
  --g1:#fcfcfd;--g2:#f9f9fb;--g3:#f0f0f3;--g4:#e8e8ec;--g5:#e0e1e6;--g6:#d9d9e0;--g7:#cdced6;--g8:#b9bbc6;--g9:#80838d;--g11:#5d6168;--g12:#1c2024;
  --bg:#fff;--bg2:var(--g2);--hv:var(--g3);--act:var(--g4);--ln:var(--g5);--ln2:var(--g7);--ctl:var(--g9);
  --tx:var(--g12);--tx2:#363a40;--mu:var(--g11);--mu2:#646870;
  --ac:#4c4cc9;--ac-s:#5b5bd6;--ac-bg:#f0f1fe;--ac-bg2:#e6e7ff;--on-ac:#fff;
  --er:#c42b30;--er-bg:#feebec;--er-s:#e5484d;--wa:#975a00;--wa-bg:#fff4d6;--wa-s:#c27c00;--po:#0d6fc4;--po-bg:#e9f3fd;--po-s:#0090ff;--ok:#1d7a50;--ok-bg:#e6f6eb;--ok-s:#30a46c;
  --ring:#5b5bd6;--shade:rgb(16 18 27 / .32);
  --sh:0 0 0 1px rgb(16 18 27 / .07),0 1px 2px rgb(16 18 27 / .04),0 8px 16px -4px rgb(16 18 27 / .08),0 24px 48px -12px rgb(16 18 27 / .18);
  --sh-pop:0 0 0 1px rgb(16 18 27 / .08),0 12px 32px -6px rgb(16 18 27 / .22);
  /* type 11/12/13/14/16/22, spacing 4/8/12/16/24, radii 4/6/8/12 */
  --t11:11px;--t12:12px;--t13:13px;--t14:14px;--t16:16px;--t22:22px;
  --s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;
  --r1:4px;--r2:6px;--r3:8px;--r4:12px;
  /* motion: Material 3 durations and easings */
  --d1:100ms;--d2:200ms;--d3:250ms;--e1:cubic-bezier(.2,0,0,1);--e-in:cubic-bezier(.05,.7,.1,1);--e-out:cubic-bezier(.3,0,.8,.15);
  --f:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;--mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:host{
  --g1:#111113;--g2:#18191b;--g3:#212225;--g4:#272a2d;--g5:#2e3135;--g6:#363a3f;--g7:#43484e;--g8:#5a6169;--g9:#7d828b;--g11:#b0b4ba;--g12:#edeef0;
  --bg:#18191b;--bg2:#1d1e21;--hv:#25272a;--act:#2c2f33;--ln:#2e3135;--ln2:#43484e;--ctl:#7d828b;
  --tx:var(--g12);--tx2:#d5d7da;--mu:var(--g11);--mu2:#9fa3aa;
  --ac:#a8a4ff;--ac-s:#5b5bd6;--ac-bg:#202248;--ac-bg2:#262a65;--on-ac:#fff;
  --er:#ff8f8b;--er-bg:#3b1219;--er-s:#e5484d;--wa:#f5c044;--wa-bg:#302008;--wa-s:#f5a524;--po:#70b8ff;--po-bg:#0d2847;--po-s:#0090ff;--ok:#4cd395;--ok-bg:#132d21;--ok-s:#30a46c;
  --ring:#8b87ff;--shade:rgb(0 0 0 / .5);
  --sh:0 0 0 1px rgb(255 255 255 / .09),0 8px 16px -4px rgb(0 0 0 / .4),0 24px 48px -12px rgb(0 0 0 / .6);
  --sh-pop:0 0 0 1px rgb(255 255 255 / .1),0 12px 32px -6px rgb(0 0 0 / .6)}}
*{box-sizing:border-box;margin:0}
:host,*,*::before,*::after{forced-color-adjust:none} /* Tests → Forced colors must change the page, not the overlay */
svg{display:block;flex:none}
/* ---------- on the page ---------- */
.layer,.tl{position:absolute;top:0;left:0;pointer-events:none}
.m{position:absolute;border:1.5px solid var(--c);border-radius:3px;background:color-mix(in srgb,var(--c) 7%,transparent)}
.m.mk-blocker{--c:#e5484d}.m.mk-fix{--c:#e8930c}.m.mk-polish{--c:#0090ff}.m.info{--c:#5b5bd6;border-style:dashed;border-width:1px;background:none}
.m.flash{animation:flash 1.4s var(--e1)}
@keyframes flash{0%,40%{box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 30%,transparent)}100%{box-shadow:0 0 0 0 transparent}}
.t{display:none}
.spot{position:absolute;border-radius:5px;pointer-events:none;box-shadow:0 0 0 2px #5b5bd6,0 0 0 6px rgb(91 91 214 / .24);transition:left var(--d2) var(--e1),top var(--d2) var(--e1),width var(--d2) var(--e1),height var(--d2) var(--e1),box-shadow var(--d2)}
.spot.dim{box-shadow:0 0 0 2px #5b5bd6,0 0 0 100vmax rgb(10 10 20 / .3)}
.spot[hidden],.hov[hidden]{display:none}
.hov{position:absolute;pointer-events:none;border:1.5px solid #5b5bd6;border-radius:3px;background:rgb(91 91 214 / .08)}
.hov.has{border-color:#e5484d;background:rgb(229 72 77 / .08)}
.hov span{zoom:var(--z,1);position:absolute;left:-1.5px;bottom:calc(100% + 6px);max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:500 12px/1 var(--f);padding:7px 9px;border-radius:6px;background:#1c2024;color:#fff;box-shadow:0 4px 14px rgb(0 0 0 / .22)}
.hov.low span{bottom:auto;top:calc(100% + 6px)}
.tl span{position:absolute;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#5b5bd6;color:#fff;font:600 10.5px/18px var(--f);text-align:center;box-shadow:0 0 0 2px #fff;transform:translate(-40%,-40%)}
.tl span.bad{background:#e5484d}
/* ---------- panel ---------- */
.p{zoom:var(--z,1);position:fixed;top:12px;right:12px;width:min(var(--pw,400px),calc((100vw - 24px * var(--z,1)) / var(--z,1)));height:min(760px,calc((100vh - 24px * var(--z,1)) / var(--z,1)));display:flex;flex-direction:column;
  background:var(--bg);color:var(--tx);border-radius:var(--r4);box-shadow:var(--sh);font:400 var(--t13)/1.45 var(--f);letter-spacing:-.006em;-webkit-font-smoothing:antialiased;font-feature-settings:"cv11","ss01";pointer-events:auto;overflow:hidden;overflow-wrap:anywhere;animation:enter var(--d3) var(--e-in)}
.p.left{right:auto;left:12px}
@keyframes enter{from{opacity:0;transform:translateY(-6px) scale(.99)}}
.p.min{height:auto}.p.min .body{display:none}.p.min .ttl b{display:none}.p:focus{outline:none}
.p.insub .hl,.p.insub .status{display:none} /* a detail view gets the height: the verdict is one Back away */
button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0;text-align:left}
button:focus-visible,input:focus-visible,a:focus-visible,summary:focus-visible,[tabindex]:not(.p):focus-visible{outline:2px solid var(--ring);outline-offset:-2px;border-radius:var(--r2)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 11px;border-radius:var(--r2);border:1px solid var(--ln2);background:var(--bg);font-weight:500;font-size:12.5px;white-space:nowrap;box-shadow:0 1px 0 rgb(16 18 27 / .04);transition:background var(--d1) var(--e1),border-color var(--d1) var(--e1)}
.btn:hover{background:var(--hv);border-color:var(--ctl)}
.btn:active{background:var(--act)}
.btn:disabled{opacity:.5;cursor:default}
.btn.pri{background:var(--tx);border-color:var(--tx);color:var(--bg)}
.btn.pri:hover{background:var(--tx2);border-color:var(--tx2)}
.btn:focus-visible{outline-offset:2px}
a.btn{text-decoration:none}
.btn.sm{height:26px;padding:0 9px;font-size:12px}
.bgrp{display:inline-flex}.bgrp .btn+.btn{margin-left:-1px}.bgrp .btn:first-child{border-radius:var(--r2) 0 0 var(--r2)}.bgrp .btn:last-child{border-radius:0 var(--r2) var(--r2) 0}.bgrp .btn:focus-visible{position:relative;z-index:1}
.ic{width:28px;height:28px;display:grid;place-items:center;border-radius:var(--r2);color:var(--mu);transition:background var(--d1),color var(--d1)}
.ic:hover{background:var(--hv);color:var(--tx)}
.ic:active{background:var(--act)}
.ic[aria-pressed=true]{background:var(--ac-bg2);color:var(--ac)}
.link{color:var(--ac);font-size:12px;font-weight:500;text-decoration:none;border-radius:var(--r1)}
.link:hover{text-decoration:underline;text-underline-offset:2px}
/* header */
.hd{display:flex;align-items:center;gap:var(--s2);min-height:48px;padding:var(--s2) var(--s2) var(--s2) var(--s3);border-bottom:1px solid var(--ln)}
.logo{width:24px;height:24px;border-radius:7px;background:linear-gradient(140deg,#6e6ade,#4c4cc9);color:#fff;display:grid;place-items:center;flex:none;box-shadow:inset 0 0 0 1px rgb(255 255 255 / .15)}
.ttl{flex:1;min-width:0;line-height:1.25}
.ttl b{font-weight:600;font-size:var(--t13);letter-spacing:-.01em}
.ttl small{display:block;font-size:var(--t12);color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini{display:none;gap:10px;font-size:var(--t12);color:var(--tx2);font-weight:500;font-variant-numeric:tabular-nums}
.p.min .mini{display:flex}
.mini i,.dot{display:inline-block;width:7px;height:7px;border-radius:50%;flex:none}
.mini span{display:inline-flex;align-items:center;gap:4px}
.hic{display:flex;align-items:center;gap:2px}
.hic .sep{width:1px;height:16px;background:var(--ln);margin:0 3px}
.b-blocker{background:var(--er)}.b-fix{background:var(--wa)}.b-polish{background:var(--po)}
.sv-blocker{color:var(--er-s)}.sv-fix{color:var(--wa-s)}.sv-polish{color:var(--po)}
.sv{flex:none;display:block}
.nav>svg.sv-blocker,.gh>svg.sv-blocker{color:var(--er-s)}.nav>svg.sv-fix,.gh>svg.sv-fix{color:var(--wa-s)}.nav>svg.sv-polish,.gh>svg.sv-polish{color:var(--po)}
.fr .sv,.sev .sv{display:inline-block;vertical-align:-1px;margin-right:3px}
.chips{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.chips:empty{display:none}
.chip{display:inline-flex;align-items:center;gap:4px;font-size:var(--t11);font-weight:600;padding:2px 7px;border-radius:99px;background:var(--ac-bg2);color:var(--ac)}
.chips::before{content:"Simulating";font-size:var(--t11);font-weight:600;color:var(--mu);margin-right:2px}
.body{display:flex;flex-direction:column;min-height:0;flex:1}
/* health: verdict + priority counts */
.hl{display:grid;gap:10px;padding:var(--s3) var(--s3) var(--s2)}
.verdict{display:flex;align-items:center;gap:var(--s3);min-height:40px}
.ring{position:relative;width:40px;height:40px;flex:none;color:var(--mu2)}
.ring svg{width:40px;height:40px;transform:rotate(-90deg)}
.ring .trk{stroke:var(--hv)}
.ring .val{stroke:currentColor;transition:stroke-dashoffset 600ms var(--e1)}
.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--t13);font-weight:650;color:var(--tx);font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.verdict.blocked .ring{color:var(--er-s)}.verdict.blocked .trk{stroke:color-mix(in srgb,var(--er-s) 22%,var(--bg))}.verdict.almost .trk{stroke:color-mix(in srgb,var(--wa-s) 22%,var(--bg))}.verdict.ready .trk{stroke:color-mix(in srgb,var(--ok-s) 22%,var(--bg))}.verdict.almost .ring{color:var(--wa-s)}.verdict.ready .ring{color:var(--ok-s)}
.vtx{flex:1;min-width:0;display:grid;gap:1px}
.vtx b{font-size:15px;font-weight:600;letter-spacing:-.015em;line-height:1.25}
.vtx small{font-size:var(--t12);color:var(--mu)}
.verdict.scanning .ring svg{animation:spin 1s linear infinite}
.verdict.scanning .ring .val{stroke-dashoffset:88!important}
.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s1);padding:3px;border-radius:var(--r3);background:var(--bg2);border:1px solid var(--ln)}
.stat{display:flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 8px;min-width:0;border-radius:var(--r2);transition:background var(--d1) var(--e1),box-shadow var(--d1)}
.stat:hover{background:var(--hv)}
.stat:focus-visible{outline-offset:2px}
.stat[aria-pressed=true]{background:var(--ac-bg2);box-shadow:inset 0 0 0 1.5px var(--ac-s)}.stat[aria-pressed=true] span{color:var(--ac)}
.stat b{flex:none;font-size:var(--t14);font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1}
.stat span{font-size:var(--t12);color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.stat.zero b,.stat.zero span{color:var(--mu2)}.stat.zero svg{color:var(--ctl)}
.status{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;padding:0 var(--s3) var(--s2);font-size:var(--t12);color:var(--mu)}
.status:has(.busy:empty):has(.delta[hidden]):has(.chips:empty){display:none}
.busy{display:inline-flex;align-items:center;gap:6px;color:var(--tx2)}
.busy:empty{display:none}
.busy::before{content:"";width:11px;height:11px;border-radius:50%;border:1.5px solid var(--ln2);border-top-color:var(--ac-s);animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.delta{color:var(--mu);border-radius:var(--r1)}.delta b{color:var(--ok);font-weight:600}.delta:hover{color:var(--tx)}
#scoretxt{display:none}
/* tabs */
.tabs{position:relative;z-index:3;display:flex;gap:var(--s1);padding:0 var(--s1);border-bottom:1px solid var(--ln);background:var(--bg);box-shadow:0 2px 0 var(--bg)} /* covers a subpixel bleed of scrolled rows */
.tab{position:relative;display:inline-flex;align-items:center;gap:5px;height:38px;padding:0 var(--s2);color:var(--mu);font-weight:500;border-radius:var(--r2) var(--r2) 0 0;transition:color var(--d1)}
.tab:hover{color:var(--tx)}
.tab::after{content:"";position:absolute;left:var(--s2);right:var(--s2);bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:transparent;transition:background var(--d2) var(--e1)}
.tab[aria-selected=true]{color:var(--tx)}
.tab[aria-selected=true]::after{background:var(--tx)}
.tab:focus-visible{outline-offset:-4px}
.tab span{min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:var(--hv);color:var(--mu);font-size:var(--t11);font-weight:600;line-height:18px;text-align:center;font-variant-numeric:tabular-nums}
.tab span:empty{display:none}
.pane{overflow:auto;min-height:0;flex:1;padding:0 var(--s2) var(--s4);scrollbar-width:thin;scrollbar-color:var(--ln2) transparent;scroll-padding:12px 0}
#p-issues{scroll-padding-top:calc(var(--barh,84px) + 44px)}#p-detail{scroll-padding-top:120px}
.pane[hidden]{display:none}
.sh{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 8px 4px;font-size:var(--t12);font-weight:600;color:var(--mu)}
.sh .n{font-weight:400;color:var(--mu2);font-variant-numeric:tabular-nums}
.note{padding:4px 8px;color:var(--mu);font-size:12.5px}
/* rows */
.nav{position:relative;display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:7px 10px;border-radius:var(--r2);transition:background var(--d1)}
.nav:hover{background:var(--hv)}
.nav:focus-visible{background:var(--hv);outline:none;box-shadow:inset 0 0 0 2px var(--ring)}
.kt{flex:1;min-width:0;display:grid;gap:1px}
.kt span{font-weight:500;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kt small{font-size:var(--t12);color:var(--mu2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.n{font-size:var(--t12);color:var(--mu);font-variant-numeric:tabular-nums}
.nav>.n{min-width:20px;height:18px;padding:0 6px;border-radius:99px;background:var(--hv);line-height:18px;text-align:center;font-weight:500}
.nav:hover>.n,.nav:focus-visible>.n{background:var(--bg)}
.nav>svg{color:var(--mu2)}
.nav>svg:last-child{opacity:.6;transition:transform var(--d1) var(--e1),opacity var(--d1)}
.nav:hover>svg:last-child{opacity:1;transform:translateX(2px)}
/* issues toolbar */
.bar{display:grid;gap:var(--s2);padding:var(--s3) var(--s1) var(--s2);position:sticky;top:0;background:var(--bg);z-index:2}
#groups .gh{top:var(--barh,84px)} /* group headers stick under the search bar */
.search{position:relative;flex:1;min-width:0}
.search svg{position:absolute;left:10px;top:9px;color:var(--mu2)}
.search input{width:100%;height:32px;padding:0 30px;border-radius:var(--r3);border:1px solid var(--ctl);background:var(--bg);color:var(--tx);font:inherit;font-size:var(--t13);transition:border-color var(--d1),box-shadow var(--d1)}
.search input:hover{border-color:var(--tx2)}
.search input:focus-visible{outline:none;border-color:var(--ring);box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 25%,transparent)}
.search input::placeholder{color:var(--mu2)}
.search input::-webkit-search-cancel-button{display:none}
.search kbd{position:absolute;right:8px;top:8px;font:500 11px/14px var(--mono);color:var(--mu2);border:1px solid var(--ln2);border-radius:var(--r1);padding:0 4px}
.search input:not(:placeholder-shown)~kbd{display:none}
.row-b{display:flex;align-items:center;justify-content:space-between;gap:8px}
.seg{display:flex;gap:2px;padding:2px;border-radius:var(--r3);background:var(--bg2);border:1px solid var(--ln)}
.seg button{font-size:var(--t12);height:24px;padding:0 9px;border-radius:var(--r2);color:var(--mu);font-weight:500;transition:background var(--d1),color var(--d1)}
.seg button:hover{color:var(--tx)}
.seg button[aria-pressed=true]{background:var(--bg);color:var(--tx);box-shadow:inset 0 0 0 1.5px var(--tx)}
.tgl{display:inline-flex;align-items:center;gap:7px;font-size:var(--t12);color:var(--mu);font-weight:500;cursor:pointer}
.sw{position:relative;width:30px;height:18px;border-radius:99px;background:var(--ln);box-shadow:inset 0 0 0 1px var(--ctl);flex:none;transition:background var(--d2) var(--e1),box-shadow var(--d2)}
.sw::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / .3);transition:transform var(--d2) var(--e1)}
.sw[aria-pressed=true]{background:var(--ac-s);box-shadow:none}
.sw[aria-pressed=true]::after{transform:translateX(12px)}
.sw:focus-visible{outline-offset:2px;border-radius:99px}
.sw.ext-only{opacity:.4}
/* detail */
.vh{position:sticky;top:0;z-index:2;display:flex;align-items:flex-start;gap:6px;padding:var(--s3) var(--s1) var(--s2);background:var(--bg)}
.vt{flex:1;min-width:0;padding-top:3px}
.vt b{display:block;font-size:var(--t16);font-weight:600;letter-spacing:-.015em;line-height:1.3}
.vt small{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;font-size:var(--t12);color:var(--mu)}
.pn{display:flex;align-items:center;gap:0;flex:none;font-size:var(--t12);color:var(--mu);font-variant-numeric:tabular-nums}
.pn span{padding:0 2px;min-width:38px;text-align:center}
.pn .ic:disabled{opacity:.35;cursor:default;background:none}
.sev{display:inline-flex;align-items:center;gap:5px;font-weight:600;padding:1px 7px 1px 6px;border-radius:99px;font-size:var(--t11)}
.sev.blocker{color:var(--er);background:var(--er-bg)}.sev.fix{color:var(--wa);background:var(--wa-bg)}.sev.polish{color:var(--po);background:var(--po-bg)}
.sev .sv{margin-right:0}
.tag{display:inline-flex;align-items:center;font-size:var(--t11);font-weight:500;padding:1px 6px;border-radius:var(--r1);border:1px solid var(--ln);color:var(--mu)}
.acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:0 var(--s1) var(--s3)}
.acts .tgl{margin-right:auto}
.gd{display:grid;font-size:12.5px;color:var(--tx2)}
.gd b{display:block;font-size:var(--t11);font-weight:600;color:var(--mu);margin-bottom:2px;text-transform:uppercase;letter-spacing:.04em}
.gd .wf{background:var(--ac-bg);color:var(--tx)}
.gd .wf b{color:var(--ac)}
.gd .ref{display:inline-flex;gap:4px;color:var(--ac);font-weight:500;text-decoration:none;font-size:12px}
.gd .ref:hover{text-decoration:underline}
.oc{display:flex;align-items:center}
.gl>.oc .nav{padding:9px 12px}
.oc:hover,.oc:focus-within{background:var(--hv)}
.oc .nav{display:grid;gap:2px;flex:1;min-width:0}
.oc .nav:hover,.oc .nav:focus-visible{background:none}
.oc .nav span{color:var(--tx2);font-size:12.5px}
.oc .nav small{font:11px/1.45 var(--mono);color:var(--mu2)}
.oc .nav.page{cursor:default}
.cr{display:flex;align-items:center;flex-wrap:wrap;gap:3px 6px;font-size:12.5px;color:var(--tx2)}.cr b{font-weight:650;font-variant-numeric:tabular-nums;color:var(--er)}.cr em{font-style:normal;color:var(--mu)}.cr small{flex-basis:100%;font:11px/1.4 var(--f);color:var(--mu2)}
.swc{display:inline-block;width:14px;height:14px;border-radius:4px;box-shadow:inset 0 0 0 1px rgb(0 0 0 / .18)}.swc+.swc{margin-left:-9px;box-shadow:inset 0 0 0 1px rgb(0 0 0 / .18),0 0 0 2px var(--bg)}
.oa{display:flex;gap:2px;padding-right:6px}
.oa .ic{color:var(--mu2)}.oc:hover .oa .ic,.oc:focus-within .oa .ic{color:var(--mu)}
.oa .ic{width:26px;height:26px}
.more{display:block;width:100%;padding:8px 12px;color:var(--ac);font-size:var(--t12);font-weight:500}
.more:hover{background:var(--hv)}
.gone{display:grid;justify-items:center;gap:6px;padding:32px 16px;text-align:center;color:var(--mu)}
.gone b{display:block;color:var(--tx);font-size:var(--t14);font-weight:600}
.gone .ok-ic{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--ok-bg);color:var(--ok);margin-bottom:4px}
.gone .btn{margin-top:8px}
/* groups: quiet cards, sticky section headers */
.grp{margin:var(--s2) var(--s1) var(--s3);border:1px solid var(--ln);border-radius:var(--r4);overflow:clip;background:var(--bg)}
.gh{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;min-height:36px;padding:8px 12px;background:var(--bg2);border-bottom:1px solid var(--ln);font-size:var(--t12);font-weight:600;color:var(--tx2)}
.gh .n{margin-left:auto;font-weight:500;color:var(--mu);font-variant-numeric:tabular-nums}
.gh .link,.gh .eye{margin-left:auto}
.gh .n+.eye{margin-left:4px}
.gh .n+.link{margin-left:8px}
.grp.blocker .gh,.grp.fix .gh,.grp.polish .gh{background:var(--bg2)}
.grp.blocker .gh{box-shadow:inset 3px 0 0 var(--er-s)}.grp.fix .gh{box-shadow:inset 3px 0 0 var(--wa-s)}.grp.polish .gh{box-shadow:inset 3px 0 0 var(--po-s)}
.gl>*+*{border-top:1px solid var(--ln)}
.gl .nav,.gl .ck,.gl .opt,.gl .row,.gl .oc{border-radius:0}
.gl>.nav,.gl>.opt,.gl>.row{padding:9px 12px}
.gl .nav:focus-visible{border-radius:0}
.gl .more{padding:9px 12px}
.it2>.ck{padding:10px 12px}
.it2>.res{padding:0 12px 10px}
.it2>.opt{padding:4px 12px 10px 24px}
.it2>.opt:hover{background:none}
.gd>*{padding:10px 12px}
.gd>.wf{border-radius:0}
/* checks */
.ck{display:flex;align-items:center;gap:10px;padding:8px 8px;border-radius:var(--r2)}
.ck:hover{background:var(--bg2)}
.ckn{flex:1;min-width:0;display:grid;gap:1px}
.ckn span{font-weight:500}
.ckn small{font-size:var(--t12);color:var(--mu)}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:var(--t11);font-weight:600;height:20px;padding:0 8px;border-radius:99px;white-space:nowrap;font-variant-numeric:tabular-nums}
.badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.9}
.badge.idle{display:none} /* "Not run" is what the Run button already says */
.badge.run{background:var(--ac-bg);color:var(--ac)}.badge.run::before{background:none;border:1.5px solid currentColor;border-top-color:transparent;width:8px;height:8px;box-sizing:border-box;animation:spin .7s linear infinite}
.badge.ok{background:var(--ok-bg);color:var(--ok)}.badge.bad{background:var(--er-bg);color:var(--er)}.badge.on{background:var(--ac-bg);color:var(--ac)}
.res{padding:0 8px 6px;font-size:var(--t12);color:var(--mu)}
.res:empty{display:none}
.opt{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 8px;border-radius:var(--r2);cursor:pointer}
.opt:hover{background:var(--bg2)}
.opt span{display:grid;font-weight:500}
.opt small{font-size:var(--t12);color:var(--mu);font-weight:400}
.opt.sub{padding-left:20px}
.vis{display:flex;flex-wrap:wrap;gap:4px;padding:10px 12px}
.gl>.shnote:empty+*{border-top:0}
.vis button{font-size:var(--t12);height:26px;padding:0 10px;border-radius:99px;border:1px solid var(--ln2);color:var(--tx2);font-weight:500;transition:background var(--d1)}
.vis button:hover{background:var(--hv)}
.vis button[aria-pressed=true]{background:var(--tx);border-color:var(--tx);color:var(--bg)}
.bp{display:grid;gap:2px;padding:0 0 6px}
.bp button{display:grid;grid-template-columns:42px 1fr auto;gap:8px;align-items:center;padding:6px 12px 6px 24px;border-radius:0}
.bp button:hover{background:var(--hv)}
.bp button[aria-pressed=true]{background:var(--ac-bg)}
.bp b{font-weight:600;font-variant-numeric:tabular-nums}
.bp small{color:var(--mu);font-size:var(--t12)}
.bp em{font-style:normal;font-size:var(--t12);font-variant-numeric:tabular-nums}
.bp em .e{color:var(--er)}.bp em .w{color:var(--wa)}
/* overview */
.sk{display:grid;gap:10px;padding:14px 10px}
.sk i{display:block;height:12px;border-radius:4px;background:linear-gradient(90deg,var(--hv),var(--bg2),var(--hv));background-size:200% 100%;animation:sk 1.2s ease-in-out infinite}
.sk i:nth-child(2){width:80%}.sk i:nth-child(3){width:60%}
@keyframes sk{to{background-position:-200% 0}}
.clean{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;align-items:center;margin:var(--s2) var(--s1);padding:14px;border-radius:var(--r4);background:var(--ok-bg);color:var(--tx2);font-size:12.5px}
.clean::before{content:"";grid-row:span 2;width:28px;height:28px;border-radius:50%;background:var(--ok-s) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5'/%3E%3C/svg%3E") center/16px no-repeat}
.clean b{display:block;color:var(--ok);font-size:var(--t14)}
.empty{display:grid;justify-items:center;gap:4px;color:var(--mu);padding:32px 12px;text-align:center}
.empty b{display:block;color:var(--tx);font-size:var(--t14);font-weight:600}
.empty .btn{margin-top:8px}
.chg{margin:var(--s2) var(--s1);padding:10px 12px;border-radius:var(--r3);background:var(--bg2);border:1px solid var(--ln);font-size:12.5px;display:grid;gap:3px}
.chg b{font-size:var(--t12);font-weight:600;color:var(--mu)}
.chg .fx{color:var(--ok)}.chg .nw{color:var(--er)}
.ignl{margin:var(--s3) var(--s2) 0;color:var(--mu);font-size:var(--t12)}
.ignl summary{cursor:pointer;padding:6px 0;font-weight:500}
.ignl .row2{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--ln)}
.ignl .row2 span{color:var(--tx2)}.ignl .row2 small{display:block;font:11px var(--mono);color:var(--mu2)}
/* page tab */
.sec{display:flex;justify-content:space-between;align-items:center;padding:14px 8px 4px;font-size:var(--t12);font-weight:600;color:var(--mu)}
.row{display:grid;grid-template-columns:108px minmax(0,1fr);gap:10px;padding:6px 8px;border-radius:var(--r2);font-size:12.5px}
.gl>.shw,.gl>.shnote{padding:10px 12px}
.gl>.ol{padding:4px 4px}
.row:hover{background:var(--bg2)}
.row .k2{color:var(--mu)}
.row .v small{display:block;color:var(--mu2);font-size:var(--t12);margin-top:1px}
.st{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;background:var(--po-s);vertical-align:0}
.st.ok{background:var(--ok-s)}.st.warn{background:var(--wa-s);border-radius:1px;transform:rotate(45deg) scale(.9)}.st.bad{background:var(--er-s);border-radius:1px}.st.info{background:var(--ac-s)}
.ol{padding:2px 0 8px}
.ol button{display:block;width:100%;border-radius:var(--r1);padding:5px 8px;font-size:12.5px}
.ol button:hover{background:var(--hv)}
.ol button span{font:500 11px var(--mono);color:var(--mu2);margin-right:7px}
.lnk{display:block;padding:2px 0;color:var(--ac);font-size:var(--t12);font-weight:500}
.lnk:hover{text-decoration:underline}
.eye{width:24px;height:24px;display:grid;place-items:center;border-radius:var(--r2);color:var(--mu2)}
.eye:hover{background:var(--hv);color:var(--tx)}
.eye[aria-pressed=true]{color:var(--ac);background:var(--ac-bg)}
.shnote{color:var(--mu);font-size:var(--t12);padding:2px 8px}.shnote:empty{display:none}
.shw{padding:8px}
.shl{font-size:var(--t12);font-weight:500;color:var(--mu);margin-bottom:6px}
.slk{border-left:3px solid #d0d0d0;background:#fff;color:#1d1c1d;padding:4px 10px;display:grid;gap:2px}
.slk .s1{font-size:12px}.slk .s2{color:#1264a3;font-weight:700;font-size:14px}.slk .s3{font-size:13px;color:#454245;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.slk img{max-width:100%;max-height:150px;border-radius:6px;margin-top:6px;object-fit:cover}
.lin{background:#fff;color:#000000e6;border-radius:8px;overflow:hidden;border:1px solid #e0dfdc}.lin img{display:block;width:100%;aspect-ratio:1.91;object-fit:cover;background:#eee}.lin .l2{padding:8px 12px}.lin .l3{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px}.lin .l4{color:#00000099;font-size:12px}
.tg{background:#2b5278;color:#fff;border-radius:12px;padding:8px 10px 8px 14px;position:relative;display:grid;gap:2px}.tg::before{content:"";position:absolute;left:6px;top:8px;bottom:8px;width:2px;border-radius:2px;background:#6ab3f3}.tg .t1{color:#6ab3f3;font-size:13px}.tg .t2{font-size:13px}.tg .t3{font-size:13px;opacity:.9;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.tg img{width:100%;border-radius:8px;margin-top:6px;max-height:180px;object-fit:cover}
/* reader */
.rsum{font-size:var(--t12);color:var(--mu);padding:4px 8px 8px}
.rsum .bad{color:var(--er)}.rsum .wn{color:var(--wa)}
.rf{display:flex;flex-wrap:wrap;gap:2px;padding:0 6px 8px}
.rf button{font-size:var(--t12);height:24px;padding:0 9px;border-radius:var(--r2);color:var(--mu);font-weight:500}
.rf button[aria-pressed=true]{background:var(--hv);color:var(--tx)}
.rd{display:grid;grid-template-columns:86px minmax(0,1fr);gap:8px;width:100%;border-radius:var(--r2);padding:5px 8px;align-items:baseline}
.rd:hover{background:var(--hv)}
.rd .role{font-size:11.5px;color:var(--mu2)}
.rd.lm .role,.rd.hd2 .role{color:var(--ac);font-weight:500}
.rd .lbl{font-size:12.5px}
.rd .lbl small{display:block;color:var(--mu2);font:11px var(--mono)}
.rd.flag .lbl{color:var(--er)}
.rd.lm{margin-top:6px;background:var(--bg2)}
.rd[aria-current]{background:var(--hv);box-shadow:inset 2px 0 0 var(--ac-s)}
.vo{display:flex;align-items:center;gap:6px;padding:4px 8px 8px}.vo #vo-now{margin-left:auto;font-size:var(--t12);color:var(--mu2)}
/* footer */
.ft{position:relative;display:flex;align-items:center;gap:6px;padding:10px 12px;container-type:inline-size;border-top:1px solid var(--ln);background:var(--bg)}
.ft .sp{flex:1}
.ft .btn{padding:0 10px}
@container (max-width:400px){.ft .btn{padding:0 8px;gap:5px}.ft #copy>svg,.ft #rescan>svg{display:none}}
@container (max-width:370px){.ft .xs{display:none}}
.toast{position:absolute;left:12px;right:12px;bottom:60px;z-index:7;display:flex;align-items:center;gap:8px;background:#1c2024;color:#fff;font:500 12.5px/1.4 var(--f);padding:10px 12px 10px 14px;border-radius:var(--r3);box-shadow:0 0 0 1px rgb(255 255 255 / .08),0 12px 28px rgb(0 0 0 / .28);pointer-events:none;opacity:0;transform:translateY(6px);transition:opacity var(--d2) var(--e1),transform var(--d2) var(--e1)} /* inside the panel, above the footer: never covers a focused button (WCAG 2.4.11) */
.p.min{overflow:visible}.p.min .toast{bottom:auto;top:calc(100% + 8px)}
.toast.on{opacity:1;transform:none}
.toast.act{pointer-events:auto}
.tact{flex:none;margin-left:6px;padding:3px 8px;border-radius:var(--r2);color:#c3c0ff;font-weight:600;background:rgb(255 255 255 / .08)}.tact:hover{background:rgb(255 255 255 / .16)}.tact:focus-visible{outline:2px solid #c3c0ff;outline-offset:1px}
/* resize handle on the inner edge */
.rz{position:absolute;top:0;bottom:0;left:-3px;width:7px;cursor:ew-resize;z-index:5}
.p.left .rz{left:auto;right:-3px}
.rz:hover,.rz.on{background:linear-gradient(90deg,transparent 3px,var(--ring) 3px,var(--ring) 4px,transparent 4px)}
/* Pro */
.pro{display:inline-flex;align-items:center;height:16px;padding:0 5px;border-radius:var(--r1);background:var(--ac-bg2);color:var(--ac);font:650 10px/1 var(--f);letter-spacing:.03em;vertical-align:1px;margin-left:5px}
.up{display:flex;align-items:center;gap:8px;margin:var(--s2) var(--s1);padding:8px 6px 8px 12px;border-radius:var(--r3);border:1px dashed var(--ln2);font-size:var(--t12);color:var(--mu)}
.up span{flex:1}
.ic.sm{width:24px;height:24px}
.pp{display:grid;gap:4px;margin:var(--s2) var(--s1);padding:16px;border-radius:var(--r4);background:var(--ac-bg);border:1px solid color-mix(in srgb,var(--ac-s) 25%,var(--ln))}
.pp .btn.acc{justify-self:stretch;height:36px;font-size:var(--t13)}.pp .pp2{margin:4px 0 0;text-align:center;color:var(--mu)}
.btn.acc{background:var(--ac-s);border-color:var(--ac-s);color:var(--on-ac)}.btn.acc:hover{background:color-mix(in srgb,var(--ac-s) 88%,#000)}
.up.free{border-style:solid;background:var(--bg2)}
.pp b{font-size:var(--t16);letter-spacing:-.01em}.pp small{color:var(--tx2);font-size:12.5px;margin-bottom:8px}.pp .btn{justify-self:start}
.row1{display:flex;gap:10px;align-items:flex-start;padding:10px 12px}.row1>svg{color:var(--ok);margin-top:2px}.row1 .kt span,.row1 .kt small{white-space:normal}
.lic,.frm{display:grid;gap:10px;padding:8px}
.lic label,.frm label{display:grid;gap:4px;font-size:var(--t12);font-weight:600;color:var(--mu)}
.frm label small{font-weight:400}
.lic input,.frm input:not([type=color]):not([type=file]){height:32px;padding:0 10px;border-radius:var(--r2);border:1px solid var(--ctl);background:var(--bg);color:var(--tx);font:13px var(--f)}
.lic input:focus-visible,.frm input:focus-visible{outline:none;border-color:var(--ring);box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 25%,transparent)}
.lic input{font-family:var(--mono);flex:1}
.frm input[type=color]{width:40px;height:28px;border:1px solid var(--ctl);border-radius:var(--r2);background:none;padding:2px}
.frm input[type=file]{font:12px var(--f);color:var(--mu)}
.frm.locked{opacity:.75}
.logo-prev{display:flex;align-items:center;gap:10px}.logo-prev img{max-height:36px;max-width:160px}
.locked-prev{margin:8px;padding:12px;border-radius:var(--r3);border:1px dashed var(--ln2);color:var(--mu2);opacity:.7;filter:blur(.4px)}
.spark{display:block;width:100%;height:56px;color:var(--ac-s)}
.hrow{display:flex;align-items:center;gap:10px;padding:9px 12px}
.hrow .fx{color:var(--ok)}.hrow .nw{color:var(--er)}
/* first run */
.fr{position:relative;margin:var(--s2) var(--s1) var(--s1);padding:14px 14px 12px 16px;border-radius:var(--r4);border:1px solid var(--ln);background:var(--bg2);box-shadow:inset 3px 0 0 var(--ac-s)}
.fr b{display:block;font-size:var(--t14);margin-bottom:8px;padding-right:24px}
.fr ol{margin:0 0 10px;padding:0;list-style:none;counter-reset:s;display:grid;gap:6px;font-size:12.5px;color:var(--tx2)}
.fr li{counter-increment:s;display:grid;grid-template-columns:20px 1fr;gap:8px;align-items:start}
.fr li::before{content:counter(s);width:20px;height:20px;border-radius:50%;background:var(--bg);border:1px solid var(--ln2);display:grid;place-items:center;font-size:var(--t11);font-weight:600;color:var(--mu)}
.fr .x{position:absolute;top:8px;right:8px}
.fr kbd,.keys kbd,.cmdk kbd,.tip kbd{font:500 11px/16px var(--mono);border:1px solid var(--ln2);border-bottom-width:2px;border-radius:var(--r1);padding:0 4px;color:var(--tx2);background:var(--bg)}
/* export menu */
.menu{position:absolute;bottom:calc(100% + 6px);right:12px;width:min(300px,calc(100% - 24px));padding:4px;border-radius:var(--r3);background:var(--bg);box-shadow:var(--sh-pop);display:grid;z-index:6;animation:pop var(--d2) var(--e-in);transform-origin:bottom right}
@keyframes pop{from{opacity:0;transform:translateY(4px) scale(.98)}}
.menu[hidden]{display:none}
.menu button{display:flex;align-items:flex-start;gap:10px;padding:8px 10px;border-radius:var(--r2)}.menu button>svg{margin-top:2px;color:var(--mu)}
.menu button:hover,.menu button:focus-visible{background:var(--hv)}
.menu .kt small{white-space:normal}
.menu hr{border:0;border-top:1px solid var(--ln);margin:4px 0}
/* shortcuts */
.keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;padding:12px 14px;font-size:12.5px;color:var(--tx2)}
.keys dt{text-align:right;white-space:nowrap}.keys dd{margin:0}
/* command menu (Ctrl/⌘ K) */
.cmdk{position:absolute;inset:0;z-index:8;display:grid;align-items:start;padding:52px 10px 10px;background:var(--shade);animation:fade var(--d2) var(--e1)}
.cmdk[hidden]{display:none}
@keyframes fade{from{opacity:0}}
.cmdk-in{display:grid;grid-template-rows:auto minmax(0,1fr) auto;max-height:min(100%,460px);border-radius:var(--r4);background:var(--bg);box-shadow:var(--sh-pop);overflow:hidden;animation:pop var(--d2) var(--e-in);transform-origin:top center}
.cmdk-q{display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1px solid var(--ln);color:var(--mu2)}
.cmdk-q input{flex:1;height:44px;border:0;background:none;color:var(--tx);font:inherit;font-size:var(--t14);outline:none}
.cmdk-q input::placeholder{color:var(--mu2)}
.cmdk-l{overflow:auto;padding:4px;scrollbar-width:thin;mask-image:linear-gradient(#000 calc(100% - 14px),transparent)}
.cmdk-l .cg{padding:8px 8px 4px;font-size:var(--t11);font-weight:600;color:var(--mu);text-transform:uppercase;letter-spacing:.04em}
.cmdk-l [role=option]{display:flex;align-items:center;gap:10px;min-height:34px;padding:6px 8px;border-radius:var(--r2);cursor:pointer;color:var(--tx)}
.cmdk-l [role=option] .kt span{font-weight:450}
.cmdk-l [role=option]>svg{color:var(--mu)}.cmdk-l [role=option]>svg.sv-blocker{color:var(--er-s)}.cmdk-l [role=option]>svg.sv-fix{color:var(--wa-s)}.cmdk-l [role=option]>svg.sv-polish{color:var(--po)}
.vh-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cmdk-l [role=option][aria-selected=true]{background:var(--hv);box-shadow:inset 2px 0 0 var(--ring)}
.cmdk-l [role=option] kbd{margin-left:auto}
.cmdk-in .none{padding:24px 8px;text-align:center;color:var(--mu)}.cmdk-l[hidden],.cmdk-in .none[hidden]{display:none}
.cmdk-f{display:flex;gap:12px;padding:8px 12px;border-top:1px solid var(--ln);font-size:var(--t11);color:var(--mu)}
.cmdk-f span{display:inline-flex;align-items:center;gap:4px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style>
<div class="layer" id="layer"></div>
<div class="spot" id="spot" hidden></div>
<div class="hov" id="hov" hidden><span></span></div>
<div class="tl" id="tl"></div>
<section class="p" role="dialog" aria-label="QA Overlay" tabindex="-1">
  <div class="rz" id="rz" title="Drag to resize" aria-hidden="true"></div>
  <header class="hd">
    <span class="logo" aria-hidden="true">${I.logo}</span>
    <div class="ttl"><b>QA Overlay</b><small id="url"></small></div>
    <div class="mini" id="mini"></div>
    <div class="hic">
      <button class="ic" id="cmdk" title="Commands (${MOD}K)" aria-label="Open commands" aria-haspopup="dialog" aria-expanded="false">${MOD === '⌘' ? I.cmd : I.search}</button>
      <button class="ic" id="insp" aria-pressed="false" title="Inspect: point at the page to see its issues (I)" aria-label="Inspect the page">${I.target}</button>
      <span class="sep" aria-hidden="true"></span>
      <button class="ic" id="dock" title="Move to the other side" aria-label="Move panel to the other side">${I.dock}</button>
      <button class="ic" id="min" title="Collapse" aria-label="Collapse">${I.min}</button>
      <button class="ic" id="x" title="Close (Esc)" aria-label="Close">${I.x}</button>
    </div>
  </header>
  <div class="body">
    <div class="hl">
      <div class="verdict scanning" id="verdict"><span class="ring" role="img" aria-label="Scanning"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="18" fill="none" stroke-width="4"/><circle class="val" id="ringv" cx="22" cy="22" r="18" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="113.1" stroke-dashoffset="113.1"/></svg><b id="ringn"></b></span><span class="vtx" role="status"><b id="vt">Scanning this page…</b><small id="vs">Accessibility, SEO, performance and ${PNAME || 'platform'} checks</small></span></div>
      <div class="sum" role="group" aria-label="Filter by priority">
        <button class="stat" id="s-blocker" aria-pressed="false" title="Breaks something for real users or search — fix before launch">${SEV.blocker}<b id="n-blocker">–</b><span>Blockers</span></button>
        <button class="stat" id="s-fix" aria-pressed="false" title="Real problems, less urgent">${SEV.fix}<b id="n-fix">–</b><span>Should fix</span></button>
        <button class="stat" id="s-polish" aria-pressed="false" title="Tidiness: design system, platform hygiene, leftovers">${SEV.polish}<b id="n-polish">–</b><span>Polish</span></button>
      </div>
    </div>
    <div class="status"><span class="busy" id="busy"></span><button class="delta" id="delta" hidden></button><span class="chips" id="chips"></span><span id="scoretxt"></span></div>
    <nav class="tabs" role="tablist">
      <button class="tab" role="tab" id="t-overview" aria-selected="true">Overview</button>
      <button class="tab" role="tab" id="t-issues" aria-selected="false">Issues<span id="ti"></span></button>
      <button class="tab" role="tab" id="t-tools" aria-selected="false">Checks</button>
      <button class="tab" role="tab" id="t-page" aria-selected="false">Page</button>
    </nav>
    <div class="pane" id="p-overview" role="tabpanel"></div>
    <div class="pane" id="p-issues" role="tabpanel" hidden>
      <div class="bar">
        <div class="row-b"><label class="search">${I.search}<input id="q" type="search" placeholder="Filter issues" aria-label="Filter issues" autocomplete="off"><kbd>/</kbd></label>
          <label class="tgl" title="Outline every issue on the page (H)">Outline<button class="sw" id="showall" aria-pressed="false" aria-label="Outline every issue on the page"></button></label></div>
      </div>
      <div id="groups"></div>
    </div>
    <div class="pane" id="p-detail" hidden></div>
    <div class="pane" id="p-reader" hidden><div class="vh"><button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button><div class="vt"><b>Screen reader view</b><small>What a screen reader announces, in order</small></div></div><div id="reader-body"></div></div>
    <div class="pane" id="p-tools" role="tabpanel" hidden>
      <div class="grp"><div class="gh"><span>Automated checks</span><button class="link" id="runall">Run all</button></div><div class="gl">
        <div class="it2"><div class="ck"><span class="ckn"><span>Keyboard</span><small>Real Tab presses: visible focus, Tab order, invisible stops</small></span><span class="badge idle" id="st-kb">Not run</span><button class="btn sm" id="kbrun">Run</button></div><p class="res" id="kbres"></p><label class="opt"><span>Show Tab order on the page</span><button class="sw" id="kbshow" aria-pressed="false" aria-label="Show Tab order"></button></label></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Menus &amp; modals</span><small>Opens each one: focus moves in, Esc closes, focus returns</small></span><span class="badge idle" id="st-pop">Not run</span><button class="btn sm" id="poprun">Run</button></div><p class="res" id="popres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Links</span><small>404s, redirects, dead domains</small></span><span class="badge idle" id="st-lk">Not run</span><button class="btn sm" id="lkrun">Run</button></div><p class="res" id="lkres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Forms</span><small>Sends empty and invalid input — never really submits</small></span><span class="badge idle" id="st-fm">Not run</span><button class="btn sm" id="fmrun">Run</button></div><p class="res" id="fmres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>SEO files</span><small>hreflang, robots.txt, sitemap, 404 page</small></span><span class="badge idle" id="st-seo">Not run</span><button class="btn sm" id="seorun">Run</button></div><p class="res" id="seores"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Breakpoints</span><small>Scans at 1440, 991, 767 and 479 px</small></span><span class="badge idle" id="st-bp">Not run</span><button class="btn sm" id="bprun">Run</button></div><div id="bpres"></div></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Launch readiness</span><small>Security headers, cookie flags, third-party services — details in the Page tab</small></span><span class="badge idle" id="st-ent">Not run</span><button class="btn sm" id="entrun">Run</button></div><p class="res" id="entres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Unused code</span><small>Like DevTools Coverage: how much JS and CSS never runs on a fresh load (background tab)</small></span><span class="badge idle" id="st-cov">Not run</span><button class="btn sm" id="covrun">Run</button></div><p class="res" id="covres"></p></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Content stress</span><small>200-character titles, German-length text, long words, CMS cards without images — at every breakpoint</small></span><span class="badge idle" id="st-stress">Not run</span><button class="btn sm" id="stressrun">Run</button></div><div id="stressres"></div></div>
        <div class="it2"><div class="ck"><span class="ckn"><span>Consent</span><small>Visits the page as a first-time visitor in a background tab: trackers and cookies before any click</small></span><span class="badge idle" id="st-cn">Not run</span><button class="btn sm" id="cnrun">Run</button></div><p class="res" id="cnres"></p></div>
      </div></div>
      <div class="grp"><div class="gh"><span>Simulate</span><span class="n">this tab only</span></div><div class="gl">
        <label class="opt"><span>Zoom 400%<small>Reflow: a 1280 px window becomes 320 px wide</small></span><button class="sw" id="zoom" aria-pressed="false" aria-label="Zoom 400%"></button></label>
        <label class="opt"><span>Large text<small>Chrome’s “Large” font size, 20 px</small></span><button class="sw" id="big" aria-pressed="false" aria-label="Large text"></button></label>
        <label class="opt"><span>Text spacing<small>WCAG 1.4.12 line, letter and word spacing</small></span><button class="sw" id="spacing" aria-pressed="false" aria-label="Text spacing"></button></label>
        <label class="opt"><span>Reduced motion<small>Lists animations that keep moving</small></span><button class="sw" id="m-motion" aria-pressed="false" aria-label="Reduced motion"></button></label>
        <label class="opt"><span>Dark mode<small>Does anything turn unreadable?</small></span><button class="sw" id="m-dark" aria-pressed="false" aria-label="Dark mode"></button></label>
        <label class="opt"><span>Forced colors<small>Windows high contrast: icons often vanish</small></span><button class="sw" id="m-forced" aria-pressed="false" aria-label="Forced colors"></button></label>
        <label class="opt"><span>Print<small>How the page prints or saves as PDF</small></span><button class="sw" id="m-print" aria-pressed="false" aria-label="Print"></button></label>
      </div></div>
      <div class="grp"><div class="gh"><span>Vision</span><span class="n">colour blindness and low vision</span></div><div class="vis" id="vision"><button data-v="" aria-pressed="true">Normal</button><button data-v="protan" aria-pressed="false">Protanopia</button><button data-v="deutan" aria-pressed="false">Deuteranopia</button><button data-v="tritan" aria-pressed="false">Tritanopia</button><button data-v="gray" aria-pressed="false">Greyscale</button><button data-v="blur" aria-pressed="false">Blurred</button></div></div>
      <div class="grp"><div class="gh"><span>More</span></div><div class="gl">
        <button class="nav" id="openreader"><span class="kt"><span>Screen reader view</span><small>Landmarks, headings, links and fields as announced</small></span>${I.chev}</button>
        <button class="nav" id="siterun"><span class="kt"><span>Audit the whole site</span><small id="site-sub">Every page in the sitemap, one report</small></span>${I.chev}</button>
        <button class="nav" id="openhist"><span class="kt"><span>History${proPill}</span><small>What each publish fixed and broke on this page</small></span>${I.chev}</button>
        <button class="nav" id="openbrand"><span class="kt"><span>Report branding${proPill}</span><small>Your logo and name on the client report</small></span>${I.chev}</button>
        <button class="nav" id="openpro"><span class="kt"><span id="pro-row">QA Overlay Pro</span><small id="pro-sub">Whole site, branded report, history, AI tasks</small></span>${I.chev}</button>
        <button class="nav" id="openkeys"><span class="kt"><span>Keyboard shortcuts</span><small>Press ? anywhere in the panel</small></span>${I.chev}</button>
      </div></div>
    </div>
    <div class="pane" id="p-page" role="tabpanel" hidden></div>
    <footer class="ft"><span class="bgrp"><button class="btn" id="rescan" title="Scan the page as it is now — keeps open menus, modals and form state (R)">${I.refresh}Rescan</button><button class="btn" id="reload" title="Reload the page and scan it fresh — after you publish, and for accurate LCP and layout shift. Shift-click skips the cache">Reload<span class="xs"> &amp; scan</span></button></span><span class="sp"></span><button class="btn" id="export" aria-haspopup="menu" aria-expanded="false" title="Report for the client, or tasks for an AI agent">Export ${I.down}</button><div class="menu" id="xmenu" role="menu" hidden><button role="menuitem" id="x-html">${I.doc}<span class="kt"><span>Client report</span><small>HTML with a Save as PDF button, screenshot included</small></span></button><button role="menuitem" id="x-ai">${I.spark}<span class="kt"><span>Tasks for an AI agent${proPill}</span><small>One task per problem, with selectors and HTML, for Claude Code or Cursor</small></span></button></div><button class="btn pri" id="copy" title="Copy the report as Markdown — paste it into a ticket">${I.copy}Copy report</button></footer>
  <div class="cmdk" id="cmdk-box" role="dialog" aria-modal="true" aria-label="Commands" hidden><div class="cmdk-in"><label class="cmdk-q">${I.search}<input id="cmdk-q" role="combobox" aria-expanded="true" aria-controls="cmdk-l" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Type a command or an issue…" aria-label="Search commands and issues"></label><div class="cmdk-l" id="cmdk-l" role="listbox" aria-label="Commands"></div><p class="none" id="cmdk-none" hidden>No command or issue matches</p><span class="vh-only" id="cmdk-n" role="status"></span><div class="cmdk-f"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span></div></div></div>
  </div>
  <div class="toast" id="toast" role="status" inert></div>
</section>`;
  document.documentElement.appendChild(host);

  const $ = id => root.getElementById(id);
  const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let issues = [], tab = 'overview', sub = null, stack = [], bucketF = 'all', query = '', showAll = false, kindMarks = true, showOutline = false, timer;
  const expanded = new Set();

  // ---- priority: what to fix first ----
  // Blocker = error. Polish = warnings about tidiness (design system, Webflow hygiene, leftovers). The rest: should fix.
  const POLISH = new Set(['design', 'platform', 'content']);
  const bucket = i => (i.sev === 'error' ? 'blocker' : POLISH.has(i.cat) ? 'polish' : 'fix');
  const BUCKETS = [['blocker', 'Blockers'], ['fix', 'Should fix'], ['polish', 'Polish']];
  const ORDER = { blocker: 0, fix: 1, polish: 2 };
  const catLabel = c => (CATS.find(x => x[0] === c) || [0, c])[1];
  function kindsOf(list) { // one entry per problem type, worst bucket wins, most urgent and most frequent first
    const m = new Map();
    list.forEach(i => { if (i.sev === 'info') return; let k = m.get(i.kind); if (!k) m.set(i.kind, (k = { kind: i.kind, occ: [], cat: i.cat, b: 'polish' })); k.occ.push(i); if (ORDER[bucket(i)] < ORDER[k.b]) k.b = bucket(i); });
    return [...m.values()].map(k => Object.assign(k, { t: (guideFor(k.kind) || {}).t || k.occ[0].msg })).sort((a, b) => ORDER[a.b] - ORDER[b.b] || b.occ.length - a.occ.length);
  }

  // ---- markers: nothing by default; the open issue type, or everything when "On page" is on ----
  function renderMarkers() {
    const layer = $('layer'); layer.replaceChildren();
    const sx = scrollX, sy = scrollY;
    const list = showAll ? issues.filter(i => i.sev !== 'info') : sub && sub.type === 'kind' && kindMarks ? issues.filter(i => i.kind === sub.kind) : [];
    if (showOutline) list.push(...issues.filter(i => i.kind === 'outline'));
    list.forEach(is => {
      if (!is.el || !is.el.isConnected || is.el === document.documentElement || is.el === document.body) return;
      const r = is.el.getBoundingClientRect(); if (r.width < 1 && r.height < 1) return;
      const m = document.createElement('div');
      m.className = 'm ' + (is.sev === 'info' ? 'info' : 'mk-' + bucket(is));
      m.style.cssText = `left:${r.left + sx}px;top:${r.top + sy}px;width:${Math.max(r.width, 4)}px;height:${Math.max(r.height, 4)}px`;
      is.m = m; layer.append(m);
    });
    placeSpot();
  }

  // ---- spotlight: the element you hover or picked, the rest of the page dimmed while previewing ----
  let spotEl = null, spotDim = false, pinEl = null;
  function placeSpot() {
    const s = $('spot'), el = spotEl;
    const r = el && el.isConnected ? el.getBoundingClientRect() : null;
    if (!r || (r.width < 1 && r.height < 1)) { s.hidden = true; return; }
    s.hidden = false; s.classList.toggle('dim', spotDim);
    s.style.cssText = `left:${r.left + scrollX - 3}px;top:${r.top + scrollY - 3}px;width:${r.width + 6}px;height:${r.height + 6}px`;
  }
  const preview = el => { spotEl = el || pinEl; spotDim = !!el; placeSpot(); };
  function reveal(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 && r.height < 1) { toast('Not visible at this width — try another breakpoint'); return; }
    el.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' });
    pinEl = el; spotEl = el; spotDim = false; placeSpot(); setTimeout(() => { placeSpot(); unhide(el); }, 450);
  }
  function unhide(el) { // the panel covers most of the element and the other side wouldn't: move the panel, once, without saving the choice
    const p = root.querySelector('.p'), pr = p.getBoundingClientRect(), r = el.getBoundingClientRect();
    const cover = x0 => Math.max(0, Math.min(r.right, x0 + pr.width) - Math.max(r.left, x0)) * Math.max(0, Math.min(r.bottom, pr.bottom) - Math.max(r.top, pr.top));
    const area = Math.max(1, r.width * r.height), now = cover(pr.left), other = cover(p.classList.contains('left') ? innerWidth - pr.width - 12 : 12);
    if (!unhide.done && now / area > 0.5 && other < now * 0.5) { unhide.done = true; dockTo(!p.classList.contains('left')); toast('Moved the panel so the element shows', { label: 'Move back', fn: () => dockTo(!p.classList.contains('left')) }); }
  }
  function focusIssue(is) { if (is.el) reveal(is.el); }
  const focusEl = reveal;

  // ---- header ----
  function renderHeader() {
    const real = issues.filter(i => i.sev !== 'info'), busy = !!$('busy').textContent, ks = kindsOf(real);
    const n = b => ks.filter(k => k.b === b).length, places = b => ks.filter(k => k.b === b).reduce((s, k) => s + k.occ.length, 0);
    BUCKETS.forEach(([b, label]) => {
      $('n-' + b).textContent = busy && !real.length ? '–' : n(b);
      $('s-' + b).classList.toggle('zero', !busy && !n(b));
      $('s-' + b).setAttribute('aria-pressed', String(tab === 'issues' && !sub && bucketF === b));
      $('s-' + b).setAttribute('aria-label', `${n(b)} ${label}${tab === 'issues' && !sub && bucketF === b ? ', filtered — press to show all' : ' — show only these'}`);
    });
    $('mini').innerHTML = BUCKETS.map(([b, label]) => `<span title="${label}">${SEV[b]}${n(b)}</span>`).join('');
    $('ti').textContent = ks.length || '';
    // verdict: the one sentence a developer wants before launch — can this page ship?
    const sc = score(), v = $('verdict'), scanning = busy && !real.length;
    const [cls, title, small] = scanning ? ['scanning', 'Scanning this page…', `Accessibility, SEO, performance${PNAME ? ' and ' + PNAME : ''} checks`]
      : n('blocker') ? ['blocked', 'Not ready to launch', `${n('blocker')} blocker${n('blocker') > 1 ? 's' : ''} in ${places('blocker')} place${places('blocker') > 1 ? 's' : ''} — fix these first`]
      : n('fix') ? ['almost', 'Almost ready', `No blockers · ${n('fix')} thing${n('fix') > 1 ? 's' : ''} worth fixing`]
      : ['ready', 'No blockers found', n('polish') ? `${n('polish')} polish item${n('polish') > 1 ? 's' : ''} left` : 'Nothing flagged by the scan'];
    const notRun = CHECKS.filter(c => !c.ran() && (!c.ext || EXT)).length; // a clean scan isn't a clean site until the real-browser checks ran
    const sm = small + (busy && !scanning ? ' · still checking' : cls === 'ready' && notRun ? ` · ${notRun} checks not run yet` : '');
    v.className = 'verdict ' + cls;
    if ($('vt').textContent !== title) $('vt').textContent = title; if ($('vs').textContent !== sm) $('vs').textContent = sm;
    $('ringn').textContent = scanning ? '' : sc;
    $('ringv').style.strokeDashoffset = scanning ? '' : String(113.1 * (1 - sc / 100));
    v.querySelector('.ring').setAttribute('aria-label', scanning ? 'Scanning' : `Health score ${sc} of 100`);
    v.querySelector('.ring').title = scanning ? '' : `Health score ${sc} / 100 — starts at 100, each problem type takes points off, blockers most`;
    root.querySelector('.p').classList.toggle('insub', !!sub);
    ['overview', 'issues', 'tools', 'page'].forEach(x => $('t-' + x).setAttribute('aria-selected', String(x === tab && (!sub || (sub.type === 'kind' || sub.type === 'el' || sub.type === 'reader')))));
    $('scoretxt').textContent = scanning ? '' : `Score ${sc}`;
    $('url').textContent = location.host + location.pathname + (PNAME ? ' · ' + PNAME : '');
    proRows();
    $('chips').innerHTML = [[tools.zoom, '400%'], [tools.big, 'Large text'], [tools.spacing, 'Spacing'], [vision, 'Vision'], [media.motion, 'Reduced motion'], [media.dark, 'Dark'], [media.forced, 'Forced colors'], [media.print, 'Print'], [bp.active, bp.active + 'px'], [stress.active, 'Stress ' + stress.active]].filter(x => x[0]).map(x => `<span class="chip">${esc(x[1])}</span>`).join('');
  }

  function score(list = issues) {
    const kinds = {};
    list.forEach(i => { if (i.sev === 'info') return; const k = i.kind; (kinds[k] = kinds[k] || { sev: i.sev, n: 0 }).n++; if (i.sev === 'error') kinds[k].sev = 'error'; });
    let p = 0; // penalty points: a blocker type 7 (+0.8 per extra place, up to 8), anything else 2.5 (+0.3)
    Object.values(kinds).forEach(k => { p += (k.sev === 'error' ? 7 : 2.5) + Math.min(k.n - 1, 8) * (k.sev === 'error' ? 0.8 : 0.3); });
    return Math.round(100 * Math.exp(-p / 50)); // exponential: one blocker ≈ 87, and on a page with many problems every fix still moves the number
  }

  // ---- rows ----
  function kindRow(k, grouped) {
    const b = document.createElement('button'); b.className = 'nav'; b.dataset.kind = k.kind;
    b.innerHTML = `${grouped ? '' : SEV[k.b]}<span class="kt"><span></span><small></small></span><span class="n"></span>${I.chev}`;
    b.querySelector('.kt span').textContent = k.t;
    const one = k.occ.length === 1 && k.occ[0].msg.replace(/\.$/, '').toLowerCase() !== k.t.toLowerCase();
    b.querySelector('small').textContent = catLabel(k.cat) + (one ? ' · ' + k.occ[0].msg.replace(/\.$/, '') : '');
    b.querySelector('.n').textContent = k.occ.length;
    b.title = `${k.t} — ${k.occ.length} on this page`;
    b.onclick = () => openSub({ type: 'kind', kind: k.kind });
    return b;
  }
  const backBtn = () => `<button class="ic" data-back title="Back (Esc)" aria-label="Back">${I.back}</button>`;

  // ---- Overview: fix first + checks ----
  function renderOverview() {
    const pane = $('p-overview'), ks = kindsOf(issues), busy = !!$('busy').textContent, top = ks.filter(k => k.b !== 'polish').slice(0, 6);
    let h = firstRunCard();
    if (!ks.length) h += busy ? '<div class="sk"><i></i><i></i><i></i></div>' : '<div class="clean"><b>No problems found</b>Run the checks below, then do a quick keyboard and screen-reader pass.</div>';
    else if (!top.length) h += `<div class="clean"><b>No blockers</b>${ks.length} polish item${ks.length > 1 ? 's' : ''} left — design consistency and Webflow hygiene.</div>`;
    if (top.length) h += `<div class="grp"><div class="gh"><span>Fix first</span>${ks.length > top.length ? `<button class="link" data-go="issues">All ${ks.length} →</button>` : ''}</div><div class="gl" id="ov-top"></div></div>`;
    else if (ks.length) h += `<div class="grp polish"><div class="gh"><span>Polish</span><button class="link" data-go="issues">All →</button></div><div class="gl" id="ov-top"></div></div>`;
    if (ks.length && !busy) h += upsellLine('brand', 'Hand it over with your logo on the client report');
    h += `<div class="grp"><div class="gh"><span>Checks</span><button class="link" data-runall>Run all</button></div><div class="gl" id="ov-checks"></div></div>`;
    pane.innerHTML = h;
    (top.length ? top : ks.slice(0, 4)).forEach(k => $('ov-top') && $('ov-top').append(kindRow(k)));
    CHECKS.forEach(c => $('ov-checks').append(checkRow(c)));
  }

  // ---- Issues: search, priority filter, grouped by priority ----
  function renderIssues() {
    const box = $('groups'); box.replaceChildren();
    $('p-issues').style.setProperty('--barh', $('p-issues').querySelector('.bar').offsetHeight + 'px');
    if (showChanges && lastDiff) {
      const c = document.createElement('div'); c.className = 'chg';
      c.innerHTML = `<b>Since ${esc(ago(lastDiff.prev.at))} · score ${lastDiff.prev.score} → ${lastDiff.cur.score}</b>` + (lastDiff.fixed.map(f => `<span class="fx">✓ ${esc(f.t)} ${f.a} → ${f.b}</span>`).join('') + lastDiff.added.map(f => `<span class="nw">+ ${esc(f.t)} ${f.a} → ${f.b}</span>`).join('') || '<span>No changes</span>');
      box.append(c);
    }
    let ks = kindsOf(issues).filter(k => bucketF === 'all' || k.b === bucketF);
    if (query) { const q = query.toLowerCase(); ks = ks.filter(k => [k.t, k.kind, catLabel(k.cat), ...k.occ.map(i => i.msg + ' ' + (i.el ? selector(i.el) : ''))].join(' ').toLowerCase().includes(q)); }
    if (!ks.length) {
      const any = issues.some(i => i.sev !== 'info');
      box.insertAdjacentHTML('beforeend', any ? `<div class="empty"><b>Nothing matches</b><span>${query ? `No issue mentions “${esc(short(query, 30))}”` : 'No issues at this priority'}</span><button class="btn sm" id="clearf">Clear filters</button></div>`
        : '<div class="empty"><b>No problems found</b><span>Still worth a manual keyboard and screen-reader pass.</span></div>');
      if ($('clearf')) $('clearf').onclick = () => { query = ''; $('q').value = ''; bucketF = 'all'; renderIssues(); renderHeader(); $('q').focus(); };
    }
    BUCKETS.forEach(([b, label]) => {
      const list = ks.filter(k => k.b === b); if (!list.length) return;
      const g = document.createElement('div'); g.className = 'grp ' + b;
      const pl = list.reduce((n, k) => n + k.occ.length, 0);
      g.innerHTML = `<div class="gh">${SEV[b]}<span>${label}</span><span class="n">${list.length} type${list.length > 1 ? 's' : ''} · ${pl} place${pl > 1 ? 's' : ''}</span></div><div class="gl"></div>`;
      list.forEach(k => g.lastChild.append(kindRow(k, true)));
      box.append(g);
    });
    const il = ignoreList(); if (il) box.append(il);
  }

  // ---- one issue type: why, fix, where in Webflow, every occurrence ----
  function kindMd(kind) {
    const occ = issues.filter(i => i.kind === kind), g = guideFor(kind), out = [`### ${g ? g.t : occ[0].msg} ×${occ.length}`, location.href];
    if (g) { out.push(`Fix: ${g.fix}`); if (g.pl) out.push(`${g.plName}: ${g.pl}`); if (g.wcag) out.push(`Ref: ${g.wcag[0]} — ${g.wcag[1]}`); }
    occ.forEach(i => out.push(`- ${i.msg}${i.el ? `  \`${selector(i.el)}\`` : ''}`));
    return out.join('\n');
  }
  async function clip(t, msg) {
    try { await navigator.clipboard.writeText(t); }
    catch { const ta = document.createElement('textarea'); ta.value = t; root.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast(msg);
  }
  // Shift+J / Shift+K and the arrows in the detail header: walk the issue types in list order without going back (Linear)
  function visibleKinds() { // the Issues list as filtered now: prev / next walk the same list the user came from
    let ks = kindsOf(issues).filter(k => tab !== 'issues' || bucketF === 'all' || k.b === bucketF); // opened from Overview: walk everything
    if (query && tab === 'issues') { const q = query.toLowerCase(); ks = ks.filter(k => [k.t, k.kind, catLabel(k.cat), ...k.occ.map(i => i.msg + ' ' + (i.el ? selector(i.el) : ''))].join(' ').toLowerCase().includes(q)); }
    return ks;
  }
  function stepKind(d) {
    const ks = visibleKinds(), i = ks.findIndex(k => k.kind === sub.kind), n = ks[i + d];
    if (!n) { const more = kindsOf(issues).length - ks.length; toast(d > 0 ? 'That was the last one' + (more ? ' in this filter' : '') : 'This is the first one', more ? { label: `Show all ${more + ks.length}`, fn: () => { bucketF = 'all'; query = ''; $('q').value = ''; paint(true); } } : null); return; }
    sub = { type: 'kind', kind: n.kind }; kindMarks = true; paint(true);
    const b = $('d-' + (d > 0 ? 'next' : 'prev')), o = $('d-' + (d > 0 ? 'prev' : 'next'));
    (b && !b.disabled ? b : o && !o.disabled ? o : $('p-detail').querySelector('[data-back]')).focus();
  }
  let rechecking = null;
  const OWN = { kb: () => kbd.issues, pop: () => pop.issues, lk: () => links.issues, fm: () => forms.issues, seo: () => seo.issues, bp: () => bp.issues, ent: () => ent.issues, cov: () => cov.issues, stress: () => stress.issues, cn: () => consent.issues };
  async function recheck(kind) {
    if (blocked() || rechecking) return;
    const before = issues.filter(i => i.kind === kind).length, owner = CHECKS.find(c => OWN[c.id] && OWN[c.id]().some(i => i.kind === kind)); // found by a check: run that check, a rescan only repeats its old result
    rechecking = kind; renderPanel();
    try { if (owner) { await runCheck(owner); await run(); } else await run(); } finally { rechecking = null; }
    renderPanel();
    const after = issues.filter(i => i.kind === kind).length;
    if (!after) toast('Fixed — none of these left on the page');
    else if (after < before) toast(`${before - after} fixed, ${after} left`);
    else toast(`Still ${after}. Published the fix? Reload the page to scan the live version`, { label: 'Reload & scan', fn: () => $('reload').click() });
    const b = $('d-re') || $('d-nextfix'); if (b) b.focus();
  }
  // axe's colour-contrast message, as data: the ratio, the two colours, the target — instead of four lines of prose
  function occHtml(is) {
    const m = /contrast of ([\d.]+) \(foreground color: (#[0-9a-f]{3,8}), background color: (#[0-9a-f]{3,8}), font size: ([^,]+), font weight: ([^)]+)\)\. Expected contrast ratio of ([\d.:]+)/i.exec(is.msg);
    if (!m) return null;
    const sw = c => `<i class="swc" style="background:${c}" title="${c}"></i>`;
    return `<span class="cr"><b>${m[1]}:1</b>${sw(m[2])}${sw(m[3])}<em>needs ${esc(m[6])}</em><small>${esc(m[4].replace(/\s*\(.*\)/, ''))} · ${esc(m[5])}</small></span>`;
  }
  function renderKind(kind) {
    const pane = $('p-detail'), occ = issues.filter(i => i.kind === kind), g = guideFor(kind);
    const ks = visibleKinds(), at = ks.findIndex(k => k.kind === kind);
    if (!occ.length && axeBusy) { pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b>Checking…</b><small>Running WCAG checks again</small></div></div><div class="sk"><i></i><i></i><i></i></div>`; return; }
    if (!occ.length) {
      const nx = ks[0];
      const ign = ignore.some(x => x.k === kind && !x.s), bl = kindsOf(issues).filter(k => k.b === 'blocker').length;
      pane.innerHTML = `<div class="vh">${backBtn()}</div><div class="gone"><span class="ok-ic">${ign ? I.ban : I.check}</span><b>${ign ? 'Ignored on this site' : 'Fixed — none left on this page'}</b><span>${bl ? `${bl} blocker${bl > 1 ? 's' : ''} to go` : ks.length ? 'No blockers left' : 'Nothing left to fix'}</span>${nx ? `<button class="btn sm pri" id="d-nextfix">Next: ${esc(short(nx.t, 34))}</button>` : ''}</div>`;
      if (nx) $('d-nextfix').onclick = () => { sub = { type: 'kind', kind: nx.kind }; paint(true); };
      return;
    }
    const b = occ.reduce((m, i) => (ORDER[bucket(i)] < ORDER[m] ? bucket(i) : m), 'polish'), label = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[b];
    pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b></b><small><span class="sev ${b}">${SEV[b]}${label}</span><span class="tag"${occ[0].axe ? ` title="axe-core rule ${esc(kind)}"` : ''}>${esc(catLabel(occ[0].cat))}</span>${g && g.wcag ? `<span class="tag">WCAG ${esc(g.wcag[0].split(' ')[0])}</span>` : ''}</small></div>
        <div class="pn" role="group" aria-label="Issue types"><button class="ic sm" id="d-prev" title="Previous issue (Shift+K)" aria-label="Previous issue type"${at <= 0 ? ' disabled' : ''}>${I.up}</button><span>${at < 0 ? '–' : at + 1} / ${ks.length}</span><button class="ic sm" id="d-next" title="Next issue (Shift+J)" aria-label="Next issue type"${at < 0 || at >= ks.length - 1 ? ' disabled' : ''}>${I.down}</button></div></div>
      <div class="acts"><label class="tgl">Outline on page<button class="sw" id="d-show" aria-pressed="${kindMarks}" aria-label="Outline on page: these ${occ.length}"></button></label><button class="ic" id="d-copy" title="Copy as a ticket (Markdown)" aria-label="Copy as a ticket">${I.copy}</button><button class="btn sm" id="d-ign" title="Hide this issue on every page of ${esc(location.host)} — you can undo or restore it">${I.ban}Ignore</button><button class="btn sm" id="d-re" title="Check again after you change the page — keeps you on this issue"${rechecking === kind ? ' disabled' : ''}>${I.refresh}<span>${rechecking === kind ? 'Checking…' : 'Recheck'}</span></button></div>
      ${g ? `<div class="grp"><div class="gh"><span>How to fix</span>${g.wcag ? `<a class="ref link" href="${esc(g.wcag[1])}" target="_blank" rel="noopener">WCAG ${esc(g.wcag[0].split(' ')[0])} ↗</a>` : ''}</div><div class="gl gd"><p><b>Why it matters</b>${esc(g.why)}</p><p><b>Fix</b>${esc(g.fix)}</p>${g.pl ? `<div class="wf"><b>In ${esc(g.plName)}</b>${esc(g.pl)}</div>` : ''}</div></div>` : ''}
      <div class="grp"><div class="gh"><span>${occ.length === 1 ? 'Where' : occ.length + ' places'}</span><span class="n">${occ.some(i => i.el) ? 'hover to preview · click to show' : ''}</span></div><div class="gl" id="d-occ"></div></div>`;
    pane.querySelector('.vt b').textContent = g ? g.t : occ[0].msg;
    $('d-show').onclick = e => { e.preventDefault(); kindMarks = !kindMarks; e.currentTarget.setAttribute('aria-pressed', String(kindMarks)); renderMarkers(); };
    $('d-copy').onclick = () => clip(kindMd(kind), 'Copied — paste it into a ticket');
    $('d-re').onclick = () => recheck(kind);
    $('d-prev').onclick = () => stepKind(-1); $('d-next').onclick = () => stepKind(1);
    $('d-ign').onclick = () => { addIgnore({ k: kind }, `“${short(g ? g.t : kind, 40)}” ignored on ${location.host}`); back(); };
    const lim = expanded.has(kind) ? occ.length : 50, list = $('d-occ');
    occ.slice(0, lim).forEach(is => {
      const r = document.createElement('div'); r.className = 'oc';
      r.innerHTML = `<button class="nav${is.el ? '' : ' page'}"><span></span><small></small></button><span class="oa">${is.el ? `<button class="ic" data-a="sel" title="Copy selector" aria-label="Copy selector">${I.copy}</button>` : ''}<button class="ic" data-a="ign" title="Ignore this one" aria-label="Ignore this one">${I.ban}</button></span>`;
      const nb = r.querySelector('.nav');
      const oh = occHtml(is); if (oh) { nb.querySelector('span').outerHTML = oh; nb.title = is.msg; } else nb.querySelector('span').textContent = is.msg;
      nb.querySelector('small').textContent = is.el ? selector(is.el) : 'Whole page';
      if (is.el) { nb.onclick = () => focusIssue(is); nb.onmouseenter = nb.onfocus = () => preview(is.el); nb.onmouseleave = nb.onblur = () => preview(null); }
      r.querySelectorAll('[data-a]').forEach(x => (x.onclick = () => (x.dataset.a === 'sel' ? clip(selector(is.el), 'Selector copied') : addIgnore({ k: is.kind, s: where(is) }, 'Ignored on this site — restore it at the bottom of Issues'))));
      list.append(r);
    });
    if (occ.length > lim) { const m = document.createElement('button'); m.className = 'more'; m.textContent = `Show ${occ.length - lim} more`; m.onclick = () => { expanded.add(kind); renderKind(kind); }; list.append(m); }
  }
  function renderEl(el) { // picked with the inspector
    const pane = $('p-detail'), list = issues.filter(i => i.el === el && i.sev !== 'info');
    pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b></b><small>${list.length} issue${list.length === 1 ? '' : 's'} on this element</small></div></div><div class="grp"><div class="gl" id="e-list"></div></div>`;
    pane.querySelector('.vt b').textContent = selector(el);
    kindsOf(list).forEach(k => $('e-list').append(kindRow(k)));
    if (!list.length) $('e-list').innerHTML = '<p class="gone">Nothing here any more.</p>';
  }

  // ---- checks: one registry for the Checks tab and the Overview ----
  const CHECKS = [
    { id: 'kb', name: 'Keyboard', btn: 'kbrun', run: () => runKeyboard(), ran: () => kbd.ran, found: () => kbd.issues.length, ext: true },
    { id: 'pop', name: 'Menus & modals', btn: 'poprun', run: () => runPopups(), ran: () => pop.ran, found: () => pop.issues.length },
    { id: 'lk', name: 'Links', btn: 'lkrun', run: () => runLinks(), ran: () => links.ran, found: () => links.issues.length },
    { id: 'fm', name: 'Forms', btn: 'fmrun', run: () => runForms(), ran: () => forms.ran, found: () => forms.issues.length },
    { id: 'seo', name: 'SEO files', btn: 'seorun', run: () => runSeo(), ran: () => seo.ran, found: () => seo.issues.length },
    { id: 'bp', name: 'Breakpoints', btn: 'bprun', run: () => sweep(), ran: () => !!bp.results.length, found: () => bp.issues.length + bp.results.reduce((s, r) => s + r.errors, 0), ext: true, slow: true },
    { id: 'ent', name: 'Launch readiness', btn: 'entrun', run: () => runEnt(), ran: () => ent.ran, found: () => ent.issues.length },
    { id: 'cov', name: 'Unused code', btn: 'covrun', run: () => runCov(), ran: () => cov.ran, found: () => cov.issues.length, ext: true, slow: true },
    { id: 'stress', name: 'Content stress', btn: 'stressrun', run: () => runStress(), ran: () => stress.ran, found: () => stress.issues.length, ext: true, slow: true },
    { id: 'cn', name: 'Consent', btn: 'cnrun', run: () => runConsent(), ran: () => consent.ran, found: () => consent.issues.length, ext: true, slow: true },
  ];
  const running = new Set();
  const checkState = c => (running.has(c.id) ? ['run', 'Running…'] : !c.ran() ? ['idle', 'Not run'] : c.found() ? ['bad', c.found() + ' found'] : ['ok', 'Passed']);
  const blocked = () => { if (!running.size) return false; toast(`Wait until ${[...running].map(id => CHECKS.find(c => c.id === id).name).join(', ')} finishes`); return true; }; // checks change the page: one at a time, no simulations or rescans in between
  async function runCheck(c) {
    if (blocked()) return;
    if (c.ext && !EXT) { toast(c.name + ' needs the extension'); return; }
    if (stress.active) await stressWidth(stress.active); // back to the real content first
    running.add(c.id); renderChecks();
    try { await c.run(); } catch (e) { toast(c.name + ' failed: ' + e.message); }
    running.delete(c.id); renderChecks();
  }
  async function runAll() {
    const list = CHECKS.filter(c => !c.slow && (!c.ext || EXT));
    for (const c of list) await runCheck(c);
    toast('Checks done — the results are in Overview and Issues');
  }
  function checkRow(c) {
    const r = document.createElement('div'); r.className = 'ck';
    const [cls, txt] = checkState(c);
    r.innerHTML = `<span class="ckn"><span></span></span><span class="badge ${cls}">${txt}</span><button class="btn sm">${c.ran() ? 'Again' : 'Run'}</button>`;
    r.querySelector('.ckn span').textContent = c.name;
    const b = r.querySelector('button'); b.id = 'ov-run-' + c.id; b.disabled = running.has(c.id); b.onclick = () => runCheck(c);
    return r;
  }
  function renderChecks() {
    CHECKS.forEach(c => { const [cls, txt] = checkState(c), s = $('st-' + c.id); s.className = 'badge ' + cls; s.textContent = txt; $(c.btn).textContent = running.has(c.id) ? '…' : c.ran() ? 'Again' : 'Run'; });
    if (tab === 'overview' && !sub) renderPanel(); // through paint(): focus survives the re-render
  }

  // ---- ignore list ----
  function addIgnore(x, msg) { ignore.push(x); saveIgnore(); issues = unignored(issues); renderMarkers(); renderPanel(); toast(msg, { label: 'Undo', fn: () => { const n = ignore.indexOf(x); if (n >= 0) ignore.splice(n, 1); saveIgnore(); run(); } }); }
  function ignoreList() {
    if (!ignore.length) return null;
    const d = document.createElement('details'); d.className = 'ignl';
    d.innerHTML = `<summary>${ignore.length} ignored on ${esc(location.host)}</summary>`;
    ignore.forEach((x, n) => {
      const r = document.createElement('div'); r.className = 'row2';
      r.innerHTML = `<span>${esc((guideFor(x.k) || {}).t || x.k)}<small>${esc(x.s || 'every occurrence')}</small></span><button class="btn sm">Restore</button>`;
      r.querySelector('button').onclick = () => { ignore.splice(n, 1); saveIgnore(); run(); };
      d.append(r);
    });
    const all = document.createElement('button'); all.className = 'btn sm'; all.textContent = 'Restore all'; all.style.marginTop = '6px';
    all.onclick = () => { ignore = []; saveIgnore(); run(); };
    d.append(all);
    return d;
  }

  // ---- Page tab ----
  function renderPage() {
    const pane = $('p-page'), rows = pageAudit();
    let html = '', sec = '';
    rows.forEach(r => {
      if (r.sec !== sec) { html += (sec ? '</div></div>' : '') + `<div class="grp"><div class="gh"><span>${esc(r.sec)}</span></div><div class="gl">`; sec = r.sec; }
      html += `<div class="row"><span class="k2">${esc(r.k)}</span><span class="v"><span class="st ${r.st}"></span>${esc(r.v)}${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</span></div>`;
    });
    if (sec) html += '</div></div>';
    const outline = issues.filter(i => i.kind === 'outline');
    html += `<div class="grp"><div class="gh"><span>Heading outline</span><span class="n">${outline.length}</span><button class="eye" id="ol-eye" aria-pressed="${showOutline}" title="Outline the headings on the page" aria-label="Outline the headings on the page">${I.eye}</button></div><div class="gl"><div class="ol" id="ol"></div></div></div>`;
    if (!AXE) html += `<div class="grp"><div class="gh"><span>Contrast coverage</span></div><div class="gl"><div class="row"><span class="k2">Checked</span><span class="v">${stats.checked} text blocks<small>${stats.skipped} skipped: text over images or gradients — check those by eye</small></span></div></div></div>`;
    pane.innerHTML = html;
    outline.forEach(is => {
      const b = document.createElement('button');
      b.style.paddingLeft = 8 + (is.lvl - 1) * 12 + 'px';
      b.innerHTML = `<span>H${is.lvl}</span>`; b.append(is.msg);
      b.onclick = () => focusIssue(is); b.onmouseenter = () => preview(is.el); b.onmouseleave = () => preview(null);
      $('ol').append(b);
    });
    if (!outline.length) $('ol').innerHTML = '<p class="empty">No headings found.</p>';
    renderExtras(pane); renderDev(pane); renderEnt(pane);
    $('ol-eye').onclick = () => { showOutline = !showOutline; $('ol-eye').setAttribute('aria-pressed', String(showOutline)); renderMarkers(); };
  }

  // ---- navigation ----
  const PANES = ['overview', 'issues', 'tools', 'page', 'detail', 'reader'];
  const SUBVIEWS = {}; // extra full-height views (Pro, branding, history, shortcuts), filled in by their modules
  function paint(fresh) {
    const fa = root.activeElement, fid = fa && fa.id, fkind = fa && fa.dataset && fa.dataset.kind;
    const cur = sub ? (sub.type === 'reader' ? 'reader' : 'detail') : tab, pane = $('p-' + cur), y = fresh ? 0 : pane.scrollTop;
    PANES.forEach(x => ($('p-' + x).hidden = x !== cur));
    if (cur !== 'reader' && voOn) voStop();
    ['overview', 'issues', 'tools', 'page'].forEach(x => $('t-' + x).setAttribute('aria-selected', String(x === tab)));
    if (cur === 'overview') renderOverview();
    else if (cur === 'issues') renderIssues();
    else if (cur === 'page') renderPage();
    else if (cur === 'detail') (SUBVIEWS[sub.type] ? SUBVIEWS[sub.type]($('p-detail')) : sub.type === 'kind' ? renderKind(sub.kind) : renderEl(sub.el));
    else if (cur === 'reader' && fresh) renderReader();
    pane.scrollTop = y;
    renderHeader(); renderMarkers();
    const lost = fa && (!fa.isConnected || fa.closest('[hidden]') || !fa.getClientRects().length);
    if (lost || (fresh && fa === root.querySelector('.p'))) { // the focused control was re-rendered or hidden: keep the keyboard user in place
      const p2 = $('p-' + cur), f = (fid && $(fid) && !$(fid).closest('[hidden]') && $(fid)) || (fkind && !fresh && p2.querySelector(`[data-kind="${CSS.escape(fkind)}"]`))
        || (sub ? p2.querySelector('[data-back]') : (cameFrom && p2.querySelector(`[data-kind="${CSS.escape(cameFrom)}"]`)) || $('t-' + tab));
      if (f) f.focus({ preventScroll: !sub && !cameFrom }); }
    cameFrom = null;
  }
  function setTab(t) { tab = t; sub = null; stack = []; pinEl = null; preview(null); paint(true); }
  function openSub(s) { if (sub) stack.push(sub); sub = s; kindMarks = true; paint(true); }
  let cameFrom = null; // Back returns focus to the row you opened
  function back() { if (sub && sub.type === 'kind') cameFrom = sub.kind; sub = stack.pop() || null; if (!sub || sub.type !== 'el') { pinEl = null; preview(null); } paint(true); }
  function renderPanel() { paint(false); }

  // ---- inspector: point at the page, see what's wrong with that element ----
  let inspecting = false;
  const INSPECT_ID = '__qa-overlay-inspect';
  function issuesOn(t) { // the element itself or its closest flagged ancestor
    for (let e = t; e && e !== document.documentElement; e = e.parentElement) { const l = issues.filter(i => i.el === e && i.sev !== 'info'); if (l.length) return { el: e, list: l }; }
    return { el: t, list: [] };
  }
  const ours = e => e.composedPath().includes(host);
  function onInspectMove(e) {
    const t = e.composedPath()[0], h = $('hov');
    if (ours(e) || !(t instanceof Element)) { h.hidden = true; return; }
    const { el, list } = issuesOn(t), r = el.getBoundingClientRect(), ks = kindsOf(list);
    h.hidden = false; h.className = 'hov' + (list.length ? ' has' : '') + (r.top < 34 ? ' low' : '');
    h.style.cssText = `left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px`;
    h.querySelector('span').textContent = list.length ? `${ks[0].t}${ks.length > 1 ? ` +${ks.length - 1} more` : ''} — click for details` : `${selector(el)} · no issues`;
  }
  function onInspectClick(e) {
    if (ours(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    const { el, list } = issuesOn(e.composedPath()[0]);
    setInspect(false);
    if (!list.length) { toast('No issues on ' + selector(el)); return; }
    pinEl = el; preview(null);
    const ks = kindsOf(list);
    openSub(ks.length === 1 ? { type: 'kind', kind: ks[0].kind } : { type: 'el', el });
  }
  const BLOCK = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'];
  function setInspect(on) {
    if (on === inspecting) return;
    inspecting = on; $('insp').setAttribute('aria-pressed', String(on));
    if (on) {
      addEventListener('mousemove', onInspectMove, true); BLOCK.forEach(t => addEventListener(t, onInspectClick, true));
      const st = document.createElement('style'); st.id = INSPECT_ID; st.textContent = 'html *{cursor:crosshair!important}'; document.head.append(st);
      toast('Point at the page — click an element to see its issues. Esc to stop');
    } else {
      removeEventListener('mousemove', onInspectMove, true); BLOCK.forEach(t => removeEventListener(t, onInspectClick, true));
      const st = document.getElementById(INSPECT_ID); if (st) st.remove();
      $('hov').hidden = true;
    }
  }

  function report() {
    const real = issues.filter(i => i.sev !== 'info');
    const ks = kindsOf(real), nb = b => ks.filter(k => k.b === b), pl = l => l.reduce((n, k) => n + k.occ.length, 0), ig = ignore.length;
    const verdict = nb('blocker').length ? 'Not ready to launch' : nb('fix').length ? 'Almost ready' : 'No blockers found';
    const lines = [`QA report: ${location.href}`, `${new Date().toISOString().slice(0, 10)} · ${verdict} · health ${score()}/100${AXE ? ' · WCAG 2.2 A/AA via axe-core' : ''}`,
      `Blockers: ${nb('blocker').length} (${pl(nb('blocker'))} places) · Should fix: ${nb('fix').length} (${pl(nb('fix'))}) · Polish: ${nb('polish').length} (${pl(nb('polish'))})`, ...(ig ? [`Ignored on this site by the reviewer: ${ig}`] : []), ''];
    CATS.forEach(([cat, label]) => {
      const list = real.filter(i => i.cat === cat);
      if (!list.length) return;
      lines.push(`## ${label} (${list.length})`, '');
      [...new Set(list.map(i => i.kind))].forEach(kind => {
        const occ = list.filter(i => i.kind === kind), g = guideFor(kind);
        lines.push(`### ${g ? g.t : occ[0].msg} ×${occ.length}${occ[0].axe ? ` (axe: ${kind})` : ''}`);
        if (g) { lines.push(`Fix: ${g.fix}`); if (g.pl) lines.push(`${g.plName}: ${g.pl}`); if (g.wcag) lines.push(`Ref: ${g.wcag[0]} — ${g.wcag[1]}`); }
        occ.forEach(i => lines.push(`- [${i.sev}] ${i.msg}${i.el ? `  \`${selector(i.el)}\`` : ''}`));
        lines.push('');
      });
    });
    return lines.join('\n');
  }

  function toast(t, act) { // act: { label, fn } adds one button and keeps the toast up longer
    const el = $('toast'); el.replaceChildren(t);
    if (act) { const b = document.createElement('button'); b.className = 'tact'; b.textContent = act.label; b.onclick = () => { el.classList.remove('on', 'act'); el.inert = true; act.fn(); }; el.append(b); }
    el.classList.toggle('act', !!act); el.classList.add('on'); el.inert = !act; clearTimeout(toast.t);
    toast.t = setTimeout(() => { if (el.contains(root.activeElement)) root.querySelector('.p').focus(); el.classList.remove('on', 'act'); el.inert = true; }, act ? 7000 : 2600);
  }

  async function copy() {
    markHanded(); const t = report();
    try { await navigator.clipboard.writeText(t); }
    catch { const ta = document.createElement('textarea'); ta.value = t; root.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast('Report copied — paste it into a ticket or an AI assistant');
  }

  let axeBusy = false, axeLast = [], axeP = Promise.resolve();
  // a quick rescan while axe still runs keeps the last axe results (else axe kinds would vanish and Recheck would report them fixed);
  // run() resolves only when the axe pass in flight is done, so callers like Recheck see the whole picture
  const run = async () => {
    const withAxe = AXE && !axeBusy;
    if (withAxe) { axeBusy = true; $('busy').textContent = 'Running WCAG 2.2 checks (axe)…'; } // set before the first paint so groups auto-open with axe results
    await cssLoad; await ignLoad; // both cached after the first run
    issues = unignored(scan().concat(kbd.issues, links.issues, pop.issues, forms.issues, seo.issues, bp.issues, stress.issues, consent.issues, ent.issues, cov.issues).filter(i => !i.el || i.el.isConnected).concat(perfIssues()))
      .concat(unignored(axeLast.filter(i => !i.el || i.el.isConnected))); renderMarkers(); renderPanel(); if (showTabs) renderTabs();
    if (!withAxe) return axeP;
    axeP = (async () => {
      try {
        let a = await runAxe();
        if (motionTest) a = a.concat((await motionSample()).filter(m => !issues.some(i => i.kind === 'motion-ignored' && i.el && (i.el === m.el || m.el.contains(i.el)))));
        const old = new Set(axeLast); axeLast = a;
        if (host.isConnected) { issues = issues.filter(i => !old.has(i)).concat(unignored(a)); if (media.forced) issues = issues.filter(i => !/contrast/.test(i.kind)); renderMarkers(); } // forced colors: the user's system palette decides, page contrast isn't meaningful
      } catch (e) { toast('WCAG checks (axe) failed: ' + e.message); }
      axeBusy = false; $('busy').textContent = ''; if (host.isConnected) { renderPanel(); compareAndSave(); }
    })();
    return axeP;
  };

