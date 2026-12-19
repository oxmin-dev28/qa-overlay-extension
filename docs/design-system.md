# QA Overlay — design system

The panel lives in a shadow root on someone else's page, so every value is a token on `:host` in `src/overlay/07-ui.js`. Nothing inherits from the host page. Research behind each choice: [design-research.md](design-research.md).

## Colour

Radix Colors' 12-step roles (steps 1–2 backgrounds, 3–5 interactive fills, 6–8 borders, 9–10 solid, 11–12 text), light and dark pairs.

| Token | Role | Light | Dark |
|---|---|---|---|
| `--bg` / `--bg2` | panel / group header, cards | `#fff` / slate 2 | `#18191b` / `#1d1e21` (lifted above dark pages) |
| `--hv` / `--act` | hover / pressed | slate 3 / 4 | `#25272a` / `#2c2f33` |
| `--ln` / `--ln2` | dividers / button borders | slate 5 / 7 | slate 5 / 7 |
| `--ctl` | input borders, switch track | slate 9 (3:1 on the panel) | slate 9 |
| `--tx` `--tx2` `--mu` `--mu2` | text, from strongest to quietest | slate 12 … | slate 12 … |
| `--ac` / `--ac-s` | accent text / solid (Iris) | `#4c4cc9` / `#5b5bd6` | `#a8a4ff` / `#5b5bd6` |
| `--er` `--wa` `--po` `--ok` | Blocker, Should fix, Polish, passed: text on `*-bg` tints | Red 11, Amber 11, Blue 11, Green 11 | same roles |
| `--er-s` `--wa-s` `--po-s` `--ok-s` | severity icons and markers | step 9 (amber darkened to 3:1) | step 9 |

`node test/tokens.mjs` checks 72 pairs in both themes: text 4.5:1 (WCAG 1.4.3), borders, focus ring and severity icons 3:1 (1.4.11). CI runs it.

Severity is never colour alone (1.4.1): Blocker ▲ triangle, Should fix ◆ diamond, Polish ○ ring — in the counters, rows, group headers and on-page markers.

## Type

Inter / system UI, px inside the shadow root (the host page's `rem` is unpredictable).

| Token | Size | Use |
|---|---|---|
| `--t11` | 11 | badges, tags, uppercase labels in fix guides |
| `--t12` | 12 | metadata, row subtitles, counts |
| `--t13` | 13 | body, row titles (base) |
| `--t14` | 14 | counters, empty-state titles |
| `--t16` | 16 | verdict, detail title |

Numbers use `tabular-nums`.

## Space, radius, size

- Spacing 4 / 8 / 12 / 16 / 24 (`--s1`…`--s5`).
- Radius 4 tags · 6 buttons, rows · 8 inputs, segmented controls · 12 cards and the panel (`--r1`…`--r4`).
- Targets: icon buttons 28×28 (24×24 minimum, WCAG 2.5.8), rows ≥ 40 px, buttons 30 px (26 px small).

## Motion

Material 3: 100 ms hover and press, 200 ms state changes, 250 ms panel entry with emphasized decelerate `cubic-bezier(.05,.7,.1,1)`. `prefers-reduced-motion` turns every animation off; scrolling to an element is instant then.

## Focus

`:focus-visible` only: 2 px `--ring` outline; rows also get a 2 px bar on the left so the focused row reads in a long list. Text inputs use a border plus a 3 px soft ring.

## Patterns

- **Verdict first.** Under the header one sentence answers "can this page ship?" — *Not ready to launch / Almost ready / Ready to launch* — with the health ring and where the problems are.
- **Priority counters are the one priority filter** (`aria-pressed`; press again for all). The Issues tab has no second filter control.
- **Health score** `100 · e^(−points/50)`: a blocker type costs 7 points (+0.8 per extra place), anything else 2.5 (+0.3). One blocker ≈ 87; on a page with many problems every fix still moves it instead of sitting at 0.
- **One list, grouped by rule, instance count on the right** (Accessibility Insights, Silktide, DevTools).
- **Detail = why → fix → where on your platform → every place**, prev / next through the list you came from (Shift+J / Shift+K), Recheck without leaving (a check-owned issue re-runs its check). Colour-contrast places render as data: ratio, the two colours, the target.
- **Focus never falls to the page**: after Enter, Back, a command or a re-render, focus lands on the view's Back button or the row you came from.
- **Undo, not confirm**: Ignore and the panel's auto-move offer an action in the toast (`Z`); a hidden toast is inert.
- **Hover previews, click scrolls**; if the picked element ends up under the panel, the panel moves to the other side once (WCAG 2.4.11).
- **Command menu** `⌘K` / `Ctrl+K`: every action, check, simulation and issue type in one searchable list (Raycast, Linear).
- **One Esc closes one layer**: command menu → export menu → view → panel — and only while focus is in the panel; Esc on the page belongs to the page.
- **Pro is a quiet dashed line where it helps** — the branding line only after you first copied or exported a report — dismissible for 14 days; never a modal, never during a scan or the first run. The Pro view tells free users how to hand issues to an AI agent without paying.
