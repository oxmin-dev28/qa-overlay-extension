<div align="center">

# QA Overlay

**Pre-launch QA for any website in one click: accessibility, privacy, SEO and performance checks, shown right on the page.**

Full WCAG 2.2 A/AA (axe-core) · real keyboard test · cookie consent · Webflow, WordPress, Shopify, Framer, Next.js · whole-site audit · client report · tasks for your AI agent

![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![WCAG 2.2 AA](https://img.shields.io/badge/WCAG-2.2%20A%2FAA-2E7D32)
![axe-core](https://img.shields.io/badge/engine-axe--core-663399)
![No tracking](https://img.shields.io/badge/data-stays%20on%20your%20machine-111)
![License MIT](https://img.shields.io/badge/license-MIT-blue)

**[⬇ Download the zip](dist/qa-overlay-extension.zip)** · [Quick start](#quick-start-60-seconds) · [Use cases](#use-cases) · [Everything it catches](#everything-it-catches)

<img src="docs/img/hero.png" alt="QA Overlay panel on a landing page, problems outlined on the page" width="100%">

</div>

---

## Why

Lighthouse gives you a score. axe gives you a list. Neither tells you that the canonical still points to a staging domain, that GA fires before the cookie banner, that the menu traps focus, or that the hero text breaks when the client pastes a German headline.

QA Overlay runs **100+ checks in one click**, draws every problem **on the page itself**, explains **how to fix it and where on your platform**, and exports a report you can hand to a client, or a task list for your AI coding agent. No account, no server, nothing leaves your browser.

## Works on any site

QA Overlay detects the platform and adds its own checks and fix steps. Everything else runs on any site, hand-coded included.

| Platform | Detected by | Extra checks | Fix steps for |
|---|---|---|---|
| Webflow | `data-wf-site` | auto-named classes, CMS limits and empty bindings, Interactions hiding the first screen, `.webflow.io` canonicals, the badge, default form messages | Designer panels |
| WordPress | generator tag, `/wp-content/` | version in the page, XML-RPC advertised, "Hello world!" and other sample content, jQuery Migrate, public "Uncategorized" | block editor, Customizer, Yoast / Rank Math, common plugins |
| Shopify | `cdn.shopify.com`, checkout token | `.myshopify.com` canonicals and links, "Powered by Shopify" | theme editor, Liquid, admin settings |
| Framer | generator tag, `framerusercontent.com` | "Made in Framer" badge, `.framer.app` canonicals | Framer panels and settings |
| Next.js | `__NEXT_DATA__`, `/_next/` | development build on a public host, oversized `__NEXT_DATA__`, `.vercel.app` canonicals | `metadata`, `next/image`, `next/script`, `next/font` |
| Wix, Squarespace | generator tag | staging domains | generic steps |

## Free and Pro

Free is complete for one page: every check, every issue, the Markdown report and the HTML/PDF report.

| | Free | Pro |
|---|---|---|
| Checks on the page you're on, highlights, fix steps | ✓ | ✓ |
| Whole-site audit from the sitemap | first 10 pages | every page |
| Client report | QA Overlay branding | your name, logo, colour and contact |
| History | last run vs this run | every run per page, with what each one fixed and broke |
| Tasks for an AI agent | Markdown report | one task per problem with selectors, rendered HTML and the fix for your platform |

Pro is checked by a small licence server ([`server/`](server/)) that turns a paid Paddle transaction into a key.

## Quick start (60 seconds)

```text
1. Download dist/qa-overlay-extension.zip → unzip
2. chrome://extensions → Developer mode ON → Load unpacked → pick the folder
3. Open any site → press Alt+Shift+A (⌥⇧A)
4. Fix the 🔴 Blockers first → Export → send the report
```

## Use cases

<table>
<tr>
<td width="50%" valign="top">

### 🚀 Pre-launch QA for a client site
Open staging, **Run all** on the Checks tab, then **Whole site** for every page in the sitemap. Fix blockers, **Reload & scan** after publishing, **Export** the HTML/PDF report as proof of done.

</td>
<td width="50%" valign="top">

### ♿ Accessibility audit (WCAG 2.2, EAA)
Full axe-core rule set + things axe can't do: real Tab presses, focus hidden behind sticky headers, menus & modals, **Screen reader view** from Chrome's own accessibility tree, **▶ Listen** to the page.

</td>
</tr>
<tr>
<td valign="top">

### 🧩 Platform handoff hygiene
Auto-named classes (`div-block-12`), empty CMS bindings, the 100-item cap, Interactions hiding the first screen, `.webflow.io` links and canonical, default "Email Form" messages, the badge. Each issue says **where to click in the Designer**.

</td>
<td valign="top">

### 🍪 GDPR & legal before go-live
**Consent** check visits the page as a first-time visitor: GA, Meta Pixel, `_ga` / `_fbp` before the banner is answered. **Launch readiness** lists security headers, every cookie and third-party vendor, copies them as CSV for the cookie policy and DPA.

</td>
</tr>
<tr>
<td valign="top">

### 📱 Responsive & content stress
**Breakpoints** scans 1440 / 991 / 767 / 479. **Content stress** pastes 200-char titles, +40% German text, long words and empty CMS images, and shows only what broke. **Zoom 400%** and **Text spacing** for reflow.

</td>
<td valign="top">

### ⚡ Performance & SEO sanity pass
LCP element, layout shifts, scripts that block the main thread, unused JS/CSS, heavy images, font loading, title/description, `noindex` left on, hreflang, robots.txt, sitemap, soft 404, share previews for Slack / LinkedIn / Telegram.

</td>
</tr>
<tr>
<td valign="top">

### 🎫 Turning findings into tickets
**Copy** any issue (fix + platform steps + every selector) or **Copy report** as Markdown for Jira, Linear or an AI assistant. **Ignore** false positives per place or per site.

</td>
<td valign="top">

### 🔁 Regression check after edits
"51 → 54 · 3 new" under the counts: every run is compared with the last one, per page and per site, so you see what the last publish broke.

</td>
</tr>
</table>

## Launch checklist with QA Overlay

| Step | Where | Done when |
|---|---|---|
| 1. Scan the home page | Alt+Shift+A | 0 🔴 Blockers |
| 2. Interactive checks | Checks → **Run all** | Keyboard, Menus, Forms, Links green |
| 3. User settings | Checks → Simulate | Reduced motion, Dark mode, Zoom 400% clean |
| 4. Privacy | Checks → **Consent**, **Launch readiness** | No trackers before consent |
| 5. Every page | Checks → **Whole site** | No duplicate titles, orphan pages, soft 404 |
| 6. After publishing | **Reload & scan** on the live domain | LCP and console errors clean |
| 7. Hand off | **Export** → Save as PDF | Report sent to the client |

## Contents

[Install](#install) · [How it works](#how-it-works) · [Fix one problem](#fix-one-problem-at-a-time) · [Inspect](#inspect-any-element) · [Checks](#checks-that-need-a-click) · [Simulate](#simulate-users-settings) · [Page tab](#page-tab) · [Screen reader](#screen-reader-view) · [Reports](#reports-and-tickets) · [Everything it catches](#everything-it-catches) · [Keyboard shortcuts](#keyboard-shortcuts) · [Permissions](#permissions) · [Limits](#limits)

## Install

1. Download this repo, or just `dist/qa-overlay-extension.zip` and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. **Load unpacked** → pick the `extension` folder.
4. Pin it: puzzle icon → pin **QA Overlay**.
5. On any page: click the icon or press **Alt+Shift+A** (⌥⇧A on Mac). Click again, or press Esc while the panel has focus, to close. Esc on the page itself stays with the page, so you can test the site's own modals. Change it at `chrome://extensions/shortcuts`.

Works in Chrome, Edge, Arc, Brave and other Chromium browsers. After pulling an update, press ↻ on the extension card.

## How it works

Open the overlay and the page is scanned straight away. Every problem lands in one of three groups:

| Group | Means | Examples |
|---|---|---|
| 🔴 **Blockers** | Breaks something for real users or search. Fix before launch | Low contrast, image without alt, field without a label, canonical pointing to `.webflow.io` |
| 🟠 **Should fix** | Real problems, but the site still works | Skipped heading level, animation ignores reduced motion, a slow LCP |
| ⚪ **Polish** | Consistency and hygiene | One-off font sizes, `div-block-12` class names, an old © year |

<table>
<tr>
<td width="50%"><img src="docs/img/overview.png" alt="Overview tab: Fix first list and check status"></td>
<td><b>Overview</b> shows what to fix first and the status of every check, with <i>Run all</i>.<br><br><b>Issues</b> lists every problem type grouped by priority, with search (<code>/</code>) and a priority filter.<br><br>The page stays clean: nothing is drawn on the site until you open an issue or turn on <b>On page</b> (top screenshot) to outline everything.</td>
</tr>
</table>

## Fix one problem at a time

Open a problem type to see **why it matters**, **how to fix it**, **where to fix it on your platform**, the WCAG reference, and every place it occurs. Hover a place and the page dims around that element; click it to scroll there.

<img src="docs/img/detail.png" alt="Issue detail: low colour contrast, how to fix, in Webflow, places; the page dimmed around the hovered element" width="100%">

- **Copy** puts the whole issue (fix, platform steps, every selector) on the clipboard for a ticket.
- **Copy selector** next to each place.
- **Ignore** one place (⊘) or the whole type on this site, with *Undo* right away. Counts and score update; the ignore list sits at the bottom of Issues, with *Restore*, and the Markdown report says how many types were ignored.

## Inspect any element

Press the crosshair or `I`, then point at the page: each element shows its problems. Click to open them.

<img src="docs/img/inspector.png" alt="Inspector: hovering the H1 shows 'One-off font size — click for details'" width="100%">

## Checks that need a click

Some checks interact with the page, so they run when you ask, one at a time: while one runs, other checks, simulations and rescans wait. They live on the **Checks** tab.

<table>
<tr>
<td width="50%"><img src="docs/img/checks.png" alt="Checks tab with Keyboard, Menus & modals, Links, Forms, SEO files, Breakpoints"></td>
<td>

| Check | What it does |
|---|---|
| **Keyboard** | Real Tab presses through the DevTools protocol, so `:focus-visible` styles count. Finds missing focus styles, focus on invisible elements, positive tabindex, a broken skip link, Tab order that doesn't follow the layout |
| **Menus & modals** | Opens each one: does focus move in, does Esc close it, does focus come back, is `aria-expanded` right |
| **Links** | Every link: 404s, redirects, dead external domains |
| **Forms** | Sends each form empty and with a wrong email (sending is always blocked): does it stop, is the error announced |
| **SEO files** | hreflang, robots.txt, every sitemap URL, the 404 page |
| **Breakpoints** | Scans at 1440 / 991 / 767 / 479 and lists content that disappears at some widths |
| **Launch readiness** | What enterprise security and legal teams ask for: security headers (HSTS, CSP, clickjacking, nosniff, Referrer-Policy, Permissions-Policy, exposed server versions), every cookie with expiry and Secure / HttpOnly / SameSite, every third-party domain with its vendor. Cookies and third parties copy as CSV for the cookie policy and the DPA list |
| **Unused code** | Like DevTools → Coverage, on a fresh load in a background tab: how much of every JS and CSS file never runs. Big, mostly unused scripts go to Issues |
| **Content stress** | Swaps in the content clients really paste — 200-character titles, German-length text (+40%), unbroken long words, longer button labels, CMS cards without images — and lists only what that broke, per breakpoint. Click a width to see it live; nothing is saved, the CMS isn't touched |
| **Consent** | Visits the page as a first-time visitor in a background tab (this site's cookies and storage cleared; your tab isn't reloaded) and records every request and cookie before any click: GA or a pixel firing, or `_ga` / `_fbp` set, while the banner still waits = a GDPR risk for the client |

</td>
</tr>
</table>

After the keyboard test, **Show Tab order on the page** numbers every stop:

<img src="docs/img/keyboard.png" alt="Tab order numbers on the page next to the Keyboard check result" width="100%">

## Simulate users' settings

Turn a setting on and the page is rescanned under it. All of it applies to **this tab only**.

| Setting | Use it to find |
|---|---|
| **Reduced motion** | CSS and script animations (GSAP, Interactions, marquees) that keep moving |
| **Dark mode** | Unreadable text and invisible logos under `prefers-color-scheme: dark` |
| **Forced colors** | Missing icons, borders and focus in Windows high contrast |
| **Print** | Roughly what a PDF or printout looks like |
| **Zoom 400% / Large text / Text spacing** | Cut-off text and broken layouts (WCAG reflow and resize) |
| **Vision** | Protanopia, deuteranopia, tritanopia, blur |

<img src="docs/img/motion.png" alt="Reduced motion on: the logo marquee is outlined as 'Animation ignores reduced motion'" width="100%">

Reduced motion, dark mode, forced colors, print and Large text **stay on through reloads** in this tab until you turn them off or close the overlay, because many scripts read them only at page load. Chrome shows its "debugging" bar while they're on.

## Page tab

<table>
<tr>
<td width="50%"><img src="docs/img/page.png" alt="Page tab: SEO rows for title, description, indexing, canonical, social image, language, H1"></td>
<td>

- **SEO**: title and description length, a forgotten `noindex`, canonical, social image, language, H1
- **Performance**: requests, weight, heaviest images
- **Core Web Vitals of this visit**, with the LCP element and what shifted
- **Share preview**: how Slack, LinkedIn and Telegram show the link
- **Detected stack**: Webflow, WordPress, Shopify, Framer, Next.js, GSAP, Finsweet, Lumos, Client-First, GTM…
- **Heading outline**
- **Main thread at load**: which scripts kept the page busy while loading, in ms (Long Animation Frames) — what to cut first
- **Custom code**: every script with source, size, where it sits (head, body, Embed) and how it loads (blocking, async, defer); *Copy CSV*
- **Unused code** per file after the *Unused code* check
- **Security headers, cookies and third parties** after *Launch readiness*, with *Copy CSV*

</td>
</tr>
</table>

## Screen reader view

Checks → *Screen reader view* reads **Chrome's own accessibility tree** — the same names and roles VoiceOver and NVDA get — and lists landmarks, headings, links, buttons, fields, images and text in reading order. Filter it like the VoiceOver rotor (headings only, links only…).

<img src="docs/img/reader.png" alt="Screen reader view: landmarks, headings, links and images from Chrome's accessibility tree, the selected heading highlighted on the page" width="100%">

**▶ Listen** reads the page aloud the way a screen reader would ("Start free, button", "unlabelled image"), moving through the page and dimming everything around the current element. ◀ / ▶▶ step one item; click a row to hear it. Show a client how their site sounds without installing anything.

The voice is your browser's, not VoiceOver's. Before launch, do a short pass in the real thing: **⌘F5** on a Mac, then Tab through the page and use the rotor (**Ctrl+Option+U**) for headings, links and form controls.

## Reports and tickets

- **Export**: a standalone HTML report (score, screenshot, every issue with its fix, page audit, keyboard and breakpoint results) with a *Save as PDF* button. Hand it to a client.
- **Copy report**: the same as Markdown, for a ticket or an AI assistant.
- **Whole site** (Checks tab): audits every page from the sitemap and builds one report: duplicate titles and descriptions, one share image on every page, orphan pages, http → https and www redirects, soft 404.
- **Compared with last run**: "51 → 54 · 3 new" under the counts, per page and per site.

**Rescan vs Reload & scan.** *Rescan* checks the page as it is now; open menus, modals and form state stay. *Reload & scan* reloads and checks the fresh page. Use it after publishing, for accurate LCP and layout shift, and to catch console errors from the first byte. Shift-click bypasses the cache.

## Panel

<img src="docs/img/collapsed.png" alt="Collapsed panel: a bar with blocker, should-fix and polish counts" width="100%">

<table>
<tr>
<td width="50%"><img src="docs/img/dark.png" alt="Panel in dark theme"></td>
<td>

- Collapses to a bar with the counts (−)
- Docks left or right (⇆)
- Follows the system light/dark setting
- On phones it starts collapsed
- `data-qa-ignore` on any element excludes it from every check

</td>
</tr>
</table>

## Everything it catches

| Category | Catches |
|---|---|
| WCAG A/AA | The full axe-core rule set: contrast, names, labels, ARIA, lists, landmarks, target size… |
| Headings | Outline, no/extra H1, skipped levels, empty headings |
| Images | Missing alt, files far bigger than displayed, no width/height (layout shift), big files without srcset |
| Links & buttons | No accessible name, `href="#"`, links to `.webflow.io` from the live site, same text → different pages, broken links (404), redirects, dead external domains |
| Forms | Placeholder-only fields, default "Email Form" name and messages, no reCAPTCHA / Turnstile / honeypot, success/error messages that aren't announced, field text under 16 px on phones (iOS zoom) |
| Layout | Cut-off text, text spilling out, overlapping elements, tiny tap targets, layouts that break with long real-world content |
| Keyboard | No visible focus, focus hidden behind a sticky header, chat or cookie bar (WCAG 2.2 Focus Not Obscured), focus on invisible elements, positive tabindex, missing or broken skip link, Tab order that doesn't follow the layout, menus & modals |
| Motion | Animations that keep moving with reduced motion on, autoplay video with no pause |
| Performance | Slow LCP and layout shifts with the actual elements, scripts that block the main thread while loading, mostly unused JavaScript, a lazy-loaded LCP image, TTF/OTF fonts, no `font-display: swap`, too many font files, blocking scripts in head, jQuery twice, video players loaded with the page |
| Overflow & reflow | The exact element causing sideways scroll |
| Leftover content | Webflow and WordPress default copy, Lorem ipsum, an old © year |
| Platforms | WordPress version and XML-RPC exposed, sample content, Shopify and Framer badges, Next.js dev builds and oversized page data, staging domains of every platform. Webflow: empty CMS lists, lists stuck at the 100-item cap, elements bound to empty CMS fields, auto-named classes (`div-block-12`), long class chains, inline styles in Embeds, first screen hidden by an Interactions initial state, `&zwj;` blank lines in Rich Text, canonical / og:url pointing to .webflow.io, the "Made in Webflow" badge |
| Design consistency | One-off font sizes, near-identical colours (#333 vs #343434) |
| Console & network | Failed requests, http:// on https, JS and console errors from the first byte (Reload & scan) |
| Tracking & cookies | GA, Meta Pixel, Hotjar, Clarity, LinkedIn, TikTok loading before the cookie banner is answered; tracking cookies (`_ga`, `_fbp`, `_hj`…) set before consent; trackers with no banner; two GTM containers; page_view sent twice |
| Security | Missing security headers, exposed server versions, CDN scripts and styles without Subresource Integrity |
| Legal pages | No link to a privacy policy, an accessibility statement (required in the EU by the European Accessibility Act, expected by US enterprise buyers), a cookie policy when trackers run, an Impressum on German / Austrian sites |
| Custom code | The same script or inline snippet included twice, `console.log` / `debugger` left in inline scripts |
| Personal data | GET forms that put emails or passwords in the URL, links and URLs carrying emails or tokens, first-party cookies without Secure |
| Page & SEO | lang, title, description, og:image, favicon & webclip, broken JSON-LD, duplicate ids, hreflang, robots.txt, sitemap URLs, soft 404, Webflow's default 404 text, style guide / `-copy` pages in the sitemap, slash duplicates |

**Built to avoid false alarms:** contrast isn't guessed over images, gradients or video; overlap ignores intentional layers (absolute/fixed/sticky, transforms) and clipped content; overflow is reported only when the page really scrolls sideways, and only the culprit; Webflow tabs, sliders, lightboxes and dropdowns aren't reported as dead links.

## Keyboard shortcuts

Press `?` in the panel for this list.

| Key | Action |
|---|---|
| `Alt+Shift+A` (⌥⇧A) | Open / close the overlay |
| `Ctrl+K` (⌘K) | Command menu: every action, check, simulation and issue |
| `1` `2` `3` `4` | Overview, Issues, Checks, Page |
| `H` | Outline every issue on the page |
| `?` | Keyboard shortcuts |
| `J` / `K` or `↓` / `↑` | Move through rows |
| `Enter` | Open |
| `Shift+J` / `Shift+K` | Next / previous issue in the detail view |
| `R` | Rescan |
| `Z` | Undo (while the toast offers it) |
| `Esc` or `←` | Back, then close |
| `/` | Search issues |
| `I` | Inspect |

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Runs on the tab you click, only when you click |
| `debugger` | Per-tab Large text and user-setting emulation, real Tab presses, console errors during Reload & scan, the accessibility tree, cookie flags, the Consent check's background visit. Chrome shows a "debugging" bar meanwhile |
| `storage` | Last-run comparison and history, ignore list, report branding, settings that survive a reload |
| optional host access | Whole-site audit asks for access to that one site when you start it |

No page content or browsing data is sent anywhere. The only request to a server of ours is the Pro licence check: the key, when you activate it and once a week after.

## Limits

- Automated checks find only part of the WCAG problems. Do a keyboard and screen-reader pass before launch.
- Scroll-driven animations only move when you scroll. Check those by hand.
- External links are checked for "does the domain answer", not for exact status codes.
- Chrome pages (`chrome://`, the Web Store) can't be audited by any extension.

## Development

```bash
node build.mjs                 # builds extension/overlay.js from src/overlay/, zips extension/ into dist/
npm ci && npx playwright install chromium
npm test                       # scans the six fixture sites in test/fixtures and compares with test/snapshots
npm run test:update            # after an intended change in what a fixture should report
node server/test.mjs           # licence server: Paddle signature, keys, routes
node docs/shots.mjs            # README screenshots from docs/demo/
node docs/store.mjs            # Chrome Web Store screenshots and promo tile into store/
```

Edit `src/overlay/*.js`, never `extension/overlay.js`: the files are concatenated in name order into one content script (CI fails if the built file is out of date). `background.js` holds the per-tab tools and the licence check, `report.html/js` the site audit. `test/fixtures/` has one page per platform with planted problems; `docs/demo/` is the landing page used for screenshots. `CHROME_PATH=/path/to/chrome` makes the scripts use another Chromium.

## License

MIT. Bundles [axe-core](https://github.com/dequelabs/axe-core) under MPL-2.0, unmodified (`extension/vendor/`).

<div align="center"><br>Built by <b>Vlad Lypystii</b></div>
