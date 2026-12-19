# QA Overlay — design research

Date: 2026-12-19. What we studied before the design pass on branch `design-pass`. Scope: floating ~400px shadow-DOM side panel that audits the host page. Every pattern below was read on the cited page unless marked **unverified**.

## What this pass applied

Tokens and type from section 3; verdict line, priority counters as the one filter, grouped rule rows with counts, hover-to-preview and click-to-show, panel that moves off the element it covers (2.4.11), command menu (Raycast, Linear), Undo instead of confirm, quiet upsell only after a hand-off (Silktide). Review log: [design-review.md](design-review.md).

---

## 1. References

### Vercel Toolbar (a11y audit, layout shifts, menu)
- **Sleeps by default.** The toolbar "will not run any tools in the background" until clicked or activated by shortcut; it auto-activates only when a link needs a tool (e.g. a comment link). Preferences: *Always Activate*, *Start Hidden*, per-tool on/off. https://vercel.com/docs/vercel-toolbar
- **Count badge next to the menu entry** (number of a11y issues; number of layout shifts). Panel opens on the right with filters *All / Critical / Serious / Moderate / Minor* (axe impact levels). https://vercel.com/docs/vercel-toolbar/accessibility-audit-tool
- **Hover markup → highlight element on page; click → log element to DevTools console.** Each issue is a dropdown with explanation + WCAG link. Same doc.
- **"Start Recording"** captures issues from ephemeral states (hover/focus) while you interact; persists across reloads/navigation in that tab. Same doc.
- **Layout shifts:** each entry shows impact, responsible element, description; hover highlights; double-click or "Replay selected shift"; multi-select replay; `Esc` stops. Opt-out attribute `data-allow-shifts`. https://vercel.com/docs/vercel-toolbar/layout-shift-tool
- **Drag to either side, snaps, position remembered.** Menu has search, per-tool custom shortcuts ("Record shortcut…"). https://vercel.com/docs/vercel-toolbar

### Microsoft Accessibility Insights for Web (FastPass, Tab stops)
- **Framed as a fast path:** FastPass = automated checks + Tab stops, "less than five minutes"; Assessment = full WCAG AA (~20 manual tests). https://accessibilityinsights.io/docs/web/overview/
- **Results header:** total failed instances, then rules with per-rule failure count. Expanding a rule shows *why it matters / examples / how to fix* and highlights that rule's instances on the page. https://accessibilityinsights.io/docs/web/getstarted/fastpass/
- **Visual helper toggle** shows/hides on-page highlighting globally.
- **Per-instance actions:** *Copy failure details*, *File an issue*; multi-select instances.
- **Tab stops visual language:** empty circle = current focus; numbered circles joined by arrows as you Tab; unreachable element = circle with "x" + dotted line (per image caption). Auto-detected failures are marked "needs human review" with Edit/Delete. Clicking a failure icon on the page opens a dialog: rule, WCAG SC, element path, fix, *Inspect HTML*, *Copy*, *File issue*. Same doc.

### Polypane (Accessibility panel, Outline panel)
- **Severity grouping + optional best-practice checks** (not strict WCAG failures); each issue tagged with WCAG version ("WCAG 2", "2.1 and up", "2.2"). https://polypane.app/docs/accessibility-panel/
- **Hover → scrolls element into view and highlights; inspect icon → Elements panel.** Reload button to re-check a fix; copy whole issue. Same doc.
- **Outline panel views** (headings, landmarks, links, media, forms, focus order, a11y tree) via a dropdown; "Show issues" on by default flags problems inline in each view (multiple H1, skipped levels, duplicate landmarks). https://polypane.app/docs/outline-panel
- **Per-view "Show overlay"**; focus-order overlay draws a trail and **red numbers for stops that go against reading direction**; warns on positive `tabindex`. Same doc.
- **Expensive tracking is opt-in per tab** ("track" → "tracking"). Links: broken-link check auto up to 100, then a manual button. Same doc.

### WAVE (WebAIM)
- **Summary counts by category:** errors, contrast errors, alerts, features, structure, ARIA. https://webaim.org/blog/tips-for-getting-the-most-out-of-wave
- **Icon clutter is a real problem** (author cites ARIA icons outnumbering others by 1000+); fix = Details tab checkboxes to hide icon groups/types, or show only one class (e.g. low-contrast only). Same.
- **Reference panel per icon:** user impact, how to fix, resources, WCAG SC. Code panel docks at bottom; clicking an icon scrolls code into view. Same.
- **Contrast tab:** eyedropper for colours WAVE can't detect (text on images/gradients); "Desaturate page" for colour-only information. Same.

