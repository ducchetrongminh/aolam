# Lozenge
Source: atlassian.design/components/lozenge/usage · read 2026-12-12 · pictures: img/lozenge-*

- Use for a label that affects action or understanding: workflow status (In progress, Done), system state (Active, Disabled), priority (Urgent, P1), permission (Read only, Private), promo (New).
- Descriptive metadata that only classifies (Blog, Design): use a tag. Don't use a lozenge.
- Sentence case ("Off track"). Don't: Title Case, ALL CAPS.
- Colour: semantic colour (success, danger…) when the label has meaning; accent colours only for user-made labels. Don't use accent when meaning is fixed.
- Colour alone is not enough: clear label, plus icon if the icon is well known. Keep labels short: max 200px, then truncated (lozenge cannot be focused, truncated text is lost).
- Icons: one filled icon for the state that needs attention; filled icons on every row (see picture) kills emphasis.
- Optional trailing badge (score) only on semantic colours; don't mix semantics.
- Lozenge is not interactive. Need a dropdown (status switcher): lozenge dropdown trigger. Don't add click behaviour yourself.
