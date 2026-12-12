---
name: uiux
description: Pick a UI pattern for a screen or flow (add/assign/edit an item on a person or record, lists, empty states, forms, permission messages) from the reference design systems before designing it. Use when building or reworking a screen in this app, or when the PO says a screen feels wrong.
argument-hint: <screen or flow to design>
---

Design from proven patterns, not from scratch. Sources were read on 2026-12-07 (text
only; re-read a page before leaning on a detail). Priority: **Atlassian (D) first**, the
others only when the PO asks or Atlassian has no answer. PO decision, 07/12/2026: "làm theo D".

## Sources: snapshot first, fetch optional

The rules below are the snapshot. Work from them offline; do not fetch to start.

- Fetch (WebFetch) only when a detail is missing from the snapshot or the PO asks to verify.
  Try the exact component page once (e.g. `https://atlassian.design/components/inline-edit`).
- Fetch fails (error, timeout, 403, empty/JS-only page): do not retry in a loop. Use the
  snapshot, and say in the PR "Atlassian page not re-read, snapshot of 2026-12-07 used".
- Fetch works and differs from the snapshot: follow the live page, then update the rule
  below and the "read on" date in the same PR.
- Never block a design on a failed fetch.

## How to use

1. Name the job of the screen in one line (one purpose per screen).
2. Find the matching pattern below; start from Atlassian. Use Primer, Carbon or Polaris only
   if the PO asks, or the Atlassian rule is missing.
3. Draw the states first: read, edit, empty, refused/disabled, error, long list; phone and
   laptop. Mock as static HTML in the scratchpad, show the PO, then build.
4. If you deviate from the pattern, say what and why in the PR.

## D. Atlassian (atlassian.design) — default

- **Person** is shown with an avatar (initials), name and email. Avatar tag is for people,
  teams, projects; use it in moderation, truncate long names with an ellipsis.
- **Roles / positions / status** are shown as lozenges (read-only labels, sentence case). Tags
  are for low-priority categories only, never for people or status.
- **Inline edit**: for data changed often, edit in place: read view and edit view look alike,
  Save and Cancel stay visible, controls sit at the end of the field. Not inside a long form.
- **Select**: always a visible label (not a placeholder), one-line options, order by
  usefulness, group only when every item fits a group.
- **Empty state**: 1-2 sentences, sentence case, one short CTA starting with a verb
  ("Thêm chức vụ"); few CTAs per page.
- No mobile-specific rules were found; the app's own rules apply (large tap targets).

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
