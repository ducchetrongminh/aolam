# Inline edit
Source: atlassian.design/components/inline-edit/usage · read 2026-12-12 · pictures: img/inline-edit-*

- Use for info updated often, on a record page; toggles read view ⇄ edit view in place. Use instead of a form when data may already exist.
- Not inside a form. Simple text: use inline editable text field.
- Read view: label + value, no box. Edit view: label + input in same column, controls (✓ save, ✕ cancel) under the end of the field, right side in LTR.
- Read and edit view must look identical (same font size, weight, layout). Only a border and the two buttons appear. Don't: smaller or lighter text in edit view.
- Keyboard: Enter saves, Esc cancels. Keep buttons visible; blur also saves but that is not obvious.
- Large text: keep edit view open on blur so unfinished work is not lost.
- Field must look editable. `placeholder` only for default values, never as label.
- Header or custom font: check font and box size line up.
