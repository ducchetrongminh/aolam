---
name: uiux
description: Pick a UI pattern for a screen or flow (add/assign/edit an item on a person or record, lists, empty states, forms, permission messages) from the reference design systems before designing it. Use when building or reworking a screen in this app, or when the PO says a screen feels wrong.
argument-hint: <screen or flow to design>
---

Design from proven patterns, not from scratch. Sources were read on 2026-12-07 and
2026-12-12 (text and pictures; re-read a page before leaning on a detail). Priority: **Atlassian (D) first**, the
others only when the PO asks or Atlassian has no answer. PO decision, 07/12/2026: "làm theo D".

## Sources: references first, fetch optional

Atlassian rules are saved in `references/atlassian/<component>.md` (rules only, 100-230
words each, source URL and read date in line 2). Read the file for the component you use, not all.
Pictures sit in `references/atlassian/img/`; open one only if a rule is unclear.

- A component has no file, or a detail is missing, or the PO asks to verify: run
  `node .claude/skills/uiux/scripts/fetch-atlassian.cjs <component> <outDir>` (renders the
  JS-only page with Chromium, prints text and saves images; plain WebFetch returns empty).
  Open the Do/Don't images before writing a rule from them; captions do not say everything.
- Fetch fails (timeout, empty): no retry loop. Use the saved file, say in the PR
  "Atlassian page not re-read, snapshot of <date> used".
- Fetch works and differs: follow the live page, update the file and its date in the same PR.
- New component: write `references/atlassian/<name>.md` in the same format (rules only: use,
  don't use, behaviour, content, accessibility) and add a row to the index below.
- Never block a design on a failed fetch.

## How to use

1. Name the job of the screen in one line (one purpose per screen).
2. Find the matching pattern below; start from Atlassian. Use Primer, Carbon or Polaris only
   if the PO asks, or the Atlassian rule is missing.
3. Draw the states first: read, edit, empty, refused/disabled, error, long list; phone and
   laptop. Mock as static HTML in the scratchpad, show the PO, then build.
4. If you deviate from the pattern, say what and why in the PR.

## D. Atlassian (atlassian.design) — default

Index (read the file, then design). Rules read 2026-12-12.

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
| Message next to a field or item | `inline-message.md` |
| Message for a section (restricted, warning) | `section-message.md` |
| Confirm or short task over the page | `modal-dialog.md` |
| Row actions, "more" menu | `dropdown-menu.md` |

All paths are under `references/atlassian/`. Notes that are ours, not Atlassian's:

- Empty-state CTA starts with a verb ("Thêm chức vụ"); few CTAs per page.
- No mobile-specific rules were found; the app's own rules apply (large tap targets).
- Spacing, colour, grid and type come from the app's Tailwind classes, not Atlassian tokens.

## A. Primer (primer.style) — on request

- **Token** (chip with ×): compact labels in a group, remove button optional; truncate with
  "+3" when space is short.
- **SelectPanel**: filterable pick (assignees, labels, members); a button next to the group
  opens it; single select closes on pick, multi select applies on Save; full screen on narrow
  viewports. **ActionMenu** only for short lists without search.

## B. Carbon (carbondesignsystem.com) — on request

- **Dropdown** = one of a few options; **combo box** = long or searchable list; **multiselect**
  = several. Two options: use radio buttons. On phones use the native select.
- Always a visible label; helper text under it.
- **Empty state** replaces the element that would show (table and headers too): positive
  title, one next step, primary button or link.
- **Add** inserts an existing object into a list; primary button in the toolbar.

## C. Polaris (shopify.dev/docs/api/polaris) — on request

- **Rows with actions**: one row per item, action in the last cell as a light button or
  menu; no primary button inside a list; destructive actions ask for confirmation.
- **Empty state**: heading, one primary action, optional secondary; hide the list when empty.
- Layout: single column unless many columns; design mobile first.

## Content rules that held across all four

- Say why something is unavailable, next to it ("đang là Phạm Thị Bình"), not in a generic note.
- Hide actions the viewer may not use; if shown, say why and what to do.
- Validate after the field is left; show all errors together; state requirements up front.
