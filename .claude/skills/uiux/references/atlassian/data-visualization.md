# Data visualisation: chart, metric number, stat block
Sources: atlassian.design/foundations/color/data-visualization-color, foundations/typography (Metric), components/primitives/metric-text · read 2026-12-12 · pictures: img/data-vis-*, img/metric-text-*

Atlassian has **no chart, dashboard, stat-card or card-grid component**. Build them from tokens and the rules below.

## Metric number (key figure)
- Metric style = bold number for emphasis: large 28/32px, medium 24/28px, small 16/20px. Label under or beside it in body small; keep the label short ("19% complete").
- A metric may sit alone, over a progress/segment bar with a legend, or in the centre of a donut (large number + small label). Legend rows: swatch, label, count (badge-like chip on the right).

## Colour
- Roles: title and legend `color.text`; tick labels `color.text.subtle`; gridlines `color.border`; reference/threshold line `color.chart.neutral`; marks `color.chart.brand`.
- One colour by default. Add colours only to tell categories apart; at most 5–6 categories (group the rest).
- Highlight one value: neutral for the rest, brand for the one.
- Categorical: use `chart.categorical.1…8` in number order. When order can't be controlled (line charts) add another cue: **dash pattern or shape**, plus direct or legend labels.
- Status/severity colours (success, warning, danger…) only when meaning is the point; they are hard to tell apart, so add icon or label.
- Contrast: marks must reach 3:1 on the surface (WCAG 1.4.11). Adjacent colours do not reach 3:1 with each other: leave a gap or a white border.
- Don't put text on chart colours (needs 4.5:1): place labels beside the mark.
- Don't rely on colour alone: patterns, shapes, direct labels; offer the data as a table or text too.
- Hover/select: use the chart "hovered" tokens, or fade the rest with `opacity.disabled`.
- Sequential and divergent palettes: not supported.

## Our notes (not Atlassian)
- Metric size: Atlassian's 28px is small for older readers; use 32px+ and keep label 16px+ (constitution IX).
- The app has no chart tokens: pick brand green for the main series and a second colour that keeps 3:1 on white (not light gold).