### Silktide Toolbar (free extension)
- **Lives in Chrome's native side panel** — "sits right beside your page instead of on top of it." https://silktide.com/toolbar/
- **Issues grouped by priority, filter by WCAG version + level; each shows SC + instance count ("Text contrast · 3 instances"); "Click an issue to jump to it on the page."** Same.
- **Simulations "apply real conditions to your live page"**: 8 colour-blindness types, impaired vision, dyslexia; focus-order markers with lines; contrast checker with eyedropper and normal/large/graphics results. Same.
- **Upsell without nagging:** free, "no trial", no account; footer notes free = one page at a time, paid = every page automatically; sign-in syncs approve/ignore decisions. Same.

### Webflow Audit panel (Designer)
- **Two visual severities:** red square = critical, yellow triangle = moderate (shape + colour, not colour alone). https://help.webflow.com/hc/en-us/articles/33961313088531
- **Target arrow per issue** jumps to the element/asset/setting; duplicate-ID issue lists every instance. Same.
- **Dismiss with a "silenced bell"**, temporary or permanent; dismissed issues stay recoverable behind a disclosure. Same.
- **`Alt/Option + U` expands/collapses all.** Bulk "Generate alt text" at panel top. Documented gaps: doesn't check contrast, components, CMS-bound images — a differentiation opportunity for QA Overlay. Same.

### Chrome DevTools Issues panel
- **Toolbar icon tinted red/yellow/blue by highest severity.** Each issue: headline, description, AFFECTED RESOURCES (count beside headline), "learn more" links; resources open in Elements/Network/Sources. https://developer.chrome.com/docs/devtools/issues
- **Group by kind:** Page Errors / Breaking Changes / Improvements. **"Hide issues like this"** → a "Hidden issues" section with Unhide. Third-party noise toggle in the action bar. Same.

### Storybook a11y addon
- **Three buckets: Violations / Passes / Incomplete** ("confirm manually because they could not be checked automatically"). Highlight toggle; clicking a highlighted element opens a popover with details. Test modes `off / todo / error`. https://storybook.js.org/docs/writing-tests/accessibility-testing

### axe DevTools extension (Deque)
- Guided tests put "up front and center" on the splash screen; launching one also runs automated tests. Export/save/share issues. Pro upsell via free trial; downgrade to free after trial. Cross-domain iframes can't be highlighted (acknowledged limitation). https://www.deque.com/blog/axe-devtools-updates-ui-improvements-edge-browser-extension-and-a-brand-new-structure-intelligent-guided-test/
- Severity naming critical/serious/moderate/minor is axe-core's impact scale (confirmed via Vercel's doc above); Deque's own extension UI layout **unverified**.

### VisBug (Chrome Labs)
- **Single-letter tool keys** (H hue, L position, V move, F font); `Tab` = next sibling, `Enter` = into/out of group, `Shift+Enter` = parent. Hover shows a "metatip"; `Opt+click` pins it. Tag label above selection. https://medium.com/dev-channel/visbug-101-749f26a485c8

### Figma Dev Mode annotations
- Annotations bind to real properties and move with them; auto-placed beside the target with a max distance; clamp to window edge so they stay visible. **Hide-until-selected was tried and dropped** because developers missed annotations. https://www.figma.com/blog/annotations-in-dev-mode/

### Linear
- 2024 redesign: themes moved from HSL to **LCH**, 98 variables/theme reduced to **3 inputs: base, accent, contrast**; contrast input generates high-contrast themes; less accent blue in neutrals; text/icons darker in light, lighter in dark. Inter Display for headings, Inter for body (sizes not given). https://linear.app/blog/how-we-redesigned-the-linear-ui
- **Contextual command menu:** shows "all actions applicable to your view or selection"; opens next to the invoking element, behaves like a dropdown but keeps search + keyboard. https://linear.app/changelog/2019-10-07-contextual-command-menu
- **`?` opens a searchable shortcuts sheet.** https://linear.app/changelog/2021-03-25-keyboard-shortcuts-help
- Empty states / list density specifics: **unverified** (not read).

### Raycast
- **`⌘K` Action Panel** lists every action for the selected item; `Enter` runs the first (primary) action without opening it; fuzzy "Search for actions…" flattens sections; **shortcuts shown right-aligned on every action**; `Esc` backs out of submenus. https://manual.raycast.com/action-panel
- Redesign: action panel became a **full-width bottom bar** — left: current title + inline toast; right: context actions with shortcuts "so users learn shortcuts over time". Opt-in **Compact Mode**. Principles "fast, simple, and delightful". No sizes published. https://www.raycast.com/blog/a-fresh-look-and-feel

