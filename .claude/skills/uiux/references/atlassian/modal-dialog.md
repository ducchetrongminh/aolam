# Modal dialog
Source: atlassian.design/components/modal-dialog/usage · read 2026-12-12 · pictures: img/modal-dialog-anatomy, Do-*, Dont-*

- One immediate task or a decision needing a response; blocks the page. Invasive: use sparingly. Small info + controls: popup.
- Parts: title (h1, required), ✕ close in header (always), body, footer with buttons.
- Footer buttons right-aligned; primary on the right of secondary. Don't: left or middle, primary on the left.
- Primary label mirrors the title ("Fork repository" for "Fork <repo>", "Select" for "Select a template").
- Keep it simple: one task, short body, little scrolling, no horizontal scroll. Don't: tabs, big tables, long forms.
- Never open a dialog from a dialog.
- Close by: ✕, Esc, click outside, Cancel/Close (optional).
- Focus: close button → first field or text → secondary → primary; on close back to the trigger.
- Severity not by colour alone; label warning and error icons.
- Control labels start with an action verb ("Choose a user").
