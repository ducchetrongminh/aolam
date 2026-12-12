# Tasks 013: Drive file storage

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0023, 0024, 0025 Accepted 12/12/2026.
**ADR 0027 (folder tree) is Proposed: the PO accepts it before T2.** Spec revised 12/12/2026 (folder
tree, backup, refresh). T0, T1, T5, T6 below were done before the revision and stay valid. The PO
asked for several tasks in one PR; every task with a screen starts with a mock-up and the PO's OK.

- [x] T0 Spike with real Google: the browser can `PUT` chunks to a resumable session started by the
  server with its `Origin`; result in ADR 0024 — covers the risk behind AC 17
- [x] T1 Data and crypto (first version): `drive_connection`, `src/drive-crypto.ts`,
  `DRIVE_TOKEN_KEY`; unit and isolation tests — AC 5 (encryption part). The `drive_folder` and
  `drive_file` tables of this task are replaced by T2.
- [x] T5 Browser compression and PDF: `public/image-compress.js`, `pdf-assemble.js`, `pdf-scan.js`,
  pdf.js vendored with licence; unit tests — AC 13, 14, 15, 16, 19
- [x] T6 Drive module (first version): `src/drive.ts` and the fake Drive — AC 26 (module part)
- [ ] T2 Tree data and rules: migration `0035_drive_tree.sql` (ADR 0027: drop and recreate
  `drive_folder`, `drive_file`; RLS; grants), `schema.ts`, `src/drive-tree.ts` (`SYSTEM_TREE`,
  `folderPlan`, `canManageFolder`, `canView`, `canCreateChild`) with unit tests, isolation test
  updated — covers AC 8 (plan part), 11, 20 (rules part)
- [ ] T3 Connect and disconnect (mock first): `driveAuthorizationUrl` in `google.ts`,
  `src/drive-connect.tsx` (status page, connect, callback, disconnect with confirm and revoke),
  manager-only checks, "mất kết nối" state, home row; integration tests with a fake Google token
  endpoint — covers AC 1, 2, 3, 4, 26, 27 (disconnect part)
- [ ] T4 Folders and browse (mock first): Drive module `listChildren`, `moveFolder`, fake Drive
  support; `src/drive-folders.ts` (`ensurePath` under lock, children, `visibleFolders`);
  `GET /tep`, `GET /tep/<folderId>` with breadcrumb, empty, not-connected and lost states, home row,
  Đoàn sinh page link — covers AC 6, 7, 8 (folders created)
- [ ] T5b New folder: `POST /tep/<folderId>/thu-muc`, button hidden in `Sao lưu` — covers AC 10
- [ ] T6b Upload (mock first): `POST /tep/<folderId>/bat-dau|xong`, `GET /tep/<folderId>/tai-len`,
  `public/drive-upload.js` (target is the open folder, level, multi-page capture with reorder and
  remove, "Nén", chunked resumable `PUT` with progress and retry), Vietnamese errors — covers AC 8,
  17, 18
- [ ] T7 View: `GET /tep/file/<id>/noi-dung` and `/thu-nho` with `Range`, `viewHeaders`, "không còn
  trên Drive" and "mất kết nối" states, `Sao lưu` 404 for non-managers — covers AC 21, 22, 26
- [ ] T8 Manage (mock first): rename and delete of files and user folders (empty only), system
  folders refused, buttons only when allowed, manager-only "Gỡ khỏi danh sách" — covers AC 11, 12, 20
- [ ] T9 Refresh on open: `src/drive-refresh.ts` (list, `gone_at`, rename, 60 s limit, Drive-error
  note), hand-made items ignored — covers AC 24, 25
- [ ] T10 Đoàn sinh follows Đoàn: member folders listed by `member.troop_id`, moved on Drive on open
  (≤ 5 per open), failure tolerated; no change in spec 001's handler — covers AC 9
- [ ] T11 Backup and links to other work: backup button on `/xuat-du-lieu` and script (mock first);
  unit delete revokes the token best effort (spec 005), Đoàn / Đoàn sinh / Huynh trưởng delete
  cascade tests, export and feedback-debug token-leak tests, data terms text + `TERMS_VERSION` bump,
  dated notes in ADR 0009/0010 and spec 006, runbook (Google Cloud OAuth in production, redirect
  URI, `DRIVE_TOKEN_KEY`, rotation, request-count watch) — covers AC 5 (leak tests), 23, 27
- [ ] T12 e2e: `e2e/drive.spec.ts` against a fake Drive server (connect, browse, new folder, upload
  photo with compression, capture pages → PDF, scan PDF compress, view, rename, delete, backup) and
  layout at 360 / 1280 for every new page — covers AC 7, 13–17, 28
