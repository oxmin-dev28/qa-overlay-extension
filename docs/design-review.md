# QA Overlay — design pass review log

Branch `design-pass` (off `launch-any-site`), Dec 19, 2026. Every round was done by separate agents that got the screenshots and the code, not the author's conclusions. Two of the three reviewers in each round drove the extension themselves in Chromium.

## Round 1 — after the first redesign

| Reviewer | Model | Verdict |
|---|---|---|
| Visual design | Fable | 6.5 / 10 (old design ≈ 5) |
| Code and accessibility | Opus | 15 findings, 4 verified bugs |
| UX heuristics, 2 task walkthroughs | Opus | 15 findings, 1 critical |

What it caught, and what changed:
- **Esc anywhere on the page closed QA Overlay** and threw away slow check results (pre-existing). Esc now acts only while focus is in the panel; the page keeps its own Esc.
- **Recheck said "Fixed" while 10 contrast issues were still there** when an axe run was in flight. `run()` now keeps the last axe results through quick rescans and resolves only when axe is done.
- **Ignore muted a Blocker type site-wide with no way back.** Toast with *Undo*.
- **Focus fell to `<body>`** after Recheck, the issue pager and the first-run card. Focus is restored across re-renders.
- **Command menu opened on 21 issues, actions out of sight.** Actions first, then the top five issues and "All N".
- **Pressed filters were 1.05:1 against their background** and opacity pushed counts below AA. Accent fill and ring; colours instead of opacity.
- **Ctrl+K didn't work on a Cyrillic layout.** Key position fallback.
- **Two rows both titled "Link or button without a name".** Link and button now have their own titles.
- Detail header sticky, verdict hidden in sub-views, `minimum_chrome_version` 111, reduced motion covers pseudo-elements, "Ready to launch" no longer shown while checks haven't run.

## Round 2 — after round 1 fixes

| Reviewer | Model | Verdict |
|---|---|---|
| Visual design | Fable | 6.5 / 10, "add a signature moment" |
| Code and accessibility | Opus | 12 findings, 1 high |
| UX heuristics, 3 task walkthroughs | Fable | 6.5 / 10 |

What it caught, and what changed:
- **Focus still dropped to the page after Enter on an issue, Back and Esc** (the row stayed connected but hidden). Restore now covers hidden panes; Back returns focus to the row you opened. Covered by e2e.
- **The health score pinned at 0** on any real page, so fixing a blocker showed no progress. New curve `100 · e^(−points/50)`: the demo page reads 9, and each fix moves it. (Pre-launch, so no stored history to keep comparable.)
- **Recheck on issues found by a check** (keyboard, forms, links…) only repeated the old result. It now re-runs that check; the button stays "Checking…" through re-renders.
- **A faded toast's Undo stayed a Tab stop, and the toast covered the focused footer buttons.** The toast lives inside the panel above the footer and is `inert` when hidden. `Z` runs its action.
- **The Page tab showed a green canonical while Issues called it a Blocker.** Both use the same rule now.
- **Two priority filters** (counters and a segmented control). The counters are the one filter.
- **Colour-contrast places were four lines of axe prose.** They render as data: ratio, both colours, the target.
- Markdown report speaks the panel's language (verdict, Blockers / Should fix / Polish, ignored count). Branding upsell appears only after the first hand-off; the Pro view shows free users how to give issues to an AI agent. Command menu gets a "This issue" group, Pro tags, no empty listbox. Layout-independent letter keys.

## Not changed, on purpose

- Score formula aside, the client HTML report (`extension/report.js`) keeps its own layout; it isn't part of this pass.
- Auto-close on a second Esc at the root, a "scanned at" timestamp and per-issue single-key actions were suggested; the command menu's "This issue" group covers the keyboard need for now.
