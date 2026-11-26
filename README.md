<div align="center">

# QA Overlay

**A Chrome extension that audits any page in one click — and shows every problem right on the page.**

Full WCAG 2.2 A/AA check (axe-core), quality checks built for Webflow sites, keyboard and screen-reader views, breakpoint and whole-site audits, and a report you can hand to a client.

<img src="docs/overlay.png" alt="QA Overlay panel next to a page with problems outlined in red and amber" width="100%">

</div>

## Install

1. Download this repo (or `dist/qa-overlay-extension.zip` and unzip it).
2. Open `chrome://extensions`, turn on **Developer mode** (top right).
3. **Load unpacked** → pick the `extension` folder.
4. Pin it: puzzle icon → pin **QA Overlay**.
5. On any page: click the icon or press **Alt+Shift+Q**. Same again, or Esc, to close.

Works in Chrome, Edge, Arc, Brave and other Chromium browsers. After pulling an update, press ↻ on the extension card.

## What you get

**What to fix first.** Every problem type lands in one of three groups: **Blockers** (breaks something for real users or search — fix before launch), **Should fix**, and **Polish** (design consistency, Webflow hygiene, leftovers). *Overview* lists the top ones and the status of every check.

**One problem at a time.** Open a type to see why it matters, how to fix it, **where to fix it in Webflow**, the WCAG reference, and every place it occurs. Hover a place and the page dims around that element; click to scroll to it. Copy the selector, copy the whole issue for a ticket, or ignore it on this site.

**Inspect.** Press the crosshair (or `I`) and point at the page: each element shows its problems; click to open them.

**A quiet page.** Nothing is drawn on the site until you ask: the open issue type is outlined, or everything with *On page*.

**Keyboard.** `J`/`K` or arrows move through rows, `Enter` opens, `Esc` or `←` goes back, `/` searches, `I` inspects. The panel moves to either side (⇆), collapses to a bar with the counts, and follows the system light/dark setting.

