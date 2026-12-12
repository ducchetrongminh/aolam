# Text field
Source: atlassian.design/components/textfield/usage · read 2026-12-12 · pictures: img/form-*, character-counter-*

- Enter or edit text (name, URL, email, search) in a form, modal, search or card.
- Parts: label above, left-aligned; input; helper text (optional) below.
- Visible label always; short. No placeholder (only search field with icon + accessible label). Critical info goes in label or helper text.
- Helper text: formats and examples, visible after typing; only where it clarifies.
- Don't put interactive elements inside the field (focus problems).
- Errors: validate on blur; error container `aria-live="polite"`; error replaces helper text.
- Character counter: max, min, or both.
