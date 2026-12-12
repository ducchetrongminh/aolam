# Inline message
Source: atlassian.design/components/inline-message/usage · read 2026-12-12 · pictures: img/inline-message-*

- In-context note: info, warning, error, confirmation. Icon (+ optional bold title) + message; clicking opens a popup with detail and links.
- Message max 5 lines, then truncated with … (not accessible). Keep shorter.
- Give it a title; icon-only is easily missed. No title: set `iconLabel` (for example when icon means error).
- Warning: before an action, say what happens if they go on, offer an alternative; inform, don't alarm. Already happened = error.
- Error: say what went wrong and next step; no technical detail; no blame ("we're having trouble connecting").
- Confirmation: confirm the outcome, then get out of the way; offer "View" for the new thing.
- Information: no action required.
- Lighter, auto-dismiss: flag. Data loss or system-wide: banner.