| Category | Catches |
|---|---|
| WCAG A/AA | The full axe-core rule set: contrast, names, labels, ARIA, lists, landmarks, target size… |
| Headings | Outline, no/extra H1, skipped levels, empty headings |
| Images | Missing alt, files far bigger than displayed, no width/height (layout shift), big files without srcset |
| Links & buttons | No accessible name, `href="#"`, links to `.webflow.io` from the live site, same text → different pages, **broken links (404), redirects, dead external domains** |
| Forms | Placeholder-only fields, default "Email Form" name and messages, no reCAPTCHA / Turnstile / honeypot, Webflow success/error messages that aren't announced, field text under 16 px on phones (iOS zoom) |
| Layout | Cut-off text, text spilling out, overlapping elements, tiny tap targets |
| Keyboard | No visible focus (tested with real Tab presses, so :focus-visible styles count), focus on invisible elements, positive tabindex, missing or broken skip link, **Tab order that doesn't follow the layout** (CSS order, row-reverse, grid placement, absolute), **menus & modals** (focus moves in, Esc closes, focus returns, aria-expanded) |
| Motion | CSS and script animations (GSAP, Interactions, marquees) that keep moving with reduced motion on, autoplay video with no pause |
| Performance | **Slow LCP, layout shifts** — with the actual elements; a lazy-loaded LCP image, TTF/OTF fonts, no font-display: swap, too many font files, blocking scripts in head, jQuery twice, YouTube / Vimeo players loaded with the page |
| Overflow & reflow | The exact element causing sideways scroll |
| Leftover content | Webflow default copy, Lorem ipsum, an old © year |
| Webflow | Empty CMS lists, lists stuck at the 100-item cap, elements bound to empty CMS fields, auto-named classes (`div-block-12`), long class chains, classes nothing styles, inline styles in Embeds, first screen hidden by an Interactions initial state, `&zwj;` blank lines in Rich Text, canonical / og:url pointing to .webflow.io, the "Made in Webflow" badge |
| Design consistency | One-off font sizes, near-identical colours (#333 vs #343434) |
| Console & network | Failed requests, http:// on https, **JS and console errors from the first byte** (Reload & scan) |
| Tracking & cookies | GA, Meta Pixel, Hotjar, Clarity, LinkedIn, TikTok loading while the cookie banner is still open; trackers with no banner at all; two GTM containers, page_view sent twice |
| Page & SEO | lang, title, description, og:image, favicon & webclip, JSON-LD that doesn't parse, duplicate ids, **hreflang, robots.txt, sitemap URLs, soft 404, Webflow's default 404 text, style guide / `-copy` pages in the sitemap, slash duplicates** |

**Tabs**

- **Overview** — the counts, what to fix first, every check with its status and a *Run all*.
- **Issues** — every problem type, grouped by priority, with search and filters.
- **Checks**
  - **Keyboard** — real Tab presses; numbers the Tab order on the page. **Menus & modals** opens each one and checks it.
  - **Links** — checks every link on the page.
  - **Forms** — tries to send each form empty and with a wrong email (sending is always blocked): does it stop, is the error announced, are required fields marked.
  - **SEO files** — hreflang (codes, self-reference, return links), robots.txt (is this page blocked, Sitemap line), every sitemap URL (404, redirect, other domain).
  - **Breakpoints** — scans at 1440 / 991 / 767 / 479 and lists content that disappears at some widths; click a width to open it.
  - **Simulate** — Zoom 400%, Large text, Text spacing, reduced motion, dark mode, Windows forced colors, print, and colour-blindness / blur.
  - **Screen reader view** — the page as a screen reader announces it: landmarks, headings, links, buttons, fields, images, in order.
  - **Whole site** — audits every page from the sitemap and builds one site report: duplicate titles and descriptions, one share image on every page, pages nothing links to, http → https and www redirects, soft 404.
- **Page** — SEO (title/description length, a forgotten `noindex`, canonical, H1), requests, weight, heaviest images, detected libraries (Webflow, GSAP, Finsweet, Lumos, Client-First, GTM…), **Core Web Vitals of this visit** with the LCP element and what shifted, **share preview** as Slack, LinkedIn and Telegram would show the link, heading outline.

**Rescan vs Reload & scan** — *Rescan* checks the page as it is now (open menus, modals and form state stay, like axe DevTools). *Reload & scan* reloads and scans the fresh page: use it after publishing and for accurate LCP / layout shift. Shift-click bypasses the cache. If Chrome drops the tab access on reload, the icon shows ↻ — one click finishes the scan. *Reload & scan* also records console errors from the first byte (Chrome shows its debugging bar for a moment).

**Cookie consent** — check it in a private window: trackers that load before you answer the banner show up under Tracking & cookies.

**Ignore list** — ignore one place (⊘ next to it) or a whole type (*Ignore* in its header) on this site; counts and score update. The list sits at the bottom of Issues, with *Restore*.

**Compared with last run** — "21 → 20 · 1 fixed" under the score, per page and per site.

**Export** — a standalone HTML report (score, screenshot, every issue with its fix, page audit, keyboard and breakpoint results) with a *Save as PDF* button. **Copy report** puts the same as Markdown on the clipboard for a ticket or an AI assistant.

Everything that changes the page — zoom, large text, user settings, vision, spacing — applies to **this tab only** and is undone when you close the overlay or leave the page.

## Built to avoid false alarms

- Contrast isn't guessed over images, gradients, video or overlay layers.
- Overlap ignores intentional layers (absolute/fixed/sticky, transforms), collapsed `<details>` and clipped content.
- Overflow is reported only when the page really scrolls sideways, and only the culprit.
- Webflow tabs, sliders, lightboxes and dropdowns aren't reported as dead links; the modal test never clicks real navigation.
- `data-qa-ignore` on any element excludes it.

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Run on the tab you click, only when you click |
| `debugger` | Per-tab Large text and user-setting emulation, real Tab presses, console errors during Reload & scan. Chrome shows a "debugging" bar meanwhile |
| `storage` | Last-run comparison, ignore list |
| optional host access | Whole-site audit asks for access to that one site (and its http / www spellings) when you start it |

Nothing is sent anywhere.

## Limits

- Automated checks find part of the WCAG problems. Do a keyboard and screen-reader pass before launch.
- Many scripts read reduced motion only at load: turn it on, then *Reload & scan* (settings survive the reload). Scroll-driven animations only move when you scroll — check those by hand.
- External links are checked for "does the domain answer", not for exact status codes.
- Chrome pages (`chrome://`, Web Store) can't be audited by any extension.

## Development

```bash
node build.mjs   # zips extension/ into dist/qa-overlay-extension.zip
```

`extension/overlay.js` is the whole audit and panel, `background.js` the per-tab tools, `report.html/js` the site audit. `test/fixture.html` holds planted issues and traps.

## License

MIT. Bundles [axe-core](https://github.com/dequelabs/axe-core) under MPL-2.0, unmodified (`extension/vendor/`).

<div align="center"><br>Built by <b>Vlad Lypystii</b></div>
