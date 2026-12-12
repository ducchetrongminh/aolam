# 0035. How an AI uploads a file to the unit's Drive

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #121)

## Context
Spec 017 (PO, 2026-12-12): the AI may upload a file into the right folder, after a preview and a
confirm, and cannot read files back. On the web the browser sends the file straight to Google by
resumable upload; the Worker only starts the session and verifies the result (ADR 0024, option 3), and
compression of images and scanned PDFs runs in the browser (ADR 0025). An AI app speaks MCP: JSON text
in a tool call. It can pass bytes only as text (base64) it has itself produced, so what an AI can upload
is limited by its own output size, its context, and the body limit of the connector (1 MB in ADR 0030).
Workers free plan: 10 ms CPU, no big bodies in memory (ADR 0009).

## Options
1. **File as base64 inside the tool call, Worker forwards it to Drive.** Pros: works in every AI app;
   fits the preview/confirm shape; no new endpoint. Cons: small files only; base64 decode and the Drive
   request use CPU and memory in the Worker; the AI must hold the whole file in its output.
2. **A one-time upload URL the AI's own code sandbox sends the file to** (`PUT /ai-upload/<token>`). Pros:
   no size limit from the MCP body; bytes need not pass through the model's output. Cons: works only in
   AI apps whose sandbox has network access to our host (often blocked); a new unauthenticated-looking
   endpoint to secure; Worker must stream to Drive.
3. **A hand-off link for the person's browser**: the tool returns the web folder page; the person picks
   the file there (compression and resumable upload as today). Pros: no bytes through AI or Worker,
   compression kept, no children's documents handed to the AI provider. Cons: the AI does not "upload".
4. **No upload.** Rejected by the PO.

## Decision
Option 1 for small files, with option 3 as the message when a file is too big (proposed).
- Two tools in group `files` (needs `write`): `preview_upload(folder, name, size_bytes, mime?)` checks
  the folder (same `canManageInFolder`, `canCreateChild`, not a system folder rule as the web), Drive
  connected, size within `AI_UPLOAD_MAX`, and returns the preview (target path, size, type, "không nén")
  and an id; `confirm_upload(id, content_base64)` accepts only if the decoded size equals the declared size
  and the preview is under 1 hour old, sends the bytes to Drive in one request, verifies like
  `finishUploadIn`, inserts the `drive_file` row. The preview binds name, folder and size; the bytes
  travel once.
- `AI_UPLOAD_MAX` is set by a measured spike in the first task of the upload PR: the largest size that
  stays inside the CPU budget on the free plan with a margin; if no useful size fits, the upload tools
  stay off and the PO decides between a paid plan and option 3.
- Above the limit the tool answers in Vietnamese with the web folder page to use instead.
- No tool reads or downloads file content; `list_files` returns name, type, size, date only.
- Audit: group, tool, number of files, size; no file name.

## Consequences
- Easier: one mechanism that every AI app can call; Drive rules and unit isolation reused.
- Harder: files are small (photos need to be small or resized by the AI); not compressed; real Claude,
  ChatGPT and Gemini may still refuse to emit large base64, so the PO check (runbook) records what works.
