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
  };
  const proPill = '<span class="pro">Pro</span>';
  // severity: a shape and a colour, so colour is never the only signal (WCAG 1.4.1)
  const SEV = {
    blocker: '<svg class="sv sv-blocker" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6 15 14H1z" fill="currentColor"/><path d="M8 6v3.6" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".95" fill="var(--bg)"/></svg>',
    fix: '<svg class="sv sv-fix" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" fill="currentColor"/></svg>',
    polish: '<svg class="sv sv-polish" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  };
  root.innerHTML = `<style>
:host{all:initial;
  --bg:#fff;--bg2:#f7f7f8;--hv:#f1f1f3;--ln:#e4e4e7;--ln2:#d4d4d8;--ctl:#8e8e96;--tx:#18181b;--tx2:#3f3f46;--mu:#52525b;--mu2:#6b6b74;
  --ac:#4f46e5;--ac-bg:#eef0fe;--er:#c4271f;--er-bg:#fdedec;--wa:#9a5800;--wa-bg:#fef4e2;--po:#1d64c8;--po-bg:#ebf2fd;--ok:#16733a;--ok-bg:#e8f5ec;
  --ring:#4f46e5;--e1:cubic-bezier(.2,0,0,1);--sh:0 0 0 1px rgb(0 0 0 / .06),0 2px 4px rgb(0 0 0 / .04),0 12px 40px rgb(0 0 0 / .14);
  --f:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
@media (prefers-color-scheme:dark){:host{
  --bg:#111113;--bg2:#1a1a1e;--hv:#232328;--ln:#2a2a30;--ln2:#3a3a42;--ctl:#6e6e78;--tx:#ededef;--tx2:#d4d4d8;--mu:#a1a1aa;--mu2:#8a8a93;
  --ac:#8b87ff;--ac-bg:#24224a;--er:#ff6b63;--er-bg:#2a1514;--wa:#f2b23e;--wa-bg:#2a2110;--po:#5ea1ff;--po-bg:#122036;--ok:#46c27f;--ok-bg:#10241a;
  --ring:#8b87ff;--sh:0 0 0 1px rgb(255 255 255 / .08),0 12px 40px rgb(0 0 0 / .5)}}
*{box-sizing:border-box;margin:0}
:host,*,*::before,*::after{forced-color-adjust:none} /* Tests → Forced colors must change the page, not the overlay */
svg{display:block;flex:none}
/* ---------- on the page ---------- */
.layer,.tl{position:absolute;top:0;left:0;pointer-events:none}
.m{position:absolute;border:1.5px solid var(--c);border-radius:3px;background:color-mix(in srgb,var(--c) 6%,transparent)}
.m.mk-blocker{--c:#e5484d}.m.mk-fix{--c:#e8930c}.m.mk-polish{--c:#3b82f6}.m.info{--c:#4f46e5;border-style:dashed;border-width:1px;background:none}
.m.flash{animation:flash 1.4s cubic-bezier(.2,.8,.2,1)}
@keyframes flash{0%,40%{box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 30%,transparent)}100%{box-shadow:0 0 0 0 transparent}}
.t{display:none}
.spot{position:absolute;border-radius:5px;pointer-events:none;box-shadow:0 0 0 2px var(--ring),0 0 0 6px color-mix(in srgb,var(--ring) 22%,transparent);transition:left .18s,top .18s,width .18s,height .18s,box-shadow .18s}
.spot.dim{box-shadow:0 0 0 2px var(--ring),0 0 0 100vmax rgb(10 10 20 / .28)}
.spot[hidden],.hov[hidden]{display:none}
.hov{position:absolute;pointer-events:none;border:1.5px solid var(--ring);border-radius:3px;background:color-mix(in srgb,var(--ring) 8%,transparent)}
.hov.has{border-color:#e5484d;background:rgb(229 72 77 / .08)}
.hov span{zoom:var(--z,1);position:absolute;left:-1.5px;bottom:calc(100% + 6px);max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:500 12px/1 var(--f);padding:6px 8px;border-radius:6px;background:#18181b;color:#fff;box-shadow:0 4px 14px rgb(0 0 0 / .2)}
.hov.low span{bottom:auto;top:calc(100% + 6px)}
.tl span{position:absolute;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#5b5bd6;color:#fff;font:600 10.5px/18px var(--f);text-align:center;box-shadow:0 0 0 2px #fff;transform:translate(-40%,-40%)}
.tl span.bad{background:#e5484d}
/* ---------- panel ---------- */
.p{zoom:var(--z,1);position:fixed;top:12px;right:12px;width:min(var(--pw,400px),calc((100vw - 24px * var(--z,1)) / var(--z,1)));height:min(740px,calc((100vh - 24px * var(--z,1)) / var(--z,1)));display:flex;flex-direction:column;
  background:var(--bg);color:var(--tx);border-radius:12px;box-shadow:var(--sh);font:13px/1.45 var(--f);letter-spacing:-.006em;-webkit-font-smoothing:antialiased;pointer-events:auto;overflow:hidden;overflow-wrap:anywhere;animation:enter .22s cubic-bezier(.2,.8,.2,1)}
.p.left{right:auto;left:12px}
@keyframes enter{from{opacity:0;transform:translateY(-4px) scale(.995)}}
.p.min{height:auto}.p.min .body{display:none}
button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0;text-align:left}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--ring);outline-offset:-2px;border-radius:6px}
.btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:6px;border:1px solid var(--ln2);background:var(--bg);font-weight:500;font-size:12.5px;white-space:nowrap;transition:background .12s,border-color .12s}
.btn:hover{background:var(--hv)}
.btn:disabled{opacity:.5;cursor:default}
.btn.pri{background:var(--tx);border-color:var(--tx);color:var(--bg)}
.btn.pri:hover{opacity:.88}
a.btn{text-decoration:none}
.btn.sm{height:24px;padding:0 8px;font-size:12px}
.ic{width:28px;height:28px;display:grid;place-items:center;border-radius:6px;color:var(--mu)}
.ic:hover{background:var(--hv);color:var(--tx)}
.ic[aria-pressed=true]{background:var(--ac-bg);color:var(--ac)}
.link{color:var(--ac);font-size:12px;font-weight:500;text-decoration:none}
.link:hover{text-decoration:underline}
/* header */
.hd{display:flex;align-items:center;gap:8px;padding:8px 6px 8px 12px;border-bottom:1px solid var(--ln)}
.logo{width:20px;height:20px;border-radius:6px;background:var(--tx);color:var(--bg);display:grid;place-items:center;flex:none}
.ttl{flex:1;min-width:0;line-height:1.2}
.ttl b{font-weight:600;font-size:13px}
.ttl small{display:block;font-size:11.5px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini{display:none;gap:8px;font-size:12px;color:var(--mu);font-variant-numeric:tabular-nums}
.p.min .mini{display:flex}
.mini i,.dot{display:inline-block;width:7px;height:7px;border-radius:50%;flex:none}
.mini span{display:inline-flex;align-items:center;gap:4px}
.b-blocker{background:var(--er)}.b-fix{background:var(--wa)}.b-polish{background:var(--po)}
.sv-blocker{color:var(--er)}.sv-fix{color:var(--wa)}.sv-polish{color:var(--po)}
.sv{flex:none;display:block}
.nav>svg.sv-blocker,.gh>svg.sv-blocker{color:var(--er)}.nav>svg.sv-fix,.gh>svg.sv-fix{color:var(--wa)}.nav>svg.sv-polish,.gh>svg.sv-polish{color:var(--po)}
.fr .sv,.sev .sv{display:inline-block;vertical-align:-1px;margin-right:3px}
.chips{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}
.chip{font-size:11px;font-weight:500;padding:2px 6px;border-radius:4px;background:var(--ac-bg);color:var(--ac)}
.body{display:flex;flex-direction:column;min-height:0;flex:1}
/* summary */
.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:12px 12px 0}
.stat{display:grid;gap:1px;padding:8px 10px;border-radius:8px;border:1px solid var(--ln);transition:background .12s,border-color .12s}
.stat:hover{background:var(--bg2)}
.stat[aria-pressed=true]{border-color:var(--ring);box-shadow:0 0 0 1px var(--ring)}
.stat b{font-size:20px;font-weight:600;letter-spacing:-.02em;line-height:1.15;font-variant-numeric:tabular-nums}
.stat span{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mu)}
.status{display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;min-height:30px;padding:6px 14px;font-size:12px;color:var(--mu)}
.busy{display:inline-flex;align-items:center;gap:6px;color:var(--tx2)}
.busy:empty{display:none}
.busy::before{content:"";width:11px;height:11px;border-radius:50%;border:1.5px solid var(--ln2);border-top-color:var(--ac);animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.delta{color:var(--mu)}.delta b{color:var(--ok);font-weight:600}.delta:hover{color:var(--tx)}
#scoretxt{margin-left:auto;font-variant-numeric:tabular-nums}
/* tabs */
.tabs{position:relative;z-index:3;display:flex;gap:18px;padding:0 14px;border-bottom:1px solid var(--ln);background:var(--bg);box-shadow:0 2px 0 var(--bg)} /* covers a subpixel bleed of scrolled rows */
.tab{padding:7px 0 8px;color:var(--mu);font-weight:500;box-shadow:inset 0 -1.5px 0 transparent;border-radius:0}
.tab:hover{color:var(--tx)}
.tab[aria-selected=true]{color:var(--tx);box-shadow:inset 0 -1.5px 0 var(--tx)}
.tab span{color:var(--mu2);margin-left:4px;font-variant-numeric:tabular-nums}
.pane{overflow:auto;min-height:0;flex:1;padding:0 6px 14px;scrollbar-width:thin;scrollbar-color:var(--ln2) transparent}
.pane[hidden]{display:none}
.sh{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 8px 4px;font-size:12px;font-weight:600;color:var(--mu)}
.sh .n{font-weight:400;color:var(--mu2);font-variant-numeric:tabular-nums}
.note{padding:4px 8px;color:var(--mu);font-size:12.5px}
/* rows */
.nav{display:flex;align-items:center;gap:10px;width:100%;padding:7px 8px;border-radius:7px;transition:background .1s}
.nav:hover,.nav:focus-visible{background:var(--hv)}
.nav:focus-visible{outline-offset:-2px}
.kt{flex:1;min-width:0;display:grid}
.kt span{font-weight:500;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kt small{font-size:11.5px;color:var(--mu2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.n{font-size:12px;color:var(--mu);font-variant-numeric:tabular-nums}
.nav>svg{color:var(--mu2)}
/* issues toolbar */
.bar{display:grid;gap:6px;padding:10px 6px 6px;position:sticky;top:0;background:var(--bg);z-index:2}
#groups .gh{top:var(--barh,74px)} /* group headers stick under the search bar */
.search{position:relative}
.search svg{position:absolute;left:9px;top:8px;color:var(--mu2)}
.search input{width:100%;height:30px;padding:0 28px 0 28px;border-radius:7px;border:1px solid var(--ctl);background:var(--bg);color:var(--tx);font:inherit;font-size:12.5px}
.search input::placeholder{color:var(--mu2)}
.search kbd{position:absolute;right:8px;top:7px;font:11px var(--mono);color:var(--mu2);border:1px solid var(--ln2);border-radius:4px;padding:0 4px}
.row-b{display:flex;align-items:center;justify-content:space-between;gap:8px}
.seg{display:flex;gap:2px}
.seg button{font-size:12px;padding:3px 8px;border-radius:5px;color:var(--mu);font-weight:500}
.seg button:hover{color:var(--tx)}
.seg button[aria-pressed=true]{background:var(--hv);color:var(--tx)}
.tgl{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--mu);cursor:pointer}
.sw{position:relative;width:26px;height:16px;border-radius:99px;background:var(--ln2);flex:none;transition:background .15s}
.sw::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / .25);transition:transform .15s}
.sw[aria-pressed=true]{background:var(--ac)}
.sw[aria-pressed=true]::after{transform:translateX(10px)}
.sw.ext-only{opacity:.4}
/* detail */
.vh{display:flex;align-items:flex-start;gap:6px;padding:10px 4px 8px}
.vt{flex:1;min-width:0;padding-top:4px}
.vt b{display:block;font-size:14px;font-weight:600;letter-spacing:-.01em;line-height:1.3}
.vt small{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:3px;font-size:12px;color:var(--mu)}
.sev{display:inline-flex;align-items:center;gap:5px;font-weight:500}
.sev.blocker{color:var(--er)}.sev.fix{color:var(--wa)}.sev.polish{color:var(--mu)}
.acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:0 8px 10px}
.acts .tgl{margin-right:auto}
.gd{display:grid;font-size:12.5px;color:var(--tx2)}
.gd b{display:block;font-size:11.5px;font-weight:600;color:var(--mu);margin-bottom:1px}
.gd .wf{background:var(--ac-bg);color:var(--tx)}
.gd .wf b{color:var(--ac)}
.gd .ref{display:inline-flex;gap:4px;color:var(--ac);font-weight:500;text-decoration:none;font-size:12px}
.gd .ref:hover{text-decoration:underline}
.oc{display:flex;align-items:center;border-radius:7px}
.gl>.oc .nav{padding:8px 12px}
.oc:hover,.oc:focus-within{background:var(--hv)}
.oc .nav{display:grid;gap:1px;flex:1;min-width:0}
.oc .nav:hover,.oc .nav:focus-visible{background:none}
.oc .nav span{color:var(--tx2);font-size:12.5px}
.oc .nav small{font:11px/1.4 var(--mono);color:var(--mu2)}
.oc .nav.page{cursor:default}
.oa{display:flex;gap:2px;padding-right:4px;opacity:0}
.oc:hover .oa,.oc:focus-within .oa{opacity:1}
.oa .ic{width:24px;height:24px}
.more{display:block;padding:6px 8px;color:var(--mu);font-size:12px;font-weight:500}
.more:hover{color:var(--tx)}
.gone{padding:24px 8px;text-align:center;color:var(--mu)}
.gone b{display:block;color:var(--ok);font-size:14px;margin-bottom:2px}
/* groups: a card per group, tinted header, divided rows */
.grp{margin:8px 6px 12px;border:1px solid var(--ln);border-radius:10px;overflow:clip;background:var(--bg)}
.gh{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;min-height:34px;padding:7px 12px;background:var(--bg2);border-bottom:1px solid var(--ln);font-size:12px;font-weight:600;color:var(--tx2)}
.gh .n{margin-left:auto;font-weight:500;color:var(--mu);font-variant-numeric:tabular-nums}
.gh .link,.gh .eye{margin-left:auto}
.gh .n+.eye{margin-left:4px}
.gh .n+.link{margin-left:8px}
.grp.blocker{border-color:color-mix(in srgb,var(--er) 28%,var(--ln))}.grp.blocker .gh{background:var(--er-bg);color:var(--er);border-color:color-mix(in srgb,var(--er) 18%,var(--ln))}
.grp.fix{border-color:color-mix(in srgb,var(--wa) 28%,var(--ln))}.grp.fix .gh{background:var(--wa-bg);color:var(--wa);border-color:color-mix(in srgb,var(--wa) 18%,var(--ln))}
.grp.polish .gh{background:var(--po-bg);color:var(--tx2)}
.grp.blocker .gh .n,.grp.fix .gh .n{color:inherit;opacity:.8}
.gl>*+*{border-top:1px solid var(--ln)}
.gl .nav,.gl .ck,.gl .opt,.gl .row,.gl .oc{border-radius:0}
.gl>.nav,.gl>.opt,.gl>.row{padding:9px 12px}
.gl .nav:focus-visible{outline-offset:-2px;border-radius:0}
.gl .more{padding:8px 12px}
.it2>.ck{padding:9px 12px}
.it2>.res{padding:0 12px 9px}
.it2>.opt{padding:4px 12px 9px 24px}
.it2>.opt:hover{background:none}
.gd>*{padding:10px 12px}
.gd>.wf{border-radius:0}
/* checks */
.ck{display:flex;align-items:center;gap:10px;padding:8px 8px;border-radius:7px}
.ck:hover{background:var(--bg2)}
.ckn{flex:1;min-width:0;display:grid}
.ckn span{font-weight:500}
.ckn small{font-size:11.5px;color:var(--mu)}
.badge{font-size:11.5px;font-weight:500;padding:1px 7px;border-radius:99px;white-space:nowrap;font-variant-numeric:tabular-nums}
.badge.idle{background:var(--hv);color:var(--mu)}.badge.run{background:var(--ac-bg);color:var(--ac)}.badge.ok{background:var(--ok-bg);color:var(--ok)}.badge.bad{background:var(--er-bg);color:var(--er)}.badge.on{background:var(--ac-bg);color:var(--ac)}
.res{padding:0 8px 6px;font-size:12px;color:var(--mu)}
.res:empty{display:none}
.opt{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 8px;border-radius:7px;cursor:pointer}
.opt:hover{background:var(--bg2)}
.opt span{display:grid;font-weight:500}
.opt small{font-size:11.5px;color:var(--mu);font-weight:400}
.opt.sub{padding-left:20px}
.vis{display:flex;flex-wrap:wrap;gap:4px;padding:10px 12px}
.gl>.shnote:empty+*{border-top:0}
.vis button{font-size:12px;padding:3px 8px;border-radius:5px;border:1px solid var(--ln2);color:var(--mu)}
.vis button[aria-pressed=true]{background:var(--tx);border-color:var(--tx);color:var(--bg)}
.bp{display:grid;gap:2px;padding:0 0 6px}
.bp button{display:grid;grid-template-columns:42px 1fr auto;gap:8px;align-items:center;padding:6px 12px 6px 24px;border-radius:0}
.bp button:hover{background:var(--hv)}
.bp button[aria-pressed=true]{background:var(--ac-bg)}
.bp b{font-weight:600;font-variant-numeric:tabular-nums}
.bp small{color:var(--mu);font-size:12px}
.bp em{font-style:normal;font-size:12px;font-variant-numeric:tabular-nums}
.bp em .e{color:var(--er)}.bp em .w{color:var(--wa)}
/* overview */
.sk{display:grid;gap:8px;padding:10px 8px}
.sk i{display:block;height:12px;border-radius:4px;background:linear-gradient(90deg,var(--hv),var(--bg2),var(--hv));background-size:200% 100%;animation:sk 1.2s ease-in-out infinite}
.sk i:nth-child(2){width:80%}.sk i:nth-child(3){width:60%}
@keyframes sk{to{background-position:-200% 0}}
.clean{margin:8px;padding:16px;border-radius:10px;background:var(--ok-bg);color:var(--tx2);font-size:12.5px}
.clean b{display:block;color:var(--ok);font-size:14px;margin-bottom:2px}
.empty{color:var(--mu);padding:28px 10px;text-align:center}
.empty b{display:block;color:var(--tx);font-size:14px;font-weight:600;margin-bottom:4px}
.chg{margin:6px 8px;padding:10px 12px;border-radius:8px;background:var(--bg2);border:1px solid var(--ln);font-size:12.5px;display:grid;gap:3px}
.chg b{font-size:12px;font-weight:600;color:var(--mu)}
.chg .fx{color:var(--ok)}.chg .nw{color:var(--er)}
.ignl{margin:12px 8px 0;color:var(--mu);font-size:12px}
.ignl summary{cursor:pointer;padding:4px 0}
.ignl .row2{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--ln)}
.ignl .row2 span{color:var(--tx2)}.ignl .row2 small{display:block;font:11px var(--mono);color:var(--mu2)}
/* page tab */
.sec{display:flex;justify-content:space-between;align-items:center;padding:14px 8px 4px;font-size:12px;font-weight:600;color:var(--mu)}
.row{display:grid;grid-template-columns:108px minmax(0,1fr);gap:10px;padding:6px 8px;border-radius:6px;font-size:12.5px}
.gl>.shw,.gl>.shnote{padding:10px 12px}
.gl>.ol{padding:4px 4px}
.row:hover{background:var(--bg2)}
.row .k2{color:var(--mu)}
.row .v small{display:block;color:var(--mu2);font-size:11.5px;margin-top:1px}
.st{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:var(--po);vertical-align:0}
.st.ok{background:var(--ok)}.st.warn{background:var(--wa)}.st.bad{background:var(--er)}.st.info{background:var(--ac)}
.ol{padding:2px 0 8px}
.ol button{display:block;width:100%;border-radius:5px;padding:4px 8px;font-size:12.5px}
.ol button:hover{background:var(--hv)}
.ol button span{font:500 11px var(--mono);color:var(--mu2);margin-right:7px}
.lnk{display:block;padding:2px 0;color:var(--ac);font-size:12px;font-weight:500}
.lnk:hover{text-decoration:underline}
.eye{width:22px;height:22px;display:grid;place-items:center;border-radius:5px;color:var(--mu2)}
.eye:hover{background:var(--hv);color:var(--tx)}
.eye[aria-pressed=true]{color:var(--ac)}
.shnote{color:var(--mu);font-size:12px;padding:2px 8px}.shnote:empty{display:none}
.shw{padding:8px}
.shl{font-size:12px;font-weight:500;color:var(--mu);margin-bottom:6px}
.slk{border-left:3px solid #d0d0d0;background:#fff;color:#1d1c1d;padding:4px 10px;display:grid;gap:2px}
.slk .s1{font-size:12px}.slk .s2{color:#1264a3;font-weight:700;font-size:14px}.slk .s3{font-size:13px;color:#454245;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.slk img{max-width:100%;max-height:150px;border-radius:6px;margin-top:6px;object-fit:cover}
.lin{background:#fff;color:#000000e6;border-radius:8px;overflow:hidden;border:1px solid #e0dfdc}.lin img{display:block;width:100%;aspect-ratio:1.91;object-fit:cover;background:#eee}.lin .l2{padding:8px 12px}.lin .l3{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px}.lin .l4{color:#00000099;font-size:12px}
.tg{background:#2b5278;color:#fff;border-radius:12px;padding:8px 10px 8px 14px;position:relative;display:grid;gap:2px}.tg::before{content:"";position:absolute;left:6px;top:8px;bottom:8px;width:2px;border-radius:2px;background:#6ab3f3}.tg .t1{color:#6ab3f3;font-size:13px}.tg .t2{font-size:13px}.tg .t3{font-size:13px;opacity:.9;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.tg img{width:100%;border-radius:8px;margin-top:6px;max-height:180px;object-fit:cover}
/* reader */
.rsum{font-size:12px;color:var(--mu);padding:4px 8px 8px}
.rsum .bad{color:var(--er)}.rsum .wn{color:var(--wa)}
.rf{display:flex;flex-wrap:wrap;gap:2px;padding:0 6px 8px}
.rf button{font-size:12px;padding:3px 8px;border-radius:5px;color:var(--mu);font-weight:500}
.rf button[aria-pressed=true]{background:var(--hv);color:var(--tx)}
.rd{display:grid;grid-template-columns:86px minmax(0,1fr);gap:8px;width:100%;border-radius:6px;padding:5px 8px;align-items:baseline}
.rd:hover{background:var(--hv)}
.rd .role{font-size:11.5px;color:var(--mu2)}
.rd.lm .role,.rd.hd2 .role{color:var(--ac);font-weight:500}
.rd .lbl{font-size:12.5px}
.rd .lbl small{display:block;color:var(--mu2);font:11px var(--mono)}
.rd.flag .lbl{color:var(--er)}
.rd.lm{margin-top:6px;background:var(--bg2)}
.rd[aria-current]{background:var(--hv);box-shadow:inset 2px 0 0 var(--ac)}
.vo{display:flex;align-items:center;gap:6px;padding:4px 8px 8px}.vo #vo-now{margin-left:auto;font-size:12px;color:var(--mu2)}
/* footer */
.ft{display:flex;gap:6px;padding:10px 12px;border-top:1px solid var(--ln)}
.ft .sp{flex:1}
.toast{zoom:var(--z,1);position:fixed;bottom:16px;right:16px;max-width:min(360px,calc((100vw - 32px * var(--z,1)) / var(--z,1)));background:#18181b;color:#fff;font:500 12.5px/1.4 var(--f);padding:9px 12px;border-radius:8px;box-shadow:0 8px 24px rgb(0 0 0 / .22);pointer-events:none;opacity:0;transform:translateY(4px);transition:opacity .2s,transform .2s}
.toast.left{right:auto;left:16px}
.toast.on{opacity:1;transform:none}
/* resize handle on the inner edge */
.rz{position:absolute;top:0;bottom:0;left:-3px;width:7px;cursor:ew-resize;z-index:5}
.p.left .rz{left:auto;right:-3px}
.rz:hover,.rz.on{background:linear-gradient(90deg,transparent 3px,var(--ring) 3px,var(--ring) 4px,transparent 4px)}
/* Pro */
.pro{display:inline-flex;align-items:center;height:16px;padding:0 5px;border-radius:4px;border:1px solid var(--ln2);color:var(--mu);font:600 10px/1 var(--f);letter-spacing:.02em;vertical-align:1px;margin-left:4px}
.up{display:flex;align-items:center;gap:8px;margin:6px 8px;padding:8px 6px 8px 12px;border-radius:8px;background:var(--bg2);border:1px solid var(--ln);font-size:12.5px;color:var(--tx2)}
.up span{flex:1}
.ic.sm{width:22px;height:22px}
.pp{display:grid;gap:4px;margin:8px;padding:14px;border-radius:10px;background:var(--ac-bg)}
.pp b{font-size:14px}.pp small{color:var(--tx2);font-size:12.5px;margin-bottom:6px}.pp .btn{justify-self:start}
.row1{display:flex;gap:10px;align-items:flex-start;padding:9px 12px}.row1>svg{color:var(--ok);margin-top:2px}
.lic,.frm{display:grid;gap:10px;padding:8px}
.lic label,.frm label{display:grid;gap:4px;font-size:12px;font-weight:600;color:var(--mu)}
.frm label small{font-weight:400}
.lic input,.frm input:not([type=color]):not([type=file]){height:30px;padding:0 9px;border-radius:7px;border:1px solid var(--ctl);background:var(--bg);color:var(--tx);font:13px var(--f)}
.lic input{font-family:var(--mono);flex:1}
.frm input[type=color]{width:40px;height:28px;border:1px solid var(--ctl);border-radius:6px;background:none;padding:2px}
.frm input[type=file]{font:12px var(--f);color:var(--mu)}
.frm.locked{opacity:.75}
.logo-prev{display:flex;align-items:center;gap:10px}.logo-prev img{max-height:36px;max-width:160px}
.locked-prev{margin:8px;padding:12px;border-radius:10px;border:1px dashed var(--ln2);color:var(--mu2);opacity:.7;filter:blur(.4px)}
.spark{display:block;width:100%;height:56px;color:var(--ac)}
.hrow{display:flex;align-items:center;gap:10px;padding:9px 12px}
.hrow .fx{color:var(--ok)}.hrow .nw{color:var(--er)}
/* first run */
.fr{margin:8px 8px 4px;padding:12px 12px 10px;border-radius:10px;border:1px solid var(--ln);background:var(--bg2)}
.fr b{display:block;font-size:13px;margin-bottom:6px}
.fr ol{margin:0 0 8px;padding-left:18px;display:grid;gap:3px;font-size:12.5px;color:var(--tx2)}
.fr kbd,.keys kbd{font:11px var(--mono);border:1px solid var(--ln2);border-bottom-width:2px;border-radius:4px;padding:0 4px;color:var(--tx2);background:var(--bg)}
/* export menu */
.menu{position:absolute;bottom:calc(100% + 6px);right:12px;min-width:240px;padding:4px;border-radius:10px;background:var(--bg);box-shadow:var(--sh);display:grid;z-index:6;animation:enter .12s var(--e1)}
.menu[hidden]{display:none}
.menu button{display:flex;align-items:center;gap:10px;padding:7px 9px;border-radius:6px}
.menu button:hover,.menu button:focus-visible{background:var(--hv)}
.menu .kt small{white-space:normal}
.ft{position:relative}
/* shortcuts */
.keys{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;padding:10px 14px;font-size:12.5px;color:var(--tx2)}
.keys dt{text-align:right;white-space:nowrap}.keys dd{margin:0}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
<div class="layer" id="layer"></div>
<div class="spot" id="spot" hidden></div>
<div class="hov" id="hov" hidden><span></span></div>
<div class="tl" id="tl"></div>
<section class="p" role="dialog" aria-label="QA Overlay">
  <div class="rz" id="rz" title="Drag to resize" aria-hidden="true"></div>
  <header class="hd">
    <span class="logo" aria-hidden="true">${I.logo}</span>
    <div class="ttl"><b>QA Overlay</b><small id="url"></small></div>
    <div class="mini" id="mini"></div><div class="chips" id="chips"></div>
    <button class="ic" id="insp" aria-pressed="false" title="Inspect: point at the page to see its issues (I)" aria-label="Inspect the page">${I.target}</button>
    <button class="ic" id="dock" title="Move to the other side" aria-label="Move panel to the other side">${I.dock}</button>
    <button class="ic" id="min" title="Collapse" aria-label="Collapse">${I.min}</button>
    <button class="ic" id="x" title="Close (Esc)" aria-label="Close">${I.x}</button>
  </header>
  <div class="body">
    <div class="sum">
      <button class="stat" id="s-blocker" aria-pressed="false" title="Breaks something for real users or search — fix before launch"><b id="n-blocker">–</b><span>${SEV.blocker}Blockers</span></button>
      <button class="stat" id="s-fix" aria-pressed="false" title="Real problems, less urgent"><b id="n-fix">–</b><span>${SEV.fix}Should fix</span></button>
      <button class="stat" id="s-polish" aria-pressed="false" title="Tidiness: design system, platform hygiene, leftovers"><b id="n-polish">–</b><span>${SEV.polish}Polish</span></button>
    </div>
    <div class="status"><span class="busy" id="busy" role="status"></span><button class="delta" id="delta" hidden></button><span id="scoretxt"></span></div>
    <nav class="tabs" role="tablist">
      <button class="tab" role="tab" id="t-overview" aria-selected="true">Overview</button>
      <button class="tab" role="tab" id="t-issues" aria-selected="false">Issues<span id="ti"></span></button>
      <button class="tab" role="tab" id="t-tools" aria-selected="false">Checks</button>
      <button class="tab" role="tab" id="t-page" aria-selected="false">Page</button>
    </nav>
    <div class="pane" id="p-overview" role="tabpanel"></div>
    <div class="pane" id="p-issues" role="tabpanel" hidden>
      <div class="bar">
        <label class="search">${I.search}<input id="q" type="search" placeholder="Filter issues" aria-label="Filter issues" autocomplete="off"><kbd>/</kbd></label>
        <div class="row-b"><div class="seg" id="bf"><button data-b="all" aria-pressed="true">All</button><button data-b="blocker" aria-pressed="false">Blockers</button><button data-b="fix" aria-pressed="false">Should fix</button><button data-b="polish" aria-pressed="false">Polish</button></div>
          <label class="tgl" title="Outline every issue on the page">On page<button class="sw" id="showall" aria-pressed="false" aria-label="Show every issue on the page"></button></label></div>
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
    <footer class="ft"><button class="btn" id="rescan" title="Scan the page as it is now — keeps open menus, modals and form state">Rescan</button><button class="btn" id="reload" title="Reload and scan fresh — after publishing, and for accurate LCP / layout shift. Shift-click skips the cache">Reload &amp; scan</button><span class="sp"></span><button class="btn" id="export" aria-haspopup="menu" aria-expanded="false" title="Report for the client, or tasks for an AI agent">Export ${I.down}</button><div class="menu" id="xmenu" role="menu" hidden><button role="menuitem" id="x-html"><span class="kt"><span>Client report</span><small>HTML with a Save as PDF button, screenshot included</small></span></button><button role="menuitem" id="x-ai"><span class="kt"><span>Tasks for an AI agent${proPill}</span><small>One task per problem, with selectors and HTML, for Claude Code or Cursor</small></span></button></div><button class="btn pri" id="copy" title="Copy the report as Markdown">Copy report</button></footer>
  </div>
</section>
<div class="toast" id="toast" role="status"></div>`;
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
    pinEl = el; spotEl = el; spotDim = false; placeSpot(); setTimeout(placeSpot, 450);
  }
  function focusIssue(is) { if (is.el) reveal(is.el); }
  const focusEl = reveal;

  // ---- header ----
  function renderHeader() {
    const real = issues.filter(i => i.sev !== 'info'), busy = !!$('busy').textContent, ks = kindsOf(real);
    const n = b => ks.filter(k => k.b === b).length;
    BUCKETS.forEach(([b, label]) => {
      $('n-' + b).textContent = busy && !real.length ? '–' : n(b);
      $('s-' + b).setAttribute('aria-pressed', String(tab === 'issues' && !sub && bucketF === b));
      $('s-' + b).setAttribute('aria-label', `${n(b)} ${label} — show them`);
    });
    $('mini').innerHTML = BUCKETS.map(([b]) => `<span>${SEV[b]}${n(b)}</span>`).join('');
    $('ti').textContent = ks.length || '';
    $('scoretxt').textContent = busy && !real.length ? '' : `Score ${score()}`;
    $('url').textContent = location.host + location.pathname + (PNAME ? ' · ' + PNAME : '');
    proRows();
    $('chips').innerHTML = [[tools.zoom, '400%'], [tools.big, 'Large text'], [tools.spacing, 'Spacing'], [vision, 'Vision'], [media.motion, 'Reduced motion'], [media.dark, 'Dark'], [media.forced, 'Forced colors'], [media.print, 'Print'], [bp.active, bp.active + 'px'], [stress.active, 'Stress ' + stress.active]].filter(x => x[0]).map(x => `<span class="chip">${esc(x[1])}</span>`).join('');
  }

  function score(list = issues) {
    const kinds = {};
    list.forEach(i => { if (i.sev === 'info') return; const k = i.kind; (kinds[k] = kinds[k] || { sev: i.sev, n: 0 }).n++; if (i.sev === 'error') kinds[k].sev = 'error'; });
    let s = 100;
    Object.values(kinds).forEach(k => { s -= (k.sev === 'error' ? 7 : 2.5) + Math.min(k.n - 1, 8) * (k.sev === 'error' ? 0.8 : 0.3); });
    return Math.max(0, Math.round(s));
  }

  // ---- rows ----
  function kindRow(k) {
    const b = document.createElement('button'); b.className = 'nav';
    b.innerHTML = `${SEV[k.b]}<span class="kt"><span></span><small></small></span><span class="n"></span>${I.chev}`;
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
    if (!ks.length) box.insertAdjacentHTML('beforeend', issues.some(i => i.sev !== 'info') ? '<p class="empty">Nothing matches.</p>' : '<p class="empty"><b>No problems found</b>Still worth a manual keyboard and screen-reader pass.</p>');
    BUCKETS.forEach(([b, label]) => {
      const list = ks.filter(k => k.b === b); if (!list.length) return;
      const g = document.createElement('div'); g.className = 'grp ' + b;
      g.innerHTML = `<div class="gh">${SEV[b]}<span>${label}</span><span class="n">${list.length} type${list.length > 1 ? 's' : ''} · ${list.reduce((n, k) => n + k.occ.length, 0)} places</span></div><div class="gl"></div>`;
      list.forEach(k => g.lastChild.append(kindRow(k)));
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
  function renderKind(kind) {
    const pane = $('p-detail'), occ = issues.filter(i => i.kind === kind), g = guideFor(kind);
    if (!occ.length) { pane.innerHTML = `<div class="vh">${backBtn()}</div><div class="gone"><b>Not found any more</b>Fixed, or ignored on this site.</div>`; return; }
    const b = occ.reduce((m, i) => (ORDER[bucket(i)] < ORDER[m] ? bucket(i) : m), 'polish'), label = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[b];
    pane.innerHTML = `<div class="vh">${backBtn()}<div class="vt"><b></b><small><span class="sev ${b}">${SEV[b]}${label}</span>· ${esc(catLabel(occ[0].cat))}${occ[0].axe ? ` · axe ${esc(kind)}` : ''}</small></div></div>
      <div class="acts"><label class="tgl">On page<button class="sw" id="d-show" aria-pressed="${kindMarks}" aria-label="Outline these on the page"></button></label><button class="btn sm" id="d-copy">${I.copy}Copy</button><button class="btn sm" id="d-ign" title="Not a problem on this site">${I.ban}Ignore</button></div>
      ${g ? `<div class="grp"><div class="gh"><span>How to fix</span>${g.wcag ? `<a class="ref link" href="${esc(g.wcag[1])}" target="_blank" rel="noopener">WCAG ${esc(g.wcag[0].split(' ')[0])} ↗</a>` : ''}</div><div class="gl gd"><p><b>Why it matters</b>${esc(g.why)}</p><p><b>Fix</b>${esc(g.fix)}</p>${g.pl ? `<div class="wf"><b>In ${esc(g.plName)}</b>${esc(g.pl)}</div>` : ''}</div></div>` : ''}
      <div class="grp"><div class="gh"><span>${occ.length === 1 ? 'Where' : occ.length + ' places'}</span><span class="n">${occ.some(i => i.el) ? 'hover to see it on the page' : ''}</span></div><div class="gl" id="d-occ"></div></div>`;
    pane.querySelector('.vt b').textContent = g ? g.t : occ[0].msg;
    $('d-show').onclick = e => { e.preventDefault(); kindMarks = !kindMarks; e.currentTarget.setAttribute('aria-pressed', String(kindMarks)); renderMarkers(); };
    $('d-copy').onclick = () => clip(kindMd(kind), 'Copied — paste it into a ticket');
    $('d-ign').onclick = () => { addIgnore({ k: kind }, `"${g ? g.t : kind}" ignored on this site`); back(); };
    const lim = expanded.has(kind) ? occ.length : 50, list = $('d-occ');
    occ.slice(0, lim).forEach(is => {
      const r = document.createElement('div'); r.className = 'oc';
      r.innerHTML = `<button class="nav${is.el ? '' : ' page'}"><span></span><small></small></button><span class="oa">${is.el ? `<button class="ic" data-a="sel" title="Copy selector" aria-label="Copy selector">${I.copy}</button>` : ''}<button class="ic" data-a="ign" title="Ignore this one" aria-label="Ignore this one">${I.ban}</button></span>`;
      const nb = r.querySelector('.nav');
      nb.querySelector('span').textContent = is.msg;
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
    const b = r.querySelector('button'); b.disabled = running.has(c.id); b.onclick = () => runCheck(c);
    return r;
  }
  function renderChecks() {
    CHECKS.forEach(c => { const [cls, txt] = checkState(c), s = $('st-' + c.id); s.className = 'badge ' + cls; s.textContent = txt; $(c.btn).textContent = running.has(c.id) ? '…' : c.ran() ? 'Again' : 'Run'; });
    if (tab === 'overview' && !sub) renderOverview();
  }

  // ---- ignore list ----
  function addIgnore(x, msg) { ignore.push(x); saveIgnore(); issues = unignored(issues); renderMarkers(); renderPanel(); toast(msg); }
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
  }
  function setTab(t) { tab = t; sub = null; stack = []; pinEl = null; preview(null); paint(true); }
  function openSub(s) { if (sub) stack.push(sub); sub = s; kindMarks = true; paint(true); }
  function back() { sub = stack.pop() || null; if (!sub || sub.type !== 'el') { pinEl = null; preview(null); } paint(true); }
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
    const lines = [`QA report: ${location.href}`, `${new Date().toISOString().slice(0, 10)} · score ${score()}/100 · ${real.filter(i => i.sev === 'error').length} errors, ${real.filter(i => i.sev === 'warn').length} warnings${AXE ? ' · WCAG 2.2 A/AA via axe-core' : ''}`, ''];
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

  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }

  async function copy() {
    const t = report();
    try { await navigator.clipboard.writeText(t); }
    catch { const ta = document.createElement('textarea'); ta.value = t; root.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    toast('Report copied — paste it into a ticket or an AI assistant');
  }

  let axeBusy = false;
  const run = async () => {
    const withAxe = AXE && !axeBusy;
    if (withAxe) { axeBusy = true; $('busy').textContent = 'Running WCAG 2.2 checks (axe)…'; } // set before the first paint so groups auto-open with axe results
    await cssLoad; await ignLoad; // both cached after the first run
    issues = unignored(scan().concat(kbd.issues, links.issues, pop.issues, forms.issues, seo.issues, bp.issues, stress.issues, consent.issues, ent.issues, cov.issues).filter(i => !i.el || i.el.isConnected).concat(perfIssues())); renderMarkers(); renderPanel(); if (showTabs) renderTabs();
    if (!withAxe) return;
    try { const a = await runAxe(); if (host.isConnected) { issues = issues.concat(unignored(a)); if (motionTest) { const mv = (await motionSample()).filter(m => !issues.some(i => i.kind === 'motion-ignored' && i.el && (i.el === m.el || m.el.contains(i.el)))); issues = issues.concat(unignored(mv)); } if (media.forced) issues = issues.filter(i => !/contrast/.test(i.kind)); renderMarkers(); } } // forced colors: the user's system palette decides, page contrast isn't meaningful
    catch (e) { toast('axe failed: ' + e.message); }
    axeBusy = false; $('busy').textContent = ''; if (host.isConnected) { renderPanel(); compareAndSave(); }
  };

