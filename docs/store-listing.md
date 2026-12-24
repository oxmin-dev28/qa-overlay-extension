# Chrome Web Store listing: PageReady

Live listing: https://chromewebstore.google.com/detail/pageready-accessibility-c/mepccjpepaobdpggeamhobodhpebggmb

Copy each block into the matching field of the developer dashboard.

## Item name (from manifest.json)

PageReady: Accessibility Checker & Website QA

## Summary (from manifest.json, 132 characters max)

Free pre-launch QA for any website: 100+ accessibility (WCAG 2.2), SEO, privacy and performance checks, outlined on the page.

## Description

PageReady is a free accessibility checker and pre-launch QA tool for websites. Press Alt+Shift+A on any page and it runs 100+ checks in a few seconds, outlines every problem right on the page and tells you how to fix it on your platform.

Built for web designers, developers and agencies who hand sites over to clients.

WHAT IT CHECKS
• Accessibility: full WCAG 2.2 A and AA with axe-core, plus checks automated tools usually skip: real keyboard presses, focus order, menus and modals, forms, zoom to 400%, larger text and text spacing.
• Color contrast of text and controls.
• SEO: titles, descriptions, headings, canonicals pointing at staging domains, hreflang, robots.txt, sitemap, the 404 page.
• Privacy: trackers and cookies that load before the consent banner.
• Performance: Core Web Vitals of your visit and unused JavaScript and CSS.
• Broken links, redirects and dead domains.
• Content stress: long titles, German-length text and empty CMS cards at every breakpoint.

FIX STEPS FOR YOUR PLATFORM
PageReady detects Webflow, WordPress, Shopify, Framer and Next.js and tells you where to fix each problem: the Webflow Designer panel, the WordPress block editor, the Shopify theme editor and so on. Hand-coded sites work too.

REPORTS
• Copy the report as Markdown for a ticket or an AI assistant.
• Export an HTML client report with a Save as PDF button.
• Audit the first 10 pages of a site's sitemap in one report.
• See what changed since your last check.

PRIVATE BY DESIGN
No account, no server, no tracking. Everything runs in your browser, and nothing you check is sent anywhere.

Made by Vlad Lypystii, a Webflow developer. Need a site built or fixed before launch? vladlypystii.com

## Category

Developer Tools

## Language

English

## Single purpose

PageReady checks the web page you are on for accessibility, SEO, privacy and performance problems before a site goes live, and shows how to fix them.

## Permission justifications

- **activeTab:** runs the check on the tab where the user clicks the toolbar button or presses the shortcut, and only then.
- **scripting:** injects the checking script and the results panel into that tab.
- **debugger:** used locally for checks Chrome offers no other API for: real keyboard Tab presses, larger-text and user-setting emulation, the accessibility tree, console errors during a reload, cookie flags and a first-visit consent check. Nothing is sent outside the browser. Chrome shows its debugging bar while it is active.
- **storage:** keeps the last result for comparison, the user's ignore list and panel settings on the device.
- **Host permissions (optional):** requested only when the user starts a whole-site audit, for that one site, to read its sitemap and pages.

## Remote code

No. All code ships in the package, including axe-core in `vendor/`.

## Data usage

PageReady collects no user data. Leave every data type unchecked.
The three certifications at the bottom of the form are for the publisher to confirm.

## Privacy policy URL

Until the landing page is live: https://github.com/oxmin-dev28/qa-overlay-extension/blob/main/docs/privacy.md

## Homepage and support

- Homepage: the GitHub Pages landing, once it exists. Until then, this repository.
- Support: https://github.com/oxmin-dev28/qa-overlay-extension/issues

## Graphics

- Screenshots (1280×800) and the promo tile (440×280) are in `store/`. Retake them with `node docs/store.mjs` when the panel changes.
- Icon: `extension/icons/128.png`.
