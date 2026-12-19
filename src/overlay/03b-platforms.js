  // ---------- platforms: which builder made the site, its staging hosts, where to fix things in it ----------
  // Detection reads only the DOM (the content script runs in an isolated world and can't see page globals).
  const metaGen = ((document.querySelector('meta[name="generator" i]') || {}).content || '').trim();
  const srcs = () => [...document.querySelectorAll('script[src], link[href]')].map(e => e.src || e.href).join(' ');
  const PLATFORMS = {
    webflow: { name: 'Webflow', staging: /\.webflow\.io$/i, detect: () => document.documentElement.hasAttribute('data-wf-site') },
    wordpress: { name: 'WordPress', staging: /\.(wpengine\.com|wpenginepowered\.com|wpcomstaging\.com|kinsta\.cloud|pantheonsite\.io|flywheelsites\.com)$/i,
      detect: () => /^WordPress/i.test(metaGen) || /\/wp-(content|includes)\//.test(srcs()) },
    shopify: { name: 'Shopify', staging: /\.myshopify\.com$/i,
      detect: () => !!document.querySelector('meta[name="shopify-checkout-api-token"], meta[name="shopify-digital-wallet"]') || /cdn\.shopify\.com|\/cdn\/shop\//.test(srcs()) },
    framer: { name: 'Framer', staging: /\.(framer\.app|framer\.website|framer\.ai|framer\.photos)$/i,
      detect: () => /^Framer/i.test(metaGen) || !!document.querySelector('[data-framer-hydrate-v2], [data-framer-name]') || /framerusercontent\.com/.test(srcs()) },
    nextjs: { name: 'Next.js', staging: /\.(vercel\.app|netlify\.app)$/i,
      detect: () => !!document.getElementById('__NEXT_DATA__') || /\/_next\/static\//.test(srcs()) },
    wix: { name: 'Wix', staging: /\.(wixsite\.com|wixstudio\.io)$/i, detect: () => /^Wix/i.test(metaGen) },
    squarespace: { name: 'Squarespace', staging: /\.squarespace\.com$/i, detect: () => /Squarespace/i.test(metaGen) },
  };
  const PLATFORM = Object.keys(PLATFORMS).find(k => { try { return PLATFORMS[k].detect(); } catch (e) { return false; } }) || null;
  const PNAME = PLATFORM ? PLATFORMS[PLATFORM].name : '';
  const STAGING_ANY = new RegExp(Object.values(PLATFORMS).map(p => p.staging.source).join('|'), 'i');
  const isStagingHost = h => STAGING_ANY.test(h); // any builder's preview/staging domain

  // Where to fix it, per platform. Webflow steps live in GUIDE[kind].wf; the rest is here.
  // Missing entry = the generic Fix applies as is.
  const PFIX = {
    wordpress: {
      'h1-missing': 'In the block editor select the main heading → Block toolbar → H1. Themes often print the page title as H1: check Appearance → Editor → Templates.',
      'h1-extra': 'Usually the theme prints the title as H1 and the content adds another. Change the one in the content to H2 (block toolbar).',
      'img-alt': 'Media → Library → the image → Alternative Text. Already placed images keep their old alt: select the Image block → Alt text in the sidebar.',
      'img-oversized': 'Upload images near 2× display size. WordPress makes srcset sizes for the Image block; background images in Cover blocks get none.',
      'name': 'Icon-only buttons often come from the theme or a plugin. Add an aria-label in the block\'s Advanced → Additional CSS class is not enough: edit the template part or use a Custom HTML block.',
      'label': 'Form plugins (Contact Form 7, Gravity Forms, WPForms): turn on visible field labels in the form settings instead of placeholders.',
      'contrast': 'Appearance → Editor → Styles → Colors. Change the palette colour once so every block using it updates.',
      'focus-indicator': 'Appearance → Customize → Additional CSS (or theme.json): a:focus-visible, button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px }.',
      'lcp-lazy': 'WordPress lazy-loads images by default. Since 6.3 it skips the first image; page builders may not. In the Image block remove loading="lazy" for the hero, or exclude it in your speed plugin.',
      'lcp-slow': 'Exclude the hero image from lazy loading, preload it, and check the speed plugin (WP Rocket, LiteSpeed Cache) for delayed CSS that hides the first screen.',
      'meta-desc': 'Yoast / Rank Math box under the editor → Meta description. Without an SEO plugin WordPress outputs none.',
      'title': 'Settings → General → Site Title, and the SEO plugin\'s title template.',
      'lang': 'Settings → General → Site Language.',
      'og-image': 'Yoast / Rank Math → Social tab → Facebook image. Set a default in the plugin\'s Social settings.',
      'canonical-staging': 'Settings → General → WordPress Address and Site Address must be the live domain. Then search-replace the database (WP-CLI or a plugin).',
      'link-staging': 'Search-replace the staging host in the database (WP-CLI: wp search-replace old.host new.host).',
      'favicon': 'Appearance → Customize → Site Identity → Site Icon (512×512).',
      'tracker-before-consent': 'Load GA / Pixel through the consent plugin (Complianz, CookieYes) or Site Kit with Consent Mode, not pasted into header.php.',
      'cookie-before-consent': 'Move tracking snippets into the consent plugin\'s script blocker, then rerun the Consent check.',
      'no-consent': 'Install a consent plugin (Complianz, CookieYes) and let it block scripts until Accept.',
      'legal-missing': 'Settings → Privacy creates a Privacy Policy page. Link it in the footer menu (Appearance → Menus or the Footer template part).',
      'script-blocking': 'Most come from plugins. Use the speed plugin\'s Defer JS option, or dequeue the script on pages that don\'t need it.',
      'heavy-script': 'Find the plugin that adds it (the URL usually has /wp-content/plugins/<name>/). Load it only where needed (Asset CleanUp, Perfmatters).',
      'unused-code': 'Plugins often load everywhere. Unload per page with Asset CleanUp or Perfmatters.',
      'font-display': 'Self-host Google Fonts (theme.json fontFace or a plugin) and set font-display: swap.',
      'robots': 'Settings → Reading → "Discourage search engines" adds noindex and a blocking robots.txt: untick it on the live site.',
      'sitemap-broken': 'The SEO plugin builds the sitemap: exclude or redirect the page, then clear the plugin\'s cache.',
      'form-spam': 'Turn on the form plugin\'s honeypot, reCAPTCHA or Cloudflare Turnstile.',
      'sec-header': 'Add headers on the server or CDN (Cloudflare) or via a headers plugin; WordPress itself sends none.',
      'skip-link': 'Block themes add one automatically; classic themes need it in header.php: <a class="skip-link screen-reader-text" href="#main">Skip to content</a>.',
      'year-old': 'Edit the footer template part; use a dynamic year block or shortcode instead of typed text.',
      'jquery-dupe': 'A plugin or theme enqueues its own jQuery. Remove that copy and depend on WordPress\'s jquery handle.',
    },
    shopify: {
      'h1-missing': 'Online Store → Themes → Customize → the section with the main heading: set its heading tag, or edit the section .liquid file.',
      'img-alt': 'Products → product → media → Add alt text. For theme images: Customize → the image setting → Alt text.',
      'img-oversized': 'Use image_url with a width (e.g. | image_url: width: 1600) and image_tag with widths for srcset in the theme code.',
      'name': 'Icon buttons (cart, search, menu) live in the theme sections: add aria-label in header.liquid or the snippet.',
      'label': 'Edit the form snippet in the theme: every input needs a <label for>. Placeholders alone don\'t count.',
      'contrast': 'Customize → Theme settings → Colors: change the colour scheme once for every section.',
      'focus-indicator': 'Theme settings or base.css: :focus-visible { outline: 2px solid currentColor; outline-offset: 2px }.',
      'lcp-lazy': 'In the hero section\'s Liquid, render the first image with loading: \'eager\' and fetchpriority: \'high\'.',
      'lcp-slow': 'Eager-load the hero, remove unused apps (each adds scripts), and check Online Store → Themes → speed report.',
      'meta-desc': 'Products / pages / collections → Search engine listing → Edit → Description. Home: Online Store → Preferences.',
      'title': 'Search engine listing → Page title; home page in Online Store → Preferences.',
      'og-image': 'Online Store → Preferences → Social sharing image.',
      'canonical-staging': 'Settings → Domains → set the live domain as primary, so canonicals stop using .myshopify.com.',
      'link-staging': 'Search menus, pages and theme code for "myshopify.com" links and switch them to relative URLs.',
      'favicon': 'Customize → Theme settings → Logo → Favicon.',
      'tracker-before-consent': 'Use Shopify\'s Customer Privacy API: Settings → Customer privacy → cookie banner, and load pixels through Customer events.',
      'cookie-before-consent': 'Move pixels from theme.liquid into Settings → Customer events, which respects the consent banner.',
      'no-consent': 'Settings → Customer privacy → Cookie banner: turn it on for the regions you sell to.',
      'legal-missing': 'Settings → Policies: generate the policies and add them to the footer menu (Online Store → Navigation).',
      'script-blocking': 'Usually an app or code pasted into theme.liquid <head>. Remove leftover app snippets after uninstalling apps.',
      'heavy-script': 'Online Store → Apps: remove apps you don\'t use; uninstalled apps can leave code in theme.liquid.',
      'unused-code': 'Apps load on every page. Check each app\'s settings for page targeting, and remove leftover snippets.',
      'robots': 'Shopify generates robots.txt; customise it only through robots.txt.liquid in the theme.',
      'sitemap-broken': 'Shopify builds /sitemap.xml: unpublish the item or add a URL redirect in Online Store → Navigation → URL Redirects.',
      'form-spam': 'Online Store → Preferences → Spam protection: turn on hCaptcha for contact and signup forms.',
      'year-old': 'Footer section in Customize, or use {{ \'now\' | date: \'%Y\' }} in the footer Liquid.',
    },
    framer: {
      'h1-missing': 'Select the main heading → right panel → Text → Tag: H1.',
      'h1-extra': 'Select the extra heading → Text → Tag: H2. Check components and CMS pages too.',
      'img-alt': 'Select the image → Image → Alt text. For CMS images, set Alt Text on the CMS field.',
      'name': 'Select the icon link → Accessibility → Label (Framer\'s aria-label).',
      'contrast': 'Change the colour style in Assets → Colors so every use updates.',
      'lcp-lazy': 'Select the hero image → Image → Loading: Eager.',
      'meta-desc': 'Site Settings → General → Description, and per page: Page Settings → Description.',
      'title': 'Page Settings → Title.',
      'og-image': 'Site Settings → General → Social Preview, or per page.',
      'canonical-staging': 'Connect your domain in Site Settings → Domains and make it primary; Framer then canonicalises to it.',
      'link-staging': 'Replace pasted .framer.app/.framer.website URLs with page links (Link → Page).',
      'favicon': 'Site Settings → General → Favicon.',
      'tracker-before-consent': 'Use Framer\'s Cookie Banner component and put tracking in its consent-gated slots, not in Site Settings → Custom Code.',
      'no-consent': 'Insert → Cookie Banner, then move tracking code into it.',
      'script-blocking': 'Site Settings → Custom Code: move scripts to End of <body> and add defer.',
      'font-display': 'Framer serves its fonts with swap. Custom uploaded fonts: re-upload as WOFF2.',
      'robots': 'Site Settings → SEO → disable "Allow search engines to index" only on staging.',
      'year-old': 'Use a Code Component or the built-in Date variable instead of typed text.',
    },
    nextjs: {
      'h1-missing': 'Render one <h1> in the page component (app/…/page.tsx). Layout components shouldn\'t add another.',
      'img-alt': 'next/image requires alt: pass alt="" only for decorative images.',
      'img-oversized': 'Use next/image with sizes, e.g. sizes="(max-width: 768px) 100vw, 50vw", so the browser picks a smaller file.',
      'name': 'Add aria-label to icon-only <button>/<Link> in the component.',
      'label': 'Pair every input with <label htmlFor>; placeholders alone don\'t count.',
      'lcp-lazy': 'Give the hero next/image the priority prop (or preload + fetchPriority="high"); it is lazy by default.',
      'lcp-slow': 'priority on the hero image, server-render above-the-fold content, and move client-only widgets below it with next/dynamic.',
      'cls': 'next/image with width/height or fill + a sized parent; next/font to avoid font swap shifts.',
      'img-no-size': 'next/image needs width/height or fill inside a sized parent.',
      'meta-desc': 'export const metadata = { description: … } in the page or generateMetadata.',
      'title': 'export const metadata = { title: … }, with a title.template in the root layout.',
      'lang': '<html lang="en"> in app/layout.tsx.',
      'og-image': 'metadata.openGraph.images, or an opengraph-image.tsx file in the route.',
      'canonical-staging': 'Set metadataBase to the live URL and alternates.canonical; preview deployments should use noindex.',
      'link-staging': 'Use relative <Link href="/…"> instead of absolute preview URLs.',
      'favicon': 'Put icon.png / favicon.ico in the app folder.',
      'tracker-before-consent': 'Load analytics with next/script only after consent (strategy="afterInteractive" inside a consent check).',
      'script-blocking': 'Use next/script with strategy="afterInteractive" or "lazyOnload" instead of a raw <script> in the head.',
      'heavy-script': 'Load third-party scripts with next/script lazyOnload, or @next/third-parties.',
      'unused-code': 'Split client components with next/dynamic and check the bundle with @next/bundle-analyzer.',
      'font-display': 'next/font sets swap and self-hosts the files.',
      'robots': 'app/robots.ts: allow the live host, disallow preview deployments.',
      'sitemap-broken': 'app/sitemap.ts builds it: filter out drafts and redirected slugs.',
      'sec-header': 'headers() in next.config.js or middleware; on Vercel also vercel.json headers.',
      'year-old': 'new Date().getFullYear() in the footer component.',
    },
  };

  // guides for the platform checks below (the generic GUIDE lives above)
  Object.assign(GUIDE, {
    'wp-generator': { t: 'WordPress version shown in the page', why: 'The exact version tells bots which known vulnerabilities to try first.', fix: 'Remove the generator meta tag (remove_action(\'wp_head\', \'wp_generator\') or a security plugin) and keep WordPress updated.', wcag: null },
    'wp-xmlrpc': { t: 'XML-RPC endpoint advertised', why: 'xmlrpc.php is a common target for password guessing and DDoS amplification. Most sites don\'t need it.', fix: 'Disable XML-RPC (security plugin, or block /xmlrpc.php on the server) unless the Jetpack or mobile app needs it.', wcag: null },
    'wp-default-content': { t: 'WordPress sample content left', why: '"Hello world!", "Sample Page" or "Just another WordPress site" tell visitors the site isn\'t finished.', fix: 'Delete the sample post and page, and set a real tagline in Settings → General.', wcag: null },
    'wp-jquery-migrate': { t: 'jQuery Migrate loaded', why: 'A compatibility layer for old jQuery code, about 10 KB on every page. Modern themes don\'t need it.', fix: 'Test without it (a performance plugin can remove it), and update plugins that depend on it.', wcag: null },
    'wp-uncategorized': { t: '"Uncategorized" category is public', why: 'An "Uncategorized" archive looks unfinished and makes a thin page in search.', fix: 'Rename the default category in Posts → Categories and move posts into real categories.', wcag: null },
    'shop-powered': { t: '"Powered by Shopify" link is showing', why: 'Looks like a default theme and links visitors away from the store.', fix: 'Online Store → Themes → Edit default theme content → search "Powered by Shopify" and clear it, or remove {{ powered_by_link }} from the footer.', wcag: null },
    'framer-badge': { t: '"Made in Framer" badge is showing', why: 'Looks unfinished on a client site and links visitors away.', fix: 'Site Settings → General → turn off the Framer badge (paid plans).', wcag: null },
    'next-dev': { t: 'Development build is live', why: 'A dev build is slow, shows error overlays to visitors and exposes source code.', fix: 'Deploy the output of next build and run next start, never next dev.', wcag: null },
    'next-data-large': { t: 'Large page data (__NEXT_DATA__)', why: 'Everything in __NEXT_DATA__ is downloaded and parsed before the page becomes interactive.', fix: 'Return only the fields the page renders from getStaticProps / getServerSideProps, or move to the App Router with server components.', wcag: null },
  });

  // platform hygiene beyond Webflow (Webflow's own checks sit in scan()); add(cat, sev, el, msg, tag, kind)
  function platformChecks(add, mine, vis, text) {
    const linkText = re => [...document.querySelectorAll('a[href]')].filter(a => !mine(a) && vis(a) && re.test(text(a)));
    if (PLATFORM === 'wordpress') {
      if (/WordPress\s+\d/i.test(metaGen)) add('security', 'warn', null, `Generator meta tag: "${metaGen.slice(0, 40)}"`, null, 'wp-generator');
      const rpc = document.querySelector('link[rel="pingback"][href*="xmlrpc.php"], link[rel="EditURI"][href*="xmlrpc.php"]');
      if (rpc) add('security', 'warn', null, `Advertised in <head>: ${rpc.getAttribute('href').replace(/^https?:\/\//, '').slice(0, 60)}`, null, 'wp-xmlrpc');
      const hello = [...document.querySelectorAll('h1, h2, h3, .entry-title, .wp-block-post-title')].find(h => !mine(h) && /^Hello world!?$/i.test(text(h)));
      if (hello) add('content', 'warn', hello, 'Sample post "Hello world!"', 'Hello world', 'wp-default-content');
      const tag = [...document.querySelectorAll('.site-description, .wp-block-site-tagline, p')].find(p => !mine(p) && /^Just another WordPress site$/i.test(text(p)));
      if (tag) add('content', 'warn', tag, 'Default tagline "Just another WordPress site"', 'tagline', 'wp-default-content');
      linkText(/^Sample Page$/i).slice(0, 1).forEach(a => add('content', 'warn', a, 'Link to the default "Sample Page"', 'Sample Page', 'wp-default-content'));
      if (/jquery-migrate(\.min)?\.js/.test(srcs())) add('performance', 'warn', null, 'jquery-migrate.js is loaded', null, 'wp-jquery-migrate');
      const unc = [...document.querySelectorAll('a[href*="/category/uncategorized"]')].find(a => !mine(a) && vis(a));
      if (unc) add('content', 'warn', unc, 'Link to the "Uncategorized" archive', 'Uncategorized', 'wp-uncategorized');
    }
    if (PLATFORM === 'shopify') linkText(/^Powered by Shopify$/i).slice(0, 1).forEach(a => add('platform', 'warn', a, '"Powered by Shopify" in the footer', 'Powered by', 'shop-powered'));
    if (PLATFORM === 'framer') { const b = document.getElementById('__framer-badge-container'); if (b && b.getClientRects().length) add('platform', 'warn', b, '"Made in Framer" badge is showing', 'badge', 'framer-badge'); }
    if (PLATFORM === 'nextjs') {
      const nd = document.getElementById('__NEXT_DATA__');
      if (nd) {
        const n = nd.textContent.length;
        if (/"buildId"\s*:\s*"development"/.test(nd.textContent.slice(0, 4000)) && !LOCAL) add('platform', 'error', null, 'buildId is "development" on a public host', null, 'next-dev');
        if (n > 128 * 1024) add('performance', 'warn', null, `__NEXT_DATA__ is ${kb(n)} (Next.js warns above 128 KB)`, kb(n), 'next-data-large');
      }
    }
  }
