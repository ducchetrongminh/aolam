---
name: uiux
description: Pick a UI pattern for a screen or flow (add/assign/edit an item on a person or record, lists, empty states, forms, permission messages) from the reference design systems before designing it. Use when building or reworking a screen in this app, or when the PO says a screen feels wrong.
argument-hint: <screen or flow to design>
---

Design from proven patterns, not from scratch. Priority: **Atlassian (D) first**, the others
only when the PO asks or Atlassian has no answer.

## Sources

Atlassian rules: `references/atlassian/<component>.md` (rules only; source URL and read date on
line 2). Read only the file you need. Pictures in `references/atlassian/img/`; open one only if a
rule is unclear.

- File missing, detail missing, or PO asks to verify: run
  `node .claude/skills/uiux/scripts/fetch-atlassian.cjs <component> <outDir>` (Chromium render;
  plain WebFetch returns empty). View the Do/Don't images before writing a rule from them.
- Fetch fails: no retry loop; use the saved file, say so in the PR. Never block a design on it.
- Live page differs: follow it, update the file and its date in the same PR.
- New component: add `references/atlassian/<name>.md` (rules only) and an index row below.

## How to use

1. Name the job of the screen in one line (one purpose per screen).
2. Find the matching file in the index below; start from Atlassian.
3. Draw the states first: read, edit, empty, refused/disabled, error, long list; phone and
   laptop. Mock as static HTML in the scratchpad, show the PO, then build.
4. If you deviate from the pattern, say what and why in the PR.

## D. Atlassian (atlassian.design) — default

| Need | File |
|---|---|
| Person: avatar, initials; tag people | `avatar.md` |
| Role, position, status label (read-only) | `lozenge.md` |
| Low-priority category, filter, topic | `tag.md` |
| Edit one field in place on a record | `inline-edit.md` |
| Pick one or many from a list | `select.md` |
| Add or create form, labels, validation, buttons | `form.md`, `text-field.md` |
| Primary, secondary buttons; labels; disabled | `button.md` |
| Nothing to show yet, first-use, no results | `empty-state.md` |
| Tick one or many; parent with children (partial state) | `checkbox.md` |
| Message next to a field or item | `inline-message.md` |
| Message for a section (restricted, warning) | `section-message.md` |
| Confirm or short task over the page | `modal-dialog.md` |
| Row actions, "more" menu | `dropdown-menu.md` |
| Icon in a square next to a noun (lối vào, thẻ) | `tile.md` |
| Count next to a label (chờ duyệt, số mới) | `badge.md` |
| A date set apart in a list or card | `date-label.md` |
| Title block at the top of a full page | `page-header.md` |
| Chart, key number (metric), stat block, dashboard colour | `data-visualization.md` |
| Progress of a system process (not data) | `progress-bar.md` |

Files are in `references/atlassian/`. Atlassian has no component for a dashboard, stat card, chart or card grid: assemble from tile, badge, date label and the chart rules in `data-visualization.md`; hubs and settings lists use the app's `NavRow`. Ours, not Atlassian's:

- Empty-state CTA starts with a verb ("Thêm chức vụ"); few CTAs per page.
- No mobile-specific rules were found; the app's own rules apply (large tap targets).
- Spacing, colour, grid and type come from the app's Tailwind classes, not Atlassian tokens.

## Other systems

Primer, Carbon, Polaris: `references/other-systems.md`, only on PO request or when Atlassian has no answer.

## Content rules (held across all systems)

- Say why something is unavailable, next to it ("đang là Phạm Thị Bình"), not in a generic note.
- Hide actions the viewer may not use; if shown, say why and what to do.
- Validate after the field is left; show all errors together; state requirements up front.
