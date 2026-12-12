# Other design systems (only when the PO asks, or Atlassian has no answer)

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
