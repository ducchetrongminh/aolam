# Button
Source: atlassian.design/components/button/usage · read 2026-12-12 · pictures: img/button-*

- One primary button per page or area. Others: secondary or link. Don't: two blue buttons side by side.
- Button = action on this page (submit, close). Link = go to another page. Don't swap `<button>` and `<a>`.
- Don't disable buttons (esp. submit): keep pressable and explain via validation. Disabled = not focusable, no reason shown. No tooltip on disabled; essential info never only in a tooltip (not on mobile).
- Label: sentence case (not Title Case or ALL CAPS), short, no punctuation, no articles ("Reset password", not "Send a password reset email").
- Specific verb + object ("Delete", "Discard"), not Yes/No. Same word as dialog text and heading (dialog says discard → button "Discard", not "Delete").
- Icon only if meaning is well known. Compact size for tight spaces.
- Position: primary matches group alignment. Right for modals and short focused tasks; left for full-page forms and long pages; centre only login and benefit modals.
