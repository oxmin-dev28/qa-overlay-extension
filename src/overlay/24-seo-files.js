  // ---------- SEO files: hreflang, robots.txt, sitemap ----------
  let seo = { issues: [], ran: false };
  const bare = u => u.split('#')[0].replace(/\/$/, '');
  function robotsBlocks(txt, path) { // Google rules: group for *, longest matching pattern wins, Allow wins a tie
    const groups = [], maps = []; let g = null, ua = false;
    txt.split(/\r?\n/).forEach(line => {
      const m = /^\s*([\w-]+)\s*:\s*([^#]*?)\s*(#.*)?$/.exec(line); if (!m) return;
      const k = m[1].toLowerCase(), v = m[2];
      if (k === 'user-agent') { if (!ua) groups.push(g = { ua: [], rules: [] }); g.ua.push(v.toLowerCase()); ua = true; return; }
      ua = false;
      if (k === 'sitemap') maps.push(v); else if (g && (k === 'allow' || k === 'disallow') && v) g.rules.push({ allow: k === 'allow', p: v });
    });
    const rx = p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    const hit = groups.filter(x => x.ua.includes('*')).flatMap(x => x.rules).filter(r => rx(r.p).test(path)).sort((a, b) => b.p.length - a.p.length || b.allow - a.allow)[0];
    return { block: hit && !hit.allow ? hit.p : '', maps };
  }
  async function seoTest() {
    const out = [], P = (kind, sev, msg) => out.push({ cat: 'page', sev, el: null, msg, kind });
    const note = t => ($('seores').textContent = t);
    // hreflang
    const alts = [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(l => ({ lang: l.getAttribute('hreflang').trim(), href: l.href }));
    const here = bare((document.querySelector('link[rel="canonical"]') || {}).href || location.href);
    let altOther = 0;
    if (alts.length) {
      note('hreflang…');
      const langs = alts.map(a => a.lang.toLowerCase());
      alts.forEach(a => { if (!/^(x-default|[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|\d{3}))?)$/i.test(a.lang)) P('hreflang', 'error', `Invalid code "${a.lang}"`); else if (/-uk$/i.test(a.lang)) P('hreflang', 'error', `"${a.lang}" — the UK region code is GB`); });
      [...new Set(langs.filter((l, i) => langs.indexOf(l) !== i))].forEach(l => P('hreflang', 'warn', `"${l}" is listed more than once`));
      if (!alts.some(a => bare(a.href) === here)) P('hreflang', 'warn', 'This page is missing from its own hreflang list');
      if (!langs.includes('x-default')) P('hreflang', 'warn', 'No x-default for visitors in other languages');
      await pool(alts.filter(a => bare(a.href) !== here), 4, async a => {
        if (new URL(a.href).origin !== location.origin) { altOther++; return; } // other domains: CORS blocks reading them
        try {
          const r = await fetch(a.href, { credentials: 'omit' });
          if (!r.ok) return P('hreflang', 'error', `${a.lang} version returns ${r.status} · ${short(a.href.replace(location.origin, ''), 40)}`);
          const d = new DOMParser().parseFromString(await r.text(), 'text/html');
          const backs = [...d.querySelectorAll('link[rel="alternate"][hreflang]')].map(l => bare(new URL(l.getAttribute('href'), a.href).href));
          if (!backs.includes(here) && !backs.includes(bare(location.href))) P('hreflang', 'error', `${a.lang} version doesn't link back to this page`);
        } catch (e) { P('hreflang', 'error', `${a.lang} version doesn't load`); }
      });
    }
    // robots.txt
    note('robots.txt…');
    let maps = [];
    const rr = await fetch(location.origin + '/robots.txt', { credentials: 'omit' }).catch(() => null);
    if (!rr || !rr.ok) P('robots', 'warn', `No robots.txt (${rr ? rr.status : 'no answer'})`);
    else if (!STAGING) { // staging is blocked on purpose
      const rb = robotsBlocks(await rr.text(), location.pathname + location.search); maps = rb.maps;
      if (rb.block === '/') P('robots', 'error', 'robots.txt blocks the whole site (Disallow: /)');
      else if (rb.block) P('robots', 'error', `This page is blocked by Disallow: ${rb.block}`);
      if (!maps.length) P('robots', 'warn', 'No Sitemap: line in robots.txt');
      maps.forEach(m => { try { if (new URL(m).host !== location.host) P('robots', 'warn', `Sitemap: points to ${new URL(m).host}`); } catch (e) { P('robots', 'warn', `Sitemap: "${short(m, 40)}" isn't a full URL`); } });
    }
    // a page that can't exist must answer 404; the other trailing-slash spelling must redirect, not serve a copy
    note('404 page…');
    const miss = await fetch(location.origin + '/qa-overlay-missing-' + Date.now(), { credentials: 'omit' }).catch(() => null);
    if (miss && miss.ok) P('site-404', 'error', `A page that doesn't exist answers ${miss.status} (soft 404)`);
    if (miss && WF && /The page you are looking for doesn.t exist or has been moved/i.test(await miss.clone().text().catch(() => ''))) P('default-404', 'warn', 'The 404 page still has Webflow\'s default text');
    else if (miss && miss.status !== 404 && miss.status !== 410) P('site-404', 'warn', `Missing pages answer ${miss.status}, not 404`);
    if (location.pathname !== '/') {
      const other = location.pathname.endsWith('/') ? location.pathname.slice(0, -1) : location.pathname + '/';
      const r = await fetch(location.origin + other + location.search, { credentials: 'omit' }).catch(() => null);
      if (r && r.ok && !r.redirected) P('url-duplicate', 'warn', `Both ${short(location.pathname, 30)} and ${short(other, 30)} answer 200`);
    }
    // sitemap
    note('sitemap…');
    const start = maps.find(m => { try { return new URL(m).origin === location.origin; } catch (e) { return false; } });
    const locs = await sitemapLocs(start).catch(() => []);
    if (!locs.length) P('sitemap-broken', 'warn', 'No sitemap.xml (or it lists no URLs)');
    const own = [];
    let foreign = 0;
    locs.forEach(u => { let x; try { x = new URL(u); } catch (e) { return P('sitemap-broken', 'error', `Not a URL: "${short(u, 40)}"`); }
      if (x.host === location.host) own.push(u);
      else if (STAGING || LOCAL) own.push(location.origin + x.pathname + x.search); // staging lists the live domain: check the path here
      else if (++foreign <= 10) P('sitemap-host', 'warn', `${short(u.replace(/^https?:\/\//, ''), 50)}`); });
    if (foreign > 10) P('sitemap-host', 'warn', `…and ${foreign - 10} more on other domains`);
    const urls = [...new Set(own)].slice(0, 500);
    const UTIL_PAGE = /\/(style-?guide|styleguide|components?|templates?|ui-kit|design-system|utility|untitled(-[\w-]*)?|test(-[\w-]*)?|[\w-]+-copy(-\d+)?|[\w-]+-old|old-[\w-]+)\/?$/i;
    urls.filter(u => UTIL_PAGE.test(new URL(u).pathname)).slice(0, 15).forEach(u => P('sitemap-utility', 'warn', short(new URL(u).pathname, 50)));
    let done = 0;
    await pool(urls, 6, async u => {
      const rel = short(u.replace(location.origin, '') || '/', 48);
      try { const r = await headStatus(u);
        if (r.redirect && r.status < 400) P('sitemap-redirect', 'warn', `${rel} → ${r.to ? short(r.to.replace(location.origin, ''), 40) : 'another URL'}`);
        else if (r.status >= 400) P('sitemap-broken', 'error', `${r.status} · ${rel}`);
      } catch (e) { P('sitemap-broken', 'error', `Doesn't load · ${rel}`); }
      note(`Sitemap: ${++done} of ${urls.length}…`);
    });
    return { issues: out, ran: true, alts: alts.length, altOther, sitemap: urls.length, capped: own.length > 500 };
  }
  async function runSeo() {
    $('seorun').disabled = true;
    seo = await seoTest();
    issues = issues.filter(i => !/^(hreflang|robots|sitemap-(broken|redirect|host|utility)|site-404|default-404|url-duplicate)$/.test(i.kind)).concat(unignored(seo.issues));
    $('seores').textContent = `${seo.alts ? `${seo.alts} hreflang${seo.altOther ? ` (${seo.altOther} on other domains not fetched)` : ''} · ` : 'no hreflang · '}${seo.sitemap} sitemap URLs${seo.capped ? ' (first 500)' : ''} · ${seo.issues.length} problems`;
    $('seorun').disabled = false; renderMarkers(); renderPanel();
    toast(seo.issues.length ? 'SEO file problems added under Issues → Page & SEO' : 'hreflang, robots.txt and sitemap look fine');
  }

