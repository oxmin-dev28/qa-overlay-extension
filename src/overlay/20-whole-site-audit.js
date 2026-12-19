  // ---------- whole-site audit (extension): sitemap → report page ----------
  async function sitemapLocs(start = location.origin + '/sitemap.xml') { // [] when there's no sitemap
    const get = async u => { const r = await fetch(u, { credentials: 'omit' }); if (!r.ok) return []; const x = new DOMParser().parseFromString(await r.text(), 'application/xml'); return [...x.querySelectorAll('loc')].map(l => l.textContent.trim()); };
    let locs = await get(start);
    const nested = locs.filter(u => /\.xml(\?|$)/i.test(u)); // sitemap index
    if (nested.length) { locs = locs.filter(u => !nested.includes(u)); for (const n of nested.slice(0, 5)) locs = locs.concat(await get(n).catch(() => [])); }
    return locs;
  }
  async function sitemapUrls() {
    const locs = await sitemapLocs();
    // staging sitemaps often list production URLs: keep the path, audit it on this host
    return locs.map(u => { try { const x = new URL(u); return location.origin + x.pathname + x.search; } catch { return null; } }).filter(Boolean);
  }
  async function siteAudit() {
    $('siterun').disabled = true; toast('Reading the sitemap…');
    let urls = [], from = 'sitemap.xml';
    try { urls = await sitemapUrls(); } catch (e) { urls = []; }
    if (!urls.length) { from = 'links on this page'; urls = [...document.querySelectorAll('a[href]')].map(a => a.href.split('#')[0]).filter(h => h.startsWith(location.origin)); }
    urls = [...new Set([location.href.split('#')[0], ...urls])];
    const total = urls.length;
    await proLoad; urls = urls.slice(0, pro.on ? 1000 : FREE_PAGES); // Free: the first 10 pages; Pro: the whole site
    const cut = total > urls.length ? ` (${total} found — Pro audits all of them)` : '';
    try { await ask({ type: 'siteAudit', origin: location.origin, urls, from, total }); toast(`${urls.length} pages from ${from}${cut} — the site report opened in a new tab`); }
    catch (e) { toast('Site audit failed: ' + e.message); }
    $('siterun').disabled = false;
  }


