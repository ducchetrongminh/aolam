# Inline edit

- Source: https://atlassian.design/components/inline-edit/usage
- Read: 2026-12-12 (rendered with Chromium; plain fetch returns empty, page is JS-rendered)
- Related: inline editable text field, text field, select, datetime picker, form

## What it is

Custom input that switches between read view and edit view on the same page.

## When to use

- Information is updated often, e.g. a work item page. No need to leave the page.
- Use instead of a form when the info may already exist and can be edited.
- Works with text field, select, datetime picker. Look changes with the input used.
- Simple editable text: use **inline editable text field** (recommended defaults).

## When not to use

- Inside a form. "Use inline edit for an editable field that is not part of a form."

## Parts

- **Read view**: label + field. Field is hidden and aligned with the label. Empty state: custom placeholder text allowed.
- **Edit view**: label + field + controls. Field snaps to column width, text stays aligned with label. Controls (save, cancel) at the end of the field (bottom right in LTR).
- Label: concise, sentence case, says what to enter.

## Rules

- Read view and edit view must have identical styling. Do not mix styles.
- Keyboard: Enter saves, Esc cancels. Mouse: controls always shown at the end of the field.
- Keep action buttons visible; content also saves on navigate-away, but that is not obvious.
- Large text areas: `keepEditViewOpenOnBlur = true` so unfinished work is not lost.
- Enough visual affordance that people see the field is editable.
- `placeholder` only for default values, never as the label.
- On a header or custom font: check font and box size line up.

## App notes

- Used for: edit a field on a person/record page (e.g. chức vụ, ghi chú). Not for the add-person form.
