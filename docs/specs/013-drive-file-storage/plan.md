# Plan 013: Drive file storage (Lưu file lên Google Drive chung của đơn vị)

Spec: `./spec.md` (revised and approved 12/12/2026: folder tree, backup, refresh). Follow-up spec:
`../015-drive-in-features/spec.md` (upload from activity, Đoàn sinh, … pages).

## Approach
Server-rendered Hono modules behind `unitGuard`, reading and writing through `c.var.unit.tx` (row-level
security, ADR 0006, 0007), plus a few plain scripts in `public/` for the browser work (compress,
assemble PDF, resumable upload). ADRs: 0023 connection and token, 0024 upload and view (data part
superseded), 0025 client compression (all Accepted), 0029 folder tree (Accepted 12/12/2026).
New dependency: pdf.js, vendored, lazy (ADR 0025).

Already done before the revision and kept: the spike (A0: the browser can `PUT` chunks to a session
started by the server; ADR 0024 has the result), crypto and `drive_connection` (A1), the Drive
module (A3: token refresh, `ensureFolder`, `startUpload`, `verifyFile`, `download`, `thumbnail`,
`rename`, `remove`, `revoke`, fake Drive), browser compression and PDF (A2).

- **Tree (`src/drive-tree.ts`, pure):** `SYSTEM_TREE` (the one place the folder layout lives: slot
  codes, Vietnamese names, which subject each slot belongs to, `managerOnly`), `folderPlan(subject,
  slot, ctx)` → the chain of `{slot, name, subject}` to ensure, `canManageFolder(roles, folder)`,
  `canView(roles, folder)` (`manager_only` → managers), `canCreateChild(folder)` (not in `Sao lưu`).
  Unit-tested on its own; changing the tree changes this file only.
- **Data (ADR 0029):** migration `0036_drive_tree.sql` drops and recreates `drive_folder` and
  `drive_file` (no rows exist), keeps `drive_connection`.
- **Drive module additions (`src/drive.ts`):** `listChildren(parentId)` (one `files.list`,
  `trashed = false`, fields id, name, mimeType, size), `moveFolder(id, newParent, oldParent)`,
  `createFolder` (existing `ensureFolder`, no search when creating a user folder). Fake Drive learns
  both.
- **Folders (`src/drive-folders.ts`):** `ensurePath(tx, drive, plan)` creates missing folders parent
  first under a row lock on `drive_connection`, records `drive_parent_id`; two parallel calls create
  one folder. `children(folder)` = sub-folders and files; for a `doan_sinh` folder, the member
  folders come from `member.troop_id` (ADR 0029 option 4).
- **Refresh on open (`src/drive-refresh.ts`):** when a folder is opened and `refreshed_at` is older
  than 60 s: `listChildren`, then set `gone_at` on missing rows, update changed names, move up to
  5 stale member folders; any Drive error (not `DriveLost`) keeps the stored list and shows "chưa cập
  nhật được từ Drive"; `DriveLost` sets `status = 'lost'`.
- **Connect (`src/drive-connect.tsx`, `google.ts`):** as before: `GET /don-vi/<unit>/drive` status for
  everyone, `POST …/drive/ket-noi` (manager, builds the `drive.file` authorization URL with a flow
  cookie), `GET /drive/callback` (one fixed redirect URI; re-checks manager, scope, refresh token,
  no existing connection; encrypts and saves; creates `Aolam/<Đơn vị>` lazily), `GET|POST
  …/drive/ngat` (confirm; revoke; delete connection and the unit's folder and file rows in one
  transaction).
- **Browse (`src/drive-files.tsx`):** `GET /tep` (root) and `GET /tep/<folderId>`: breadcrumb, folders
  then files, "Tải lên", "Thư mục mới" (hidden in `Sao lưu`), row menu only when `canManageFolder`.
  Not connected, lost, empty, "đã xóa trên Drive" states. `Sao lưu` and its contents are filtered
  out of every query for non-managers and answer 404 by id.