### Vercel Geist design system
- Colour: 10 scales (backgrounds, gray, gray-alpha, blue, red, amber, green, teal, purple, pink), 10 steps each, 100–1000. **100–300 component bg (default/hover/active), 400–600 borders (default/hover/active), 700–800 high-contrast bg (800 hover), 900 secondary text/icons, 1000 primary text/icons.** gray-alpha only where background must show through. P3 on capable displays. https://vercel.com/geist/colors
- Type tokens are named by px size: heading-72…14, label-20…12 (+mono), copy-24…13 (+mono), button-16/14/12 (12 only inside inputs). Line-heights/weights not published on the page (**unverified**). https://vercel.com/geist/text

### Radix Colors / Radix Themes
- 12-step scale roles: 1 app bg, 2 subtle bg, 3 element bg, 4 hover, 5 active/selected, 6 non-interactive borders, 7 interactive borders, 8 strong borders + **focus rings**, 9 solid, 10 solid hover, 11 low-contrast text, 12 high-contrast text. Step 11 on step 2 ≥ APCA Lc 60; step 12 ≥ Lc 90. Sky/Mint/Lime/Yellow/Amber step 9 need dark text. https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale
- Space scale: 4, 8, 12, 16, 24, 32, 40, 48, 64 px; global scaling 90–110%. https://www.radix-ui.com/themes/docs/theme/spacing
- Type scale (size/line-height): 12/16, 14/20, 16/24, 18/26, 20/28, 24/30, 28/36, 35/40, 60/60; letter-spacing tightens with size (+0.0025em at 12 → −0.025em at 60). https://www.radix-ui.com/themes/docs/theme/typography
- Radius: 6-step scale driven by `--radius-factor`, options none/small/medium/large/full; px values not on page (**unverified**). https://radix-ui.com/themes/docs/theme/radius

### Material 3 motion
- Durations: short 50/100/150/200, medium 250/300/350/400, long 450–600 ms. Easing: standard `cubic-bezier(0.2,0,0,1)`, emphasized-decelerate `(0.05,0.7,0.1,1)`, emphasized-accelerate `(0.3,0,0.8,0.15)`. https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md
- M3 side-sheet width guidance: page redirected to M2 and was not read (**unverified**).

