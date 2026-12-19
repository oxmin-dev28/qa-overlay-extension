  // ---------- page audit (Page tab) ----------
  function pageAudit() {
    const meta = n => ((document.querySelector(`meta[name="${n}"]`) || {}).content || '').trim();
    const og = n => ((document.querySelector(`meta[property="${n}"]`) || {}).content || '').trim();
    const rows = [];
    const row = (sec, k, v, st, hint) => rows.push({ sec, k, v, st, hint });
    const title = document.title.trim(), desc = meta('description'), robots = meta('robots');
    row('SEO', 'Title', title ? `${short(title, 60)} · ${title.length} chars` : 'missing', !title ? 'bad' : title.length > 60 || title.length < 15 ? 'warn' : 'ok', '15–60 characters');
    row('SEO', 'Meta description', desc ? `${desc.length} chars` : 'missing', !desc ? 'bad' : desc.length < 70 || desc.length > 160 ? 'warn' : 'ok', '70–160 characters');
    row('SEO', 'Indexing', /noindex/i.test(robots) ? 'noindex — hidden from Google' : 'indexable', /noindex/i.test(robots) ? (STAGING ? 'info' : 'bad') : 'ok', STAGING ? 'Staging domains are often noindex on purpose — fine' : 'Search engines can index this page — make sure that is intended');
    const canon = (document.querySelector('link[rel="canonical"]') || {}).href || '';
    const canonStaging = !STAGING && canon && isStagingHost((() => { try { return new URL(canon, location.href).hostname; } catch (e) { return ''; } })()); // same rule as the Blocker, so the two never disagree
    row('SEO', 'Canonical', canon ? short(canon.replace(/^https?:\/\//, ''), 44) : 'not set', canonStaging ? 'bad' : canon ? 'ok' : 'warn', canonStaging ? 'Points to the staging domain — see the Blocker in Issues' : 'Prevents duplicate-content issues');
    row('SEO', 'Social image', og('og:image') ? 'set' : 'missing', og('og:image') ? 'ok' : 'warn', 'Shown when the link is shared');
    row('SEO', 'Language', document.documentElement.lang || 'missing', document.documentElement.lang ? 'ok' : 'bad', '');
    const h1 = [...document.querySelectorAll('h1')].filter(h => !mine(h) && vis(h));
    row('SEO', 'H1', h1.length ? `${h1.length} · "${short(text(h1[0]), 40)}"` : 'none', h1.length === 1 ? 'ok' : h1.length ? 'warn' : 'bad', 'Exactly one');

    const res = performance.getEntriesByType('resource'), nav = performance.getEntriesByType('navigation')[0];
    const known = res.filter(r => r.transferSize > 0 || r.encodedBodySize > 0);
    const bytes = known.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) + ((nav && nav.transferSize) || 0);
    row('Performance', 'Requests', String(res.length + 1), res.length > 120 ? 'warn' : 'ok', 'Fewer is faster');
    row('Performance', 'Page weight', kb(bytes) + (known.length < res.length ? ` + ${res.length - known.length} unmeasured` : ''), bytes > 4194304 ? 'bad' : bytes > 2097152 ? 'warn' : 'ok', 'Under ~2 MB is good. Cross-origin files may not report size');
    const big = res.filter(r => /\.(png|jpe?g|webp|avif|gif)(\?|$)/i.test(r.name) && r.encodedBodySize > 0).sort((a, b) => b.encodedBodySize - a.encodedBodySize).slice(0, 3);
    big.forEach((r, i) => row('Performance', i ? '' : 'Heaviest images', `${kb(r.encodedBodySize)} · ${short(dec(r.name.split('/').pop().split('?')[0]), 34)}`, r.encodedBodySize > 512000 ? 'warn' : 'ok', ''));
    if (nav) row('Performance', 'Load (this visit)', `DOM ready ${Math.round(nav.domContentLoadedEventEnd)} ms · full ${Math.round(nav.loadEventEnd)} ms`, nav.loadEventEnd > 4000 ? 'warn' : 'ok', 'Your connection, your cache');
    row('Performance', 'DOM elements', String(document.getElementsByTagName('*').length), document.getElementsByTagName('*').length > 3000 ? 'warn' : 'ok', 'Over ~3000 slows rendering');

    const src = [...document.scripts].map(s => s.src).concat([...document.querySelectorAll('link[href], iframe[src]')].map(l => l.href || l.src)).join(' ');
    const LIBS = [...Object.values(PLATFORMS).map(p => [p.name, () => p === PLATFORMS[PLATFORM]]), ['jQuery', () => /jquery/i.test(src)], ['GSAP', () => /gsap|greensock/i.test(src)], ['ScrollTrigger', () => /ScrollTrigger/i.test(src)],
      ['Finsweet Attributes', () => /finsweet|fs-attributes|@finsweet/i.test(src) || !!document.querySelector('[fs-list-element],[fs-cmsfilter-element],[fs-cmsload-element]')], ['Lenis', () => /lenis/i.test(src)], ['Swiper', () => /swiper/i.test(src)], ['Splide', () => /splide/i.test(src)],
      ['Lottie', () => /lottie/i.test(src) || !!document.querySelector('[data-animation-type="lottie"]')], ['Google Tag Manager', () => /googletagmanager\.com\/gtm/i.test(src)], ['Google Analytics', () => /gtag\/js|google-analytics/i.test(src)],
      ['HubSpot', () => /hs-scripts|hubspot/i.test(src)], ['Hotjar', () => /hotjar/i.test(src)], ['Intercom', () => /intercom/i.test(src)], ['YouTube / Vimeo', () => /youtube|vimeo/i.test(src)],
      ['Lumos (u- classes)', () => document.querySelectorAll('[class^="u-"], [class*=" u-"]').length >= 5], ['Client-First', () => !!document.querySelector('.padding-global, .container-large')]];
    const found = LIBS.filter(([, t]) => { try { return t(); } catch { return false; } }).map(([n]) => n);
    row('Tech', 'Detected', found.length ? found.join(', ') : 'nothing recognisable', 'info', '');
    const fonts = [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '')))];
    if (design) {
      row('Design', 'Font sizes', `${design.sizes.length} · ${short(design.sizes.join(', '), 80)}`, design.sizes.length > 10 ? 'warn' : 'ok', 'A tidy type scale has about 6–10');
      row('Design', 'Colours', `${design.colors} text and background colours`, design.colors > 16 ? 'warn' : 'ok', 'Near-identical ones are listed under Issues → Design consistency');
    }
    row('Tech', 'Console errors', pageLogs ? (pageLogs.length ? `${pageLogs.length} while loading` : 'none while loading') : 'not captured', pageLogs ? (pageLogs.some(l => l.type === 'js') ? 'bad' : pageLogs.length ? 'warn' : 'ok') : 'info', pageLogs ? '' : 'Reload & scan records errors from the first byte');
    row('Tech', 'Fonts loaded', fonts.length ? short(fonts.join(', '), 70) : 'system fonts only', fonts.length > 4 ? 'warn' : 'info', fonts.length > 4 ? 'Each font file is a request' : '');
    return rows;
  }

