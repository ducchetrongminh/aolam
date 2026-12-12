# Progress bar
Source: atlassian.design/components/progress-bar/usage · read 2026-12-12 · pictures: img/progress-bar-*

- Shows progress of a system process (upload, save, load) when the percentage is known and the wait is long. Short waits: spinner.
- **Not for data visualisation** (e.g. share of work per person, attendance rate): build a custom component with chart colours (`data-visualization.md`).
- Give an aria label with the state ("5 of 10 files uploaded") and show the same text as helper text. Show a clear success state when done.
