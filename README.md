<div align="center">

# QA Overlay

**See every issue on a page. One click.**

A bookmarklet that outlines accessibility and quality problems right on the page:
heading order, missing alt text, low contrast, links that go nowhere, sideways scroll, leftover placeholder copy.
Works on any site, staging or live. Nothing to install, nothing sent anywhere.

<img src="docs/overlay.png" alt="QA Overlay panel next to a page with problems outlined in red and amber" width="100%">

</div>

## Install

Two ways. The **Chrome extension** is the full version:

| | Extension | Bookmarklet |
|---|---|---|
| Full WCAG 2.2 A/AA rule set ([axe-core](https://github.com/dequelabs/axe-core)) | ✓ | basic checks only |
| Quality checks (oversized images, dead links, overflow, leftover copy) | ✓ | ✓ |
| Zoom 400% (real browser zoom) | ✓ | — |
| Large text (Chrome's real font-size setting) | ✓ | — |
| Text spacing (WCAG 1.4.12) | ✓ | ✓ |
| Works on sites with a strict CSP (GitHub, banks, many SaaS apps) | ✓ | — |
| Keyboard shortcut | Alt+Shift+Q | — |

### Chrome extension (recommended)

1. Download this repo (or `dist/qa-overlay-extension.zip` and unzip it).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `extension` folder.
4. Pin it: puzzle icon in the toolbar → pin **QA Overlay**.
5. On any page, click the icon or press **Alt+Shift+Q**. Same again to turn it off.

Permissions: `activeTab` and `scripting` (run only on the tab you click, only when you click), `debugger` (per-tab Large text and user-setting emulation — Chrome shows a bar while it's in use), `storage` (last-run comparison). Site audit asks for access to one site at the moment you start it (`optional_host_permissions`). It can't see any site until you click it on that tab. Works in Chrome, Edge, Arc, Brave and other Chromium browsers.

### Bookmarklet


1. Open `index.html` (or the hosted install page).
2. Drag the green **QA Overlay** button to your bookmarks bar. No bar? ⌘⇧B on Mac, Ctrl+Shift+B on Windows.
3. Open any page and click the bookmark. Click it again, or press Esc, to remove it.

## An auditor, not just a highlighter

- **Score out of 100** with a verdict, plus a bar showing where the problems are by category.
- **Page map** down the side of the panel: the whole page as a strip, every issue as a dot at its real position, a frame for what's on screen. Click a dot to jump there.
- **Grouped issues.** Category → type of problem ("Low colour contrast ×12") → each element. The explanation appears once per type, not twelve times.
- **How to fix** on every type: why it matters and who it affects, the fix, **where to fix it in Webflow** (which panel, which field), and the WCAG reference.
- **Page audit tab:** title and description length, indexing (catches a forgotten `noindex` on live sites), canonical, social image, H1, requests, page weight, heaviest images, load time, DOM size, detected libraries (Webflow, GSAP, Finsweet, Lumos, Client-First, GTM, HubSpot…), fonts, and a clickable heading outline.
- **Copy report** groups everything the same way, with the fix and Webflow steps under each type.

## Beyond automated checks

| Tab / tool | What it does |
|---|---|
| **Reader** | The page as a screen reader announces it: landmarks, headings, links, buttons, fields and images in reading order, with rotor-style filters. Nameless items in red. |
| **Keyboard** | Tabs through every focusable element: numbers the Tab order on the page, flags elements with no visible focus and Tab stops that land on something invisible. |
| **Breakpoints** *(extension)* | Scans at 1440, 991, 767 and 479 using this tab's zoom, so media queries respond like a real screen of that width. Click a width to open its full scan. |
| **Whole site** *(extension)* | Reads `sitemap.xml` (or the page's links), audits every page in a minimized window and builds one site report: average score, most common problems ("on 12 of 12 pages — probably a shared component"), SEO warnings, per-page scores. Asks for access to that one site at click time. |
| **Compared with last run** *(extension)* | "21 → 20 · 1 fixed" under the score, per page and per site. Click it for the list of what was fixed and what's new. |
| **Vision** | Protanopia, deuteranopia, tritanopia, greyscale and blur filters on the page. |
| **User settings** *(extension)* | Reduced motion (and lists CSS animations that keep running), dark mode, Windows forced colors, print view. |
| **Export** | A standalone HTML report with score, screenshot (extension), every issue with its fix and Webflow steps, page audit, keyboard and breakpoint results. "Save as PDF" button inside. |

Everything that changes the page — zoom, Large text, user settings, vision, spacing — affects **only this tab** and is undone when you close the overlay or leave the page.

## Test tools

Buttons at the top of the panel. Each one changes the page, then rescans it.

- **Zoom 400%** sets the real browser zoom on this tab (1280 px window → 320 px viewport). Anything flagged under *Overflow* now fails WCAG 1.4.10 Reflow. Only this tab, and it resets when you leave the page.
- **Large text** sets this tab's default font size to Chrome's *Large* (20 px instead of 16) through the DevTools protocol. Unlike a CSS trick, it also moves `em`-based media queries, exactly like it does for real users. Only this tab; Chrome shows its "debugging" bar while it's on.
- **Text spacing** applies the WCAG 1.4.12 test (line height 1.5, letter spacing 0.12em, word spacing 0.16em, 2em after paragraphs). Look for clipped or overlapping text.

Closing the overlay always undoes all three.

## What it checks

In the extension, the full axe-core WCAG 2.2 A/AA rule set runs first (it's the engine behind axe DevTools and Lighthouse's accessibility score). The checks below add what axe doesn't cover, and replace the basic ones in the bookmarklet.

| Check | What gets flagged |
|---|---|
| **Headings** | Outline of H1–H6 on the page, no H1, extra H1, skipped levels (H2 → H4), empty headings |
| **Images** | Missing `alt`, and files far bigger than their displayed size (a 2880 px file shown at 640 px) |
| **Links & buttons** | No accessible name (icon-only, empty), `href="#"` or empty links that go nowhere |
| **Contrast** | Text below WCAG AA (4.5:1, or 3:1 for large text) |
| **Forms** | Fields with only a placeholder and no label |
| **Overflow** | The exact elements that cause sideways scroll, only when the page really scrolls sideways |
| **Layout** | Text cut off by its box, text spilling out of it, overlapping text or controls, tap targets under 24×24 px |
| **Leftover text** | Webflow defaults ("This is some text inside of a div block.", "Button Text"…) and Lorem ipsum |
| **Page** | Missing `lang`, `<title>`, meta description, duplicate ids |

Red is an error, amber a warning, the green dashed outline shows heading structure.
Click an item in the panel to scroll to it. **Copy report** puts a Markdown list on your clipboard, ready for a ticket, a PR or an AI assistant:

```
QA report: https://example.webflow.io/
2026-11-26 · 4 errors, 4 warnings

## Images (2)
- [error] Image has no alt attribute. Add alt text, or alt="" if decorative.  `section > div.demo > img`
- [warn] Oversized: 3200px file shown at 418px. Resize to ~836px.  `section > div.demo > img`
```

## Built to avoid false alarms

A checker people stop trusting is worse than none. So:

- **Contrast is skipped, not guessed,** when text sits on a background image, gradient, video, a `::before` overlay or an absolutely positioned image layer (the usual Webflow pattern).
- **Screen-reader-only text** (`sr-only`, clipped) is ignored for contrast.
- **Overflow** is only reported when the page actually scrolls sideways, and only the outermost culprit, not every child.
- **Overlap** ignores layers placed on purpose (absolute/fixed/sticky, transforms: text swappers, cookie banners, sticky headers), content hidden in collapsed `<details>` and anything clipped away by a parent.
- **Webflow tabs, sliders, lightboxes and dropdowns** are not reported as placeholder links.
- Add `data-qa-ignore` to any element to exclude it and everything inside.

Tested on a fixture page with 17 planted issues and 8 traps (all 17 found, no traps hit) and on live Webflow sites.
A full scan of a 3,600-element page takes about 35 ms.

## Good to know

- It's a fast first pass, not a full audit. Keep using axe and a real screen reader before launch.
- Sites with a strict Content-Security-Policy can block the bookmarklet (not the extension). Webflow sites don't block either.
- It never changes the page. The panel and markers live in a Shadow DOM, so the site's CSS can't break them and they can't break the site.

## Development

```bash
node build.mjs     # overlay.js → dist/bookmarklet.txt, index.html, extension/overlay.js, dist/qa-overlay-extension.zip
```

`overlay.js` is the whole tool. `test/fixture.html` has the planted issues and traps. Serve the folder (for example `python3 -m http.server`) and run the overlay on it.

## License

MIT. The extension bundles [axe-core](https://github.com/dequelabs/axe-core) under MPL-2.0, unmodified (`extension/vendor/`).

<div align="center"><br>Built by <b>Vlad Lypystii</b></div>