- **New folder:** `POST /tep/<folderId>/thu-muc` (any leader; name sanitised ≤ 200; creates on Drive
  then the row, copying the parent's subject).
- **Upload:** `POST /tep/<folderId>/bat-dau` (JSON: name, size, mime) checks the person may see the
  folder, connection `ok`, starts the resumable session with the request's `Origin`, returns
  `{ sessionUrl }`; `POST /tep/<folderId>/xong` (JSON `{ driveId }`) runs `verifyFile` (parent is the
  folder, not trashed, size > 0) then inserts the row; duplicate `driveId` is idempotent. `Sao lưu`
  accepts only `purpose: "backup"` from a manager. Neither route receives file bytes.
- **Browser (`public/drive-upload.js`, `image-compress.js`, `pdf-assemble.js`, `pdf-scan.js`):**
  pick files, level choice for images (Gốc / Vừa / Nhỏ), a PDF with images (`looksLikeScan`) is
  compressed automatically with "Giữ bản gốc", chunked `PUT` (multiple of 256 KiB) with progress and resume from the session's status;
  compressed result used only when smaller. Pure parts are plain ES functions imported by Vitest.
- **View:** `GET /tep/file/<id>/noi-dung`, `…/thu-nho` (row via RLS, folder visibility, `Range`
  forwarded, `viewHeaders` allow-list; Drive 404 → "File không còn trên Drive" with manager-only
  "Gỡ khỏi danh sách"; `DriveLost` → reconnect message).
- **Manage:** `POST /tep/file/<id>/doi-ten`, `GET|POST …/xoa`; `POST /tep/<folderId>/doi-ten`,
  `GET|POST …/xoa` for user folders (the confirm page counts files and sub-folders below it, the POST deletes the Drive folder and the rows; system folders refused). `canManage*` checked before
  the body is read; Drive first, then the row.
- **Backup:** button "Lưu bản sao lưu lên Drive" on `/xuat-du-lieu` (managers; same page and guard
  as export). A small script fetches `/xuat-du-lieu/tep`, calls `bat-dau` with `purpose: "backup"`
  (server ensures `Hành chính/Sao lưu`), uploads, calls `xong`. File name `Sao-luu-<đơn vị>-<yyyy-mm-dd>.xlsx`
  (the existing `exportFileName`), new file each time. No new sheet.
- **Links to other work:** unit delete (spec 005): best-effort token revoke, then the cascade; Đoàn
  delete (spec 001): folder rows cascade, files stay on Drive; Đoàn sinh / Huynh trưởng delete:
  folder rows cascade; Đoàn sinh transfer (spec 001): nothing in the handler, the folder follows on
  open (ADR 0029); export (spec 006): token-leak test and a dated note about the backup button;
  data terms (`terms-content.ts`, `terms-wording.ts`): files live on the unit's Google Drive, bump
  `TERMS_VERSION` (ADR 0009, 0010 get a dated note); runbook: Google Cloud OAuth app in production,
  redirect URI, `DRIVE_TOKEN_KEY`, rotation, request-count watch.
- **Screens first:** every new or reworked screen (status, folder browser, new folder, upload, view,
  rename/delete dialogs, backup button) starts with a mock-up for the PO (`/uiux`); the PO's OK
  comes before UI code. The earlier flat-list mock-ups are replaced.

## Data
ADR 0029. `drive_connection` (kept): unit, account email (**personal data**), encrypted refresh
token, key version, status. `drive_folder`: subject, slot, name, Drive ids, `manager_only`,
`refreshed_at`, `gone_at`; names of Đoàn, Đoàn sinh and Huynh trưởng folders are **personal data**.
`drive_file`: name (can name a child), mime, size, uploader, time, `gone_at`. All with
`unit_isolation` and grants to the app role. None goes into the debug payload of spec 008 or the
export (spec 006). File contents are on Google Drive, not here.

## Screens / routes
- `GET /don-vi/<unit>/drive` status (all); `POST …/drive/ket-noi`, `GET|POST …/drive/ngat` (managers);
  `GET /drive/callback`.
- `GET …/tep`, `GET …/tep/<folderId>` browse; `POST …/tep/<folderId>/thu-muc` new folder;
  `POST …/tep/<folderId>/bat-dau|xong` upload (JSON, no bytes); `GET|POST …/tep/<folderId>/doi-ten|xoa`.
- `GET …/tep/file/<id>/noi-dung|thu-nho`; `POST …/tep/file/<id>/doi-ten`, `GET|POST …/tep/file/<id>/xoa`.
- `/xuat-du-lieu`: backup button. Unit home: "Tệp" row (every Huynh trưởng); Đoàn sinh page:
  "Tệp" link into the member's folder.

## Testing
Unit: `test/drive-crypto.test.ts` (exists), `test/drive-tree.test.ts`, `test/image-compress.test.ts`,
`test/pdf-assemble.test.ts` (exist). Integration (`app.request()`, PostgreSQL 16, fake Drive):
`test/drive-connect.test.ts`, `test/drive-folders.test.ts`, `test/drive-files.test.ts`,
`test/drive-view.test.ts`, `test/drive-refresh.test.ts`, `test/drive-backup.test.ts`. e2e Playwright at
360 and 1280 against the built Worker with a fake Drive server started by the test
(`e2e/drive.spec.ts`, `e2e/layout.spec.ts`). Real Google was used only by the T0 spike, by hand.

| AC (spec 013, in order) | Test | Task |
|---|---|---|
| 1 Connect → one connection, scope `drive.file` | Integration: authorization URL scope; callback saves one row; granted scope without `drive.file` refused | T3 |
| 2 Login asks only `openid email` | Existing `auth.test.ts` + case asserting the scope string | T3 |
| 3 Non-manager connect/disconnect refused | Integration (direct POST, each role) | T3 |
| 4 Second account refused until disconnect | Integration | T3 |
| 5 Token encrypted, absent from logs, responses, export | Unit (round trip, wrong unit AAD fails); integration (raw column is not the token; export and feedback debug contain none) | done (A1), T11 |
| 6 Not connected → notice, no upload | Integration | T4 |
| 7 Browse: breadcrumb, folders then files, navigation | Integration (HTML structure for root and a deep folder); e2e | T4, T12 |
| 8 Upload to right folder, missing folders created, no duplicates | Unit `folderPlan` (every slot, every subject); integration with fake Drive (call log; two parallel starts → one folder) | T2, T4, T6 |
| 9 Đoàn sinh moves Đoàn → folder follows; Drive failure tolerated | Integration: transfer, open both Đoàn folders (member listed only under the new one at once; fake Drive saw one move after open); fake Drive fails → still listed right, moved on next open; no file deleted or duplicated | T10 |
| 10 New folder on Drive under parent, same subject | Integration with fake Drive (parent id, copied subject columns); name sanitised | T5 |
| 11 System folder cannot be renamed or deleted | Unit `canManageFolder`; integration (no button; direct POST refused) | T2, T8 |
| 12 Delete user folder: confirm page counts files and sub-folders; confirm deletes all on Drive and in the app; cancel loses nothing | Integration (counts include nested levels; fake Drive saw one folder delete; rows gone; GET deletes nothing) | T8 |
| 13 Vừa: ≤ 2000 px and smaller | Unit `image-compress`; e2e (real canvas, 4000×3000 photo) | done (A2), T12 |
| 14 Gốc: identical | Unit; e2e (bytes equal) | done (A2), T12 |
| 15 PDF with images: compressed and smaller; "Giữ bản gốc" keeps the original; text PDF unchanged | e2e with fixture scan PDF and a text PDF; unit "use only if smaller", `looksLikeScan` | done (A2), T12 |
| 16 Bytes browser → Google, request to server without content | Integration (`bat-dau`/`xong` bodies are small JSON; no route accepts multipart); e2e (fake Drive receives the PUT) | T6, T12 |
| 17 Any type/size accepted; Drive errors in Vietnamese | Integration (100 MB size, `.exe`, quota 403 → message) | T6 |
| 18 Video / other unchanged | Unit (no compress path for non-image, non-PDF) | done (A2) |
| 19 Manage permissions (file and user folder) | Unit `canManageFolder`; integration (manager any; Đoàn trưởng own Đoàn only incl. Đoàn sinh in it; uploader and other leaders refused; `Hành chính`, `Huynh trưởng`, `Khác`: managers only; direct POST) | T2, T8 |
| 20 View: unit member yes; other unit, anonymous refused | Integration + `isolation.test.ts` catalog check covers the new tables | T7 |
| 21 Safe headers; HTML/SVG not run | Unit `viewHeaders`; integration (`.html` → `attachment`, `nosniff`, CSP) | T7 |
| 22 Backup file in `Hành chính/Sao lưu`, managers only, hidden from others | Integration: manager backup → new file, same bytes as export; other leader: no button, list and URL 404, `bat-dau` refused; second backup → second file | T11 |
| 23 Refresh on open: deleted, renamed, Drive silent | Integration with fake Drive (missing → `gone_at`; new name; list fails → stored list and note; second open within 60 s → no call) | T9 |
| 24 Hand-made Drive items not shown | Integration (fake Drive returns an unknown id → not listed, not stored) | T9 |
| 25 Lost → message; reconnect; old files viewable | Integration (fake `invalid_grant` → `lost`; message on browse, upload, view; reconnect same account → files open) | done (A3), T3, T7 |
| 26 Disconnect / unit delete: Drive files kept, rows and token gone | Integration (fake Drive saw no delete; rows gone; token revoke attempted) | T3, T11 |
| 27 Phone and desktop | e2e layout 360 and 1280 (box sizes, no horizontal scroll, ≥ 44×44) | T12 |

## Decisions
- [ADR 0023](../../decisions/0023-drive-connection-and-token-storage.md): one connection per unit,
  `drive.file`, refresh token encrypted with a Worker-secret key (Accepted).
- [ADR 0024](../../decisions/0024-drive-file-data-and-transfer.md): browser uploads straight to
  Google, Worker streams views with safe headers (Accepted; its data model is superseded by 0027).
- [ADR 0025](../../decisions/0025-client-side-compression-and-pdf-assembly.md): compress in the
  browser, pdf.js + own PDF writer (Accepted).
- [ADR 0029](../../decisions/0029-drive-folder-tree-and-subjects.md): folder tree by subject in our
  database, derived Đoàn sinh placement, refresh on open (Accepted 12/12/2026).

## Risks
- **OAuth app in "Testing"**: refresh tokens die after 7 days; production publishing is a manual
  Google Cloud step (T11 runbook); until then the connection looks "lost".
- **PO/Operator setup before connect can be tried for real**: Google Cloud project, Drive API on,
  redirect URI, `DRIVE_TOKEN_KEY`. Tests do not need them.
- **Drive can lag the app** (a Đoàn sinh transfer, a file removed on Drive): the app list is the
  truth and each open catches Drive up; hand-made Drive items are never shown (`drive.file`).
- **Subrequest budget**: an open does ≤ 1 list + ≤ 5 moves; upload start ≤ 1 token + folder creates
  down the chain (cached after the first time).
- **Names are personal data** (folder and file names): RLS, the terms, not in debug payloads or
  export.
- **`Sao lưu` visibility is an app rule** (RLS does not know roles): list, view and by-id tests; one
  helper `visibleFolders(roles)` used by every query.
- **Deleting a user folder deletes everything in it on Drive**, including files someone added by hand
  (the confirm page says so, with the count of what the app knows).
- **Big PDFs on cheap phones** can run out of memory (ADR 0025): page-by-page, progress, "Gốc" escape.
- **Streaming large videos through the Worker** counts requests (one per `Range`), not bytes; watch
  the free plan's request limit (runbook).
- **Backup on a big unit**: the browser holds the Excel in memory while uploading; the file is a few
  MB for a unit of hundreds, accepted.
