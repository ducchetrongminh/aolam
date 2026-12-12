# Tasks 013: Drive file storage

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0023, 0024 and 0025 must be Accepted
by the PO before T0 (build).

- [ ] T0 Spike with real Google (PO provides a test Google account and OAuth client; Operator sets
  `DRIVE_TOKEN_KEY`): script in `scripts/` that gets a `drive.file` refresh token and starts a
  resumable session with an `Origin`; a static page uploads a 20 MB file by chunks from a browser.
  Result written in ADR 0024 (confirmed or "fallback needed, back to PO"). No production code —
  covers the risk behind AC 11
- [ ] T1 Data and crypto: migration `0032_drive.sql` (`drive_connection`, `drive_folder`,
  `drive_file`, RLS, grants), `schema.ts`, `src/drive-crypto.ts`, `DRIVE_TOKEN_KEY` in `env.ts`;
  unit and isolation tests — covers AC 5 (encryption part)
- [ ] T2 Connect and disconnect (mock first): `driveAuthorizationUrl` in `google.ts`,
  `src/drive-connect.tsx` (status page, connect, callback, disconnect with confirm and revoke),
  manager-only checks, "mất kết nối" state, home row; integration tests with a fake Google token
  endpoint — covers AC 1, 2, 3, 4, 19 (disconnect part)
- [ ] T3 Drive module: `src/drive.ts` (token refresh and cache, `DriveLost`, `ensureFolder` under
  lock, `startUpload`, `verifyFile`, `download`, `thumbnail`, `rename`, `remove`, `revoke`, Vietnamese
  error map) and the fake Drive used by tests — covers AC 12, 18 (module part)
- [ ] T4 List and upload endpoints (mock first): `src/drive-rules.ts` (`parseUploadStart`,
  `folderPath`) with unit tests; `GET /tep` with filters and empty / not-connected states,
  `POST /tep/bat-dau`, `POST /tep/xong`, home row, Đoàn sinh page link — covers AC 6, 11 (server
  part), 12, 13, 16 (list)
- [ ] T5 Browser compression and PDF: `public/image-compress.js` (feedback.js refactored onto it,
  feedback e2e stays green), `public/pdf-assemble.js`, `public/pdf-scan.js`, pdf.js vendored under
  `public/vendor/pdfjs/` with licence in `docs/operations/third-party-licences.md`; unit tests in Node
  — covers AC 7, 8, 9, 10, 14
- [ ] T6 Upload screen (mock first): `GET /tep/tai-len`, `public/drive-upload.js` (target, Loại,
  level, multi-page capture with reorder/remove, "Nén", chunked resumable `PUT` with progress and
  retry), Vietnamese errors — covers AC 11 (browser part), 13 (Drive errors), 20 (upload screen)
- [ ] T7 View: `GET /tep/<id>/noi-dung` and `/thu-nho` streaming with `Range`, `viewHeaders`, "không
  còn trên Drive" and "mất kết nối" states — covers AC 16, 17, 18
- [ ] T8 Manage: `canManageFile` in `drive-rules.ts`, `POST /tep/<id>/doi-ten`, `GET|POST
  /tep/<id>/xoa`, buttons only when allowed, manager-only "Gỡ khỏi danh sách" — covers AC 15
- [ ] T9 Links to other work: unit delete revokes the token best effort (spec 005), Đoàn / Đoàn sinh
  delete cases, export and feedback-debug token-leak tests, data terms text + `TERMS_VERSION` bump,
  dated notes in ADR 0009/0010, runbook (Google Cloud OAuth in production, redirect URI,
  `DRIVE_TOKEN_KEY`, rotation, request-count watch) — covers AC 5 (leak tests), 19
- [ ] T10 e2e: `e2e/drive.spec.ts` against a fake Drive server (connect, upload photo with
  compression, capture pages → PDF, scan PDF compress, view, rename, delete) and layout at 360 /
  1280 for every new page — covers AC 7–11, 20
