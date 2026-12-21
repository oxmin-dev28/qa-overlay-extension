---
name: PageReady landing
description: A workshop broadside in one black ink on manila, carved demands for a launch that works for everyone.
colors:
  manila-sheet: "#d4b98a"
  relief-ink: "#141210"
typography:
  display:
    fontFamily: "Rubik Dirt, Arial Black, Impact, sans-serif"
    fontSize: "clamp(3rem, 0.9rem + 5.6vw, 5.9rem)"
    fontWeight: 400
    lineHeight: 0.9
  headline:
    fontFamily: "Rubik Dirt, Arial Black, Impact, sans-serif"
    fontSize: "clamp(2.3rem, 1rem + 3.6vw, 4.4rem)"
    fontWeight: 400
    lineHeight: 0.92
  title:
    fontFamily: "Barlow Semi Condensed, Arial Narrow, Arial, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Barlow Semi Condensed, Arial Narrow, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "Barlow Semi Condensed, Arial Narrow, Arial, sans-serif"
    fontSize: "0.92rem"
    fontWeight: 700
    letterSpacing: "0.06em"
  small:
    fontFamily: "Barlow Semi Condensed, Arial Narrow, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
rounded:
  none: "0px"
spacing:
  gutter: "clamp(18px, 3.6vw, 48px)"
  section: "clamp(64px, 9vw, 120px)"
  rule-heavy: "5px"
  rule-thin: "2px"
components:
  button-solid:
    backgroundColor: "{colors.relief-ink}"
    textColor: "{colors.manila-sheet}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 26px"
    height: "56px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.relief-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 26px"
    height: "56px"
  button-outline-hover:
    backgroundColor: "{colors.relief-ink}"
    textColor: "{colors.manila-sheet}"
---

# Design System: PageReady landing

## Overview

**Creative North Star: "The Workshop Broadside"**

Every page is one sheet of manila pulled from one black block. Headings are carved demands ("No tracking before consent", "A person still checks"), set in caps that look cut with a gouge; reading text is a plain condensed sans in the same ink. The product is shown printed into the sheet: screenshots go grey and multiply into the paper, so the extension reads as part of the poster rather than a glossy mockup pasted on top.

The look was picked by Vlad on 2026-12-21 from three first-viewport sketches, after a yellow "inspection record" design and an earlier cloud draft were rejected. It refuses the dev-tool landing: dark hero, gradient, glass, laptop mockups, rounded card grids.

**Key Characteristics:**
- One ink, one paper, no greys and no second colour.
- Carved caps only for demands and short labels, never for reading text.
- Thick rules frame everything; nothing is rounded.
- One carved figure on the site: the Tab key in the home hero. On phones it keeps its size, sits after the action and runs off the sheet's right edge.

## Colors

One relief ink on manila; hierarchy comes from size, weight and rule thickness, never from tint.

### Neutral
- **Manila Sheet** (#d4b98a): the ground of every page, with a fixed paper-grain texture (SVG fractal noise at 22% alpha).
- **Relief Ink** (#141210): all text, rules, figures and solid controls. Contrast on the sheet is 9.9:1, so every text size passes AA.

### Named Rules
**The One Ink Rule.** If something needs emphasis, make it bigger, heavier, solid or framed, never a different colour. Severity in the product's own marks (▲ Blocker, ◆ Should fix, ○ Polish) is carried by shape, so it survives in one ink.

**The Flood Rule.** One sheet per page may be flooded solid ink with manila type (the home page's seven-step checklist, the cookie page's "same check in one pass"). The primary action is the only other solid block in a viewport.

## Typography

**Display Font:** Rubik Dirt (OFL), carved heavy caps with gouge texture. **Body Font:** Barlow Semi Condensed 500 and 700 (OFL). Code and selectors use the system monospace stack.

### Hierarchy
- **Display** (Rubik Dirt 400, clamp 3rem to 5.9rem, line-height 0.9, uppercase): the home demand only.
- **Headline** (Rubik Dirt 400, clamp 2.3rem to 4.4rem, 0.92): one demand per section; subpage titles use clamp 1.9rem to 5.4rem and hyphenate at 320 px.
- **Title** (Barlow 700, 1.3rem): row heads, step titles, FAQ questions.
- **Body** (Barlow 500, 1.125rem on phones, 1.25rem from 900 px, line-height 1.5, max 64ch).
- **Label** (Barlow 700, 0.92rem, uppercase, 0.06em tracking): field captions and row labels; buttons use the same face at 1 to 1.15rem.
- **Small** (Barlow 700, 1rem): nav, tags, footer links, the small masthead button.
- **Sheet titles** (Rubik Dirt): closing demand clamp 2.6rem to 5.2rem; subpage titles clamp 1.9rem to 5.4rem; the FAQ side title clamp 2.3rem to 3.4rem; prose headings clamp 1.9rem to 2.7rem; carved logotype 1.75rem (1.4rem under 760 px).

## Layout

Single column inside a 1320 px wrap with a fluid gutter (18 to 48 px). Sections stack as sheets separated by a 5 px rule, 64 to 120 px of padding each. Two-column splits (5fr / 6fr) start at 1000 px; ruled row lists switch to three columns at 900 px. Breakpoints in use: 720, 760, 900, 1000 px. No horizontal scroll at 320 px or at 200% zoom (720 px).

## Elevation & Depth

Flat. No shadows anywhere; depth is the carved key's hatched side face and the weight of the rules.

## Shapes

Square corners everywhere. Rules: 5 px for frames, section edges and list heads, 2 px between rows, 2 px dashed for scope notes. Printed screenshots sit in a 5 px frame with a ruled caption strip.

## Components

- **Solid block button**: ink fill, manila caps label, min height 56 px (44 px small in the masthead). The block (fill and 4 px border) is a ::before passed through the shared `#cut` SVG filter (fractal noise, displacement 4), so its edges are cut while the label stays crisp. Pressed: moves 2 px down. Focus: 4 px outline in the current ink colour, offset 4 px.
- **Outline block button**: the same cut block with a 4 px border and no fill; the block floods solid on hover or press.
- **Key caps** (`kbd`): a 2 px cut outline with a 4 px base, through the same filter.
- **Masthead**: carved logotype left, caps nav, small solid "Add to Chrome" block, 5 px rule under.
- **Demands strip**: three carved demands, each a link to its section; a demand floods solid on hover.
- **Correction notice**: 5 px frame, a flooded head with the problem name, then ruled caption and entry rows; the platform fix is underlined 4 px.
- **Printed screenshot**: `filter: grayscale(1) contrast(1.06)` and `mix-blend-mode: multiply` inside a 5 px frame. Full-page shots get a crop on the panel at 760 px and below. Encode AVIF only at even pixel dimensions: Chromium paints odd-sized AVIFs from `sips` blank.
- **FAQ**: native details elements, ruled rows, a drawn SVG plus and minus (4.5 px round-capped strokes), never text glyphs.

## Do's and Don'ts

### Do:
- **Do** keep every colour to #141210 on #d4b98a.
- **Do** write headings as short demands and set them in Rubik Dirt caps.
- **Do** print product screenshots into the sheet (grayscale plus multiply) and give each a real text description.
- **Do** keep the only motion the Tab key press on page load, off under reduced motion.

### Don't:
- **Don't** set reading text, captions or anything under 28 px in Rubik Dirt.
- **Don't** add a second colour, a gradient, a shadow or a rounded corner.
- **Don't** add more carved figures than one per page.
- **Don't** add tracking scripts or third-party fonts: the site must pass PageReady's own Consent check.
