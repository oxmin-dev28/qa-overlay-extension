  // ---------- tasks for an AI coding agent (Pro): one task per problem type, with selectors, HTML and the fix ----------
  const snippet = el => { // the element's opening tag and a little text: enough for the agent to grep the source
    if (!el || !el.isConnected) return '';
    const c = el.cloneNode(false), t = short(text(el), 80);
    let h = c.outerHTML.replace(/\s+/g, ' ');
    const close = h.lastIndexOf('</'); if (close > 0) h = h.slice(0, close) + (t ? t : '') + h.slice(close);
    return short(h, 300);
  };
  function aiTasks(list = issues) {
    const real = list.filter(i => i.sev !== 'info'), ks = kindsOf(real);
    const out = [
      `# Fix website issues found by QA Overlay`,
      ``,
      `Page: ${location.href}`,
      `Platform: ${PNAME || 'not detected (hand-coded or custom)'}`,
      `Scanned: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${ks.length} problem types`,
      ``,
      `Instructions for the agent:`,
      `- Work through the tasks in order: Blockers first. Each task lists every place it occurs with a CSS selector and the element's HTML as it rendered.`,
      `- Find the source of each element (component, template, CMS field or stylesheet), fix the cause once, and keep the visual design unless the task says the design itself is the problem.`,
      `- Don't change unrelated code. If a fix needs content or a decision from a person (alt text, copy, a colour), leave a TODO and list it at the end.`,
      `- When done, list what you changed per task, and what still needs a person.`,
      ``,
    ];
    ks.forEach((k, n) => {
      const g = guideFor(k.kind), label = { blocker: 'Blocker', fix: 'Should fix', polish: 'Polish' }[k.b];
      out.push(`## Task ${n + 1} · ${label} · ${k.t} (${k.occ.length} ${k.occ.length === 1 ? 'place' : 'places'})`);
      if (g) {
        out.push(`Why: ${g.why}`, `Fix: ${g.fix}`);
        if (g.pl) out.push(`${g.plName}: ${g.pl}`);
        if (g.wcag) out.push(`WCAG: ${g.wcag[0]} (${g.wcag[1]})`);
      }
      out.push('Places:');
      k.occ.slice(0, 15).forEach(i => {
        out.push(`- ${i.msg}${i.el && i.el.isConnected ? ` — \`${selector(i.el)}\`` : ''}`);
        const s = snippet(i.el); if (s) out.push('  ```html', '  ' + s, '  ```');
      });
      if (k.occ.length > 15) out.push(`- …and ${k.occ.length - 15} more with the same cause`);
      out.push('');
    });
    if (!ks.length) out.push('No problems found by the automated checks.');
    return out.join('\n');
  }
  async function copyAi() {
    if (!pro.on) { openSub({ type: 'pro' }); return; }
    await clip(aiTasks(), `${kindsOf(issues.filter(i => i.sev !== 'info')).length} tasks copied — paste them into Claude Code or Cursor`);
  }
