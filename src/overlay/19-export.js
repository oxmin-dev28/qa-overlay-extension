  // ---------- export: standalone HTML report (print → PDF) ----------
  function reportHtml(shot) {
    const real = issues.filter(i => i.sev !== 'info'), sc = score(), e = real.filter(i => i.sev === 'error').length;
    const verdict = sc >= 90 ? 'Looks great' : sc >= 75 ? 'Good, a few fixes' : sc >= 50 ? 'Needs work' : 'Serious problems';
    const col = sc >= 90 ? '#16733a' : sc >= 60 ? '#9a5800' : '#c4271f';
    const B = brandOn(), acc = B && /^#[0-9a-f]{6}$/i.test(brand.color) ? brand.color : '#1b1b1f';
    let body = '';
    CATS.forEach(([cat, label]) => {
      const list = real.filter(i => i.cat === cat); if (!list.length) return;
      body += `<section><h2>${esc(label)} <span>${list.length}</span></h2>`;
      [...new Set(list.map(i => i.kind))].forEach(kind => {
        const occ = list.filter(i => i.kind === kind), g = guideFor(kind), sev = occ.some(i => i.sev === 'error') ? 'error' : 'warn';
        body += `<article class="${sev}"><h3>${esc(g ? g.t : occ[0].msg)} <span>×${occ.length}${occ[0].axe ? ' · axe: ' + esc(kind) : ''}</span></h3>`;
        if (g) body += `<dl><dt>Why it matters</dt><dd>${esc(g.why)}</dd><dt>Fix</dt><dd>${esc(g.fix)}</dd>${g.pl ? `<dt>In ${esc(g.plName)}</dt><dd>${esc(g.pl)}</dd>` : ''}${g.wcag ? `<dt>Reference</dt><dd><a href="${esc(g.wcag[1])}">${esc(g.wcag[0])}</a></dd>` : ''}</dl>`;
        body += '<ul>' + occ.slice(0, 40).map(i => `<li>${esc(i.msg)}${i.el ? ` <code>${esc(selector(i.el))}</code>` : ''}</li>`).join('') + (occ.length > 40 ? `<li>…and ${occ.length - 40} more</li>` : '') + '</ul></article>';
      });
      body += '</section>';
    });
    const audit = pageAudit().map(r => `<tr><td>${esc(r.sec)}</td><td>${esc(r.k)}</td><td><i class="${r.st}"></i>${esc(r.v)}</td></tr>`).join('');
    const changes = lastDiff ? `<section><h2>Since ${esc(new Date(lastDiff.prev.at).toLocaleString())}</h2><p>${lastDiff.prev.errors + lastDiff.prev.warns} → <b>${lastDiff.cur.errors + lastDiff.cur.warns}</b> issues · score ${lastDiff.prev.score} → <b>${lastDiff.cur.score}</b></p><ul>${lastDiff.fixed.map(f => `<li class="fx">Fixed: ${esc(f.t)} (${f.a} → ${f.b})</li>`).join('')}${lastDiff.added.map(f => `<li class="nw">New: ${esc(f.t)} (${f.a} → ${f.b})</li>`).join('')}</ul></section>` : '';
    const bps = bp.results.length ? `<section><h2>Breakpoints</h2><table>${bp.results.map(r => `<tr><td><b>${r.w}px</b> ${esc(r.label)}</td><td>${r.errors} errors · ${r.warns} warnings</td><td>${esc(r.top || 'clean')}</td></tr>`).join('')}</table></section>` : '';
    const kbs = kbd.ran ? `<section><h2>Keyboard</h2><p>${kbd.order.length} Tab stops · ${kbd.issues.filter(i => i.kind === 'focus-indicator').length} without visible focus · ${kbd.issues.filter(i => i.kind === 'focus-hidden').length} invisible. Focus traps in menus and modals need a manual check.</p></section>` : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${B && brand.name ? esc(brand.name) + ' · ' : ''}QA report · ${esc(location.hostname)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f8f8f9;color:#1b1b1f;font:15px/1.55 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.w{max-width:940px;margin:0 auto;padding:40px 24px 64px}
.k{font-size:13px;font-weight:500;color:#6f6f7a}
h1{font-size:30px;letter-spacing:-.03em;line-height:1.15;margin:10px 0 4px}
.url{color:#77766f;font:13px ui-monospace,Menlo,monospace;word-break:break-all;margin:0}
.hero{display:flex;align-items:center;gap:20px;flex-wrap:wrap;margin:24px 0;padding:20px 24px;background:#fff;color:#1b1b1f;border-radius:12px;box-shadow:0 0 0 1px rgb(0 0 0 / .07)}
.hero b.s{font-size:48px;line-height:1;font-weight:600;letter-spacing:-.03em;color:${col}}
.hero p{margin:0}.hero .v{font-size:17px;font-weight:600}.hero .m{color:#6f6f7a;font-size:13px}
.br{display:flex;align-items:center;gap:12px;margin-bottom:28px}.br img{max-height:40px;max-width:180px}.br b{font-size:15px}
h2{color:${acc}}
button{font:500 13px/1 inherit;padding:9px 14px;border-radius:7px;border:0;background:${acc};color:#fff;cursor:pointer;margin-left:auto}
figure{margin:0 0 28px}figure img{width:100%;border-radius:14px;border:1px solid #deddd6}figcaption{color:#77766f;font-size:13px;margin-top:6px}
section{margin:0 0 28px}h2{font-size:17px;font-weight:600;letter-spacing:-.01em;padding-bottom:8px;border-bottom:1px solid #e6e6ea}h2 span{font-size:14px;font-weight:400;color:#9b9ba5}
article{background:#fff;box-shadow:0 0 0 1px rgb(0 0 0 / .07);border-radius:10px;padding:14px 16px;margin:10px 0;break-inside:avoid}article h3::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#e5484d;margin-right:8px;vertical-align:2px}
article.warn h3::before{background:#e8930c}h3{margin:0 0 8px;font-size:15px;font-weight:600}h3 span{font-size:13px;font-weight:400;color:#9b9ba5}
dl{display:grid;grid-template-columns:120px 1fr;gap:4px 12px;margin:0 0 10px;font-size:14px}dt{color:#77766f;font-size:12px;text-transform:uppercase;letter-spacing:.06em;padding-top:2px}dd{margin:0}
ul{margin:0;padding-left:18px;font-size:14px}code{font:12px ui-monospace,Menlo,monospace;background:#f1f0ea;padding:1px 5px;border-radius:4px;color:#55544e}
table{width:100%;border-collapse:collapse;font-size:14px;background:#fff;border-radius:12px;overflow:hidden}td{padding:8px 12px;border-bottom:1px solid #eeede7;vertical-align:top}
i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;background:#bbb}i.ok{background:#5d9a00}i.warn{background:#d58a00}i.bad{background:#c0331f}i.info{background:#4a72d6}
.fx{color:#3f7d00}.nw{color:#c0331f}a{color:#141413}footer{color:#77766f;font-size:13px;margin-top:40px}
@media print{body{background:#fff}.w{padding:0}button{display:none}.hero{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="w">
${B ? `<div class="br">${brand.logo ? `<img src="${esc(brand.logo)}" alt="${esc(brand.name || 'Logo')}">` : ''}${brand.name ? `<b>${esc(brand.name)}</b>` : ''}</div>` : ''}<p class="k">Launch readiness report: accessibility, privacy, SEO and performance</p><h1>${esc(document.title || location.hostname)}</h1><p class="url">${esc(location.href)}</p>
<div class="hero"><b class="s">${sc}</b><div><p class="v">${verdict}</p><p class="m">${e} errors · ${real.length - e} warnings · ${esc(new Date().toLocaleString())}${AXE ? ' · WCAG 2.2 A/AA (axe-core)' : ''}</p></div><button onclick="print()">Save as PDF</button></div>
${shot ? `<figure><img src="${shot}" alt="Screenshot of the page with issues outlined"><figcaption>The page during the audit, issues outlined.</figcaption></figure>` : ''}
${changes}${body || '<p>No issues found by the automated checks.</p>'}${kbs}${bps}<section><h2>Page audit</h2><table>${audit}</table></section>
<footer>Automated checks catch part of WCAG problems. A manual pass with keyboard and screen reader is still needed. ${B ? `Prepared by ${esc(brand.name || '')}${brand.contact ? ' · ' + esc(brand.contact) : ''}.` : 'Generated by QA Overlay.'}</footer></div></body></html>`;
  }
  async function exportReport() {
    markHanded();
    let shot = '';
    if (EXT) {
      const p = root.querySelector('.p'); p.style.visibility = 'hidden'; await wait(120);
      try { shot = (await ask({ type: 'capture' })).dataUrl || ''; } catch (e) { /* the screenshot is optional */ }
      p.style.visibility = '';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([reportHtml(shot)], { type: 'text/html' }));
    a.download = `qa-report-${location.hostname}-${new Date().toISOString().slice(0, 10)}.html`;
    root.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Report downloaded — open it, then "Save as PDF" for a PDF');
  }

