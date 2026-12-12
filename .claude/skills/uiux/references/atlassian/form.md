# Form
Source: atlassian.design/components/form/usage · read 2026-12-12, re-read live 2026-12-12 · pictures: img/form-*, character-counter-*

- Collect and submit info (settings, create an item). Short title; optional short description.
- One column. Group related fields in sections with a short heading. Few fields; drop optional ones; smart defaults (from known data), not random ones.
- Every input has a visible label above it: noun, concise, no verb ("Description", not "Add a description"). No placeholder as label or for key info; use helper text. Exception: search field with icon + accessible label.
- Required: red * after label and legend, wording exactly "Required fields are marked with an asterisk *" (translate faithfully), under title/description. Never * without legend.
- Mask passwords (toggle to show).
- Field width matches expected content (75, 150, 250, 350, 500 px).
- Buttons: one primary for the main action, link-style Cancel. No reset, no several actions. Label = action in heading ("Log in" / "Log in", not "Submit"). Show progress (spinner) while submitting. Placement: single page left, modal right, login centre.
- Never disable submit; show validation text instead. Validate inline, on blur; errors under field with icon, replace helper text, clear when fixed. Autofocus first field; autofill tokens; persist on refresh; mobile keyboard matches type.
- Destructive: confirm dialog stating the consequence and requiring an explicit final confirmation (checkbox or typed phrase); keep Cancel and the primary button enabled and show validation if the confirmation is missing.
- Long forms: steps, or reveal conditional fields progressively.
- Character counter (real-time count of characters used) for a field with a max and/or min length; helper text under label.