### Not researched / unverified
Arc browser, Pesticide, Sentry Spotlight UI (blog gave no UI detail: https://blog.sentry.io/sentry-for-development), Apple HIG side panels, Webby/Awwwards/Apple Design Award dev-tool winners. Golden Kitty 2024 Developer Tools: Supabase (winner), Cursor, bolt.new — no QA/a11y tool category. https://www.producthunt.com/golden-kitty-awards/hall-of-fame?year=2024

### Heuristics and WCAG for the panel itself
- **Nielsen's 10** (visibility of status, match real world, user control, consistency, error prevention, recognition over recall, flexibility/efficiency, minimalist design, error recovery, help). https://www.nngroup.com/articles/ten-usability-heuristics/
- **Fitts's law:** time depends on size and distance; label icons and make the whole labelled area clickable; screen edges act as infinite-size targets for mouse; invisible padding helps less than visible size. https://www.nngroup.com/articles/fitts-law/
- **Progressive disclosure:** defer advanced/rare features to secondary displays; the key is the right primary/secondary split; make the path to deeper levels obvious. (NN/g article rate-limited; Nielsen quotes via) https://ixdf.org/encyclopedia/progressive_disclosure.html
- **WCAG 2.5.8:** targets ≥ 24×24 CSS px, or undersized targets whose 24 px circles don't intersect others. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- **WCAG 2.4.11:** focused component must not be *entirely* hidden by author content; sticky bars and **non-modal dialogs are the typical failure**; for user-movable panels only the initial position counts. https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
- **WCAG 1.4.11:** UI components, states and focus indicators ≥ 3:1 against adjacent colours; hover is exempt. https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast
- 1.4.3 text contrast 4.5:1 normal / 3:1 large — standard WCAG values, page not re-read this session.

---

## 2. Patterns to adopt in QA Overlay

1. **Dormant until invoked.** Inject only a small launcher; run no scans until opened (or per-site "Always run"). — Vercel Toolbar, Polypane "track" opt-in.
2. **Launcher badge = Blockers count, tinted by worst severity** (red/amber/neutral), shape-coded too. — Vercel badge, DevTools Issues icon, Webflow square/triangle.
3. **Summary strip at top:** total + Blockers / Should fix / Polish chips that double as filters; category counts (A11y, SEO, Perf, Platform) below. — Vercel filters, WAVE summary, FastPass header.
4. **Group by rule, count instances** ("Images missing alt · 7"), expand to list instances; never one row per node by default. — FastPass, Silktide, DevTools affected-resources count.
5. **Hover row → outline element on page; click → scroll into view, pin highlight, dim rest of page.** Hover must not scroll (scroll-on-hover is disorienting in a 400px panel; Polypane does it, but scrolling on click is safer — judgment, unverified). — Vercel, Polypane, Silktide.
6. **One global "Show highlights" toggle plus per-category overlay toggles** to fight icon clutter. — FastPass visual helper, WAVE Details checkboxes, Polypane per-view overlays.
7. **Detail view order: What → Why it matters (who is affected) → How to fix (code snippet) → Where (element path + "Show on page" + "Inspect") → WCAG SC/version tag.** — FastPass rule detail, WAVE reference, Polypane WCAG tags.
8. **Third bucket "Needs review"** for axe `incomplete` and auto tab-stop suspicions, visually distinct from failures. — Storybook Incomplete, FastPass "needs human review".
9. **Dismiss = "Ignore this" / "Ignore all like this"**, with a recoverable "Ignored (n)" section; persist per URL. — Webflow silenced bell, DevTools Hidden issues.
10. **Tab-order overlay:** numbered circles joined by lines; red number when order goes against reading direction; ✕ for focusable-but-unreachable; current focus as hollow ring. — FastPass, Polypane, Silktide.
11. **Record mode for interactive states** (menus, hover, modals): "Record while I click around", persists across navigation in the tab. — Vercel recording.
12. **Simulations apply to the live page with one active at a time and a persistent "Simulation on: Deuteranopia · Stop" bar.** — Silktide, WAVE desaturate.
13. **Per-instance actions: Copy details, Copy as AI task, Add to report.** — FastPass Copy/File issue, Polypane copy.
14. **Re-check button scoped to one rule** after the user fixes something. — Polypane reload.
15. **⌘K / Ctrl+K action menu** scoped to the selected issue (Show on page, Copy fix, Ignore, Add to report) plus global commands (Run audit, Simulate…, Export); shortcuts right-aligned in every row; `Enter` runs the primary action. — Raycast, Linear contextual menu.
16. **`?` opens a searchable shortcut sheet; `J/K` or arrows move through issues, `Enter` open, `Esc` back/close, `H` toggle highlights** (key choices are recommendations, unverified as conventions beyond Linear/Raycast).
17. **Bottom action bar:** left = context/toast ("Copied to clipboard"), right = primary action + shortcut hint. Toasts live inside the panel, not on the host page. — Raycast redesign.
18. **Draggable panel that snaps left/right, remembers side, and auto-flips if the selected element is under it.** Also offer native Chrome side panel mode. — Vercel reposition, Silktide "beside, not on top", WCAG 2.4.11.
19. **Platform-aware "Fix in…" hints** (e.g. "Webflow: Element settings → Alt text") and cover what Webflow's Audit panel skips (contrast, components, CMS images). — Webflow Audit doc gaps.
20. **First run = one screen, one button ("Audit this page"), result in seconds, then a 3-item coach mark (filters, highlight, ⌘K).** Put full-site/Pro features as a secondary path, not a gate. — Accessibility Insights FastPass-first framing, axe "up front" guided tests.
21. **Upsell inline at the natural limit only:** e.g. under the results footer "Free checks this page. Pro checks every page and keeps history." Never modal, never mid-task. — Silktide footer.
22. **Scan cost transparency:** for heavy checks (broken links), auto-check first N then "Check remaining 240". — Polypane links.
23. **Stable progress states:** skeleton of summary chips while scanning + per-category status ("SEO ✓, Performance…"), so partial results show early. — Nielsen #1 (unverified as a pattern in cited tools).
24. **Annotations/highlights clamp to viewport edge and never hide until selected** — Figma Dev Mode finding.

---

## 3. Design token recommendations (proposals, derived from sources above)

**Type (panel is dense; base 13px)** — Inter or Geist Sans/Mono (font choice unverified for licensing in extensions):
| Token | Size/Line | Use |
|---|---|---|
| text-11 | 11/16, +0.01em, mono option | counts, kbd hints, tags (never sole carrier of meaning) |
| text-12 | 12/16 | metadata, WCAG tags, paths |
| text-13 | 13/18 | default body, issue titles (Geist copy-13/label-13 precedent) |
| text-14 | 14/20, 500 | section headers, detail title |
| text-16 | 16/24, 600 | panel title, empty-state headline |
| text-20 | 20/28, 600 | summary big numbers |
Set sizes in px inside shadow DOM (host page `rem` is unpredictable), but **scale with a user "Panel text size" setting (90–120%)**, mirroring Radix `--scaling`.

**Spacing:** 4-pt base, Radix values: 4, 8, 12, 16, 24, 32 (40/48 rarely). Row height 32px (list), 28px compact; panel padding 12–16px.

**Radii:** 4 (tags, kbd), 6 (buttons, inputs, rows), 8 (cards), 12 (panel shell), full (count pills). Radix px values unverified; these are proposals.

**Targets:** every icon button 28×28 visible (≥24×24 per 2.5.8), icons 16px; give icon-only controls tooltips with label + shortcut.

**Colour (Radix 12-step roles, light + dark pairs):** use `@radix-ui/colors` Slate/SlateDark as neutral; one accent (Indigo or Iris); semantic Red (Blocker), Amber (Should fix), Blue/Slate (Polish), Green (pass), Violet (Needs review).
- Panel bg = gray 1; cards/rows = gray 2; row hover = gray 4; selected row = accent 5 (+ 2px accent 9 left bar so selection isn't colour-only).
- Dividers = gray 6; inputs/buttons border = gray 7; hover border = gray 8.
- Text: primary gray 12, secondary gray 11 (Lc 60 on step 2 — check it also passes WCAG 4.5:1 for 12–13px text; unverified per hue).
- Severity chips: bg step 3, text step 11, icon step 9; solid buttons step 9 / hover 10 (amber/yellow need dark text).
- On-page highlight: 2px outline accent 9 + 4px outer halo at ~30% alpha; dim layer `rgba(0,0,0,.45)` with a cut-out (dim value unverified, test on light and dark sites). Use alpha scales for anything layered over the host page.
- Dark mode follows `prefers-color-scheme` by default with manual override; derive from same roles (Linear's base/accent/contrast idea; add a high-contrast option).

**Focus ring:** `outline: 2px solid accent-8; outline-offset: 2px` + inner 1px panel-bg gap so it stays ≥3:1 against both row bg and selected bg (1.4.11). Use `:focus-visible`. Never remove focus on Esc-close; return focus to launcher.

**Motion (M3 tokens):** hover/press 100ms standard `cubic-bezier(.2,0,0,1)`; row expand/collapse 200ms standard; panel open 250ms emphasized-decelerate `cubic-bezier(.05,.7,.1,1)`, close 200ms emphasized-accelerate `cubic-bezier(.3,0,.8,.15)`; scroll-to-element smooth only if `prefers-reduced-motion: no-preference`, else instant. Highlight pulse ≤ 2 cycles.

**Z-index / isolation:** `all: initial` on host, max z-index, `pointer-events` only on panel; never inherit host fonts.

---

## 4. Anti-patterns to avoid

- **Icon floods on the page** (WAVE's 1000+ icon case) — default to rule-level highlights on demand, not every node.
- **Panel that covers the focused element** — a non-modal overlay is the textbook 2.4.11 failure; auto-flip or offer side-panel mode.
- **Colour-only severity** — pair colour with shape/label (Webflow square vs triangle) and keep 3:1 for icons.
- **Hide-until-selected detail** — Figma dropped it because users missed information.
- **Running heavy scans on every page load uninvited** — Vercel and Polypane make background work opt-in.
- **Modal upsells or trial countdowns mid-audit**; locking already-visible results behind Pro.
- **Severity inflation** — mixing best-practice checks into Blockers; keep them in Polish/optional like Polypane's toggle.
- **One undifferentiated list mixing failures and "needs review"** — keep separate buckets (Storybook, FastPass).
- **Tiny 16px icon-only targets packed together** (Fitts, 2.5.8); unlabeled icons without tooltips.
- **Inheriting host-page CSS/rem sizes**, or toasts/menus rendered outside the shadow root.
- **Scroll-on-hover in a dense list** (judgment, unverified) and animation that ignores `prefers-reduced-motion`.
- **Dismissals with no way back** — always an "Ignored (n)" section.
