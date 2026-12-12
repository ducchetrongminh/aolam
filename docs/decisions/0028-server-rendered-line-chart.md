# 0028. Line chart on the unit home: server-rendered SVG and HTML, no chart library, no script

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner

## Context
Spec 015 shows "Sĩ số và hiện diện" for the last 13 weeks: two lines, a legend, an end-point number
per line, week gaps, readable on a 360 px phone and a 1280 px laptop. Constraints already decided:
no outside images, fonts or scripts, no new cookie (spec 015, spec 004, constitution VI, VIII);
Cloudflare Workers; pages are server-rendered Hono JSX with Tailwind (ADR 0007); text at least
16 px (constitution IX); chart rules of `.claude/skills/uiux/references/atlassian/data-visualization.md`
(contrast 3:1, not colour alone, labels beside marks, data also as text).

A chart drawn as one fixed SVG scales its text with the width: 13 px text in a 360-unit box is
about 11 px on a phone and about 22 px on a laptop.

## Options
1. **Server-rendered: SVG only for the lines, HTML for every label and marker.** The SVG uses
   `preserveAspectRatio="none"` and `vector-effect: non-scaling-stroke`, so lines stretch to the
   card and keep their width. Axis numbers, week labels, end-point markers and numbers are HTML
   positioned by percentage, so text stays 16 px. Plus a visually hidden table with the 13 weeks.
   - Pros: no dependency, no script, works with scripts off, text size exact, unit-testable as
     pure functions (points in, markup out).
   - Cons: we own about 100 lines of layout code; no hover tooltips (not needed by spec 015).
2. **A chart library in the browser (Chart.js, uPlot).**
   - Pros: tooltips, animation, many chart types.
   - Cons: a dependency and 60 to 200 kB of script on a page for elderly users on phones; canvas
     text is not accessible by default; needs script allowance and testing in e2e; more than the
     spec asks.
3. **One fixed-size inline SVG with text inside** (the mock's first version).
   - Pros: simplest markup.
   - Cons: text size changes with width (above); needs a script to re-measure, which the mock did.

## Decision
Option 1.

## Consequences
- New pure module `src/line-chart.tsx`; no new package.
- Marks and the second series colour are added to the Tailwind theme (`--color-chart-2`, at least
  3:1 on white). Tooltips and a longer range can be added later without changing the data.
- If a later spec needs several chart types or interaction, revisit option 2.
