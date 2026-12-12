# Plan 013: Drive file storage (Lưu file lên Google Drive chung của đơn vị)

Spec: `./spec.md`

## Approach
Server-rendered Hono modules behind `unitGuard`, reading and writing through `c.var.unit.tx` (row-level
security, ADR 0006, 0007), plus a few plain scripts in `public/` for the browser work (compress,
assemble PDF, resumable upload). Three ADRs (Proposed): 0023 connection and token, 0024 file data
and transfer, 0025 client compression. New dependency: pdf.js, vendored, lazy (ADR 0025).

- **Spike first (T0):** with a real Google test account, prove that the browser can `PUT` chunks to a
  resumable session URL started by a server with the browser's `Origin`, and that `drive.file` +
  `offline` gives a refresh token. If CORS fails, stop and return to the PO (ADR 0024, option 4).
- **Crypto (`src/drive-crypto.ts`):** `encryptToken(key, unitId, keyVersion, plain)` /
  `decryptToken(...)`: AES-256-GCM, random nonce, AAD `unit:<id>:v<n>`. Key from `DRIVE_TOKEN_KEY`
  (`env.ts`, optional; Drive screens say "chưa cấu hình" when absent).
- **Drive module (`src/drive.ts`):** one factory `driveFor(env, conn, fetchImpl = fetch)` returning
  `{ ensureFolder, startUpload, verifyFile, download, thumbnail, rename, remove, revoke }`. Access
  token from the refresh token, cached in isolate memory until 60 s before expiry; `invalid_grant`
  → throws `DriveLost`, the caller sets `status = 'lost'`. Every Drive error is mapped to a
  Vietnamese message in one place. Tests inject a fake Drive (an in-memory object that records
  calls and can answer 401, 403 quota, 404, `invalid_grant`).
- **Pure rules (`src/drive-rules.ts`):** `FILE_KINDS` (code → label), `parseUploadStart(body)`
  (kind, target Đoàn / Đoàn sinh, name sanitised ≤ 200, size, mime), `folderPath(unit, troop,
  member)` → names, `viewHeaders(mime, name)` (allow-list, `nosniff`, CSP sandbox, `attachment` for
  the rest), `canManageFile(roles, fileTroopId)` = manager, or Đoàn id in `roles.troopsInCharge`
  (same shape as `canEditMember`; `fileTroopId` is the Đoàn sinh's current Đoàn, else `troop_id`).
- **Connect (`src/drive-connect.tsx`, `google.ts`):** `GET /don-vi/<unit>/drive` shows status for every
  Huynh trưởng (email of the account, "Mất kết nối Drive, kết nối lại" when lost) and buttons only
  for managers. `POST …/drive/ket-noi` builds the Drive authorization URL (`driveAuthorizationUrl`:
  `drive.file openid email`, offline, consent) with a flow cookie holding unit id; `GET /drive/callback`
  (one fixed redirect URI for all units) re-checks manager of that unit, scope, refresh token, no
  existing connection, then encrypts and saves, creates the root folder `Aolam/<Đơn vị>`.
  `POST …/drive/ngat` (confirm page) revokes at Google, deletes the connection and the unit's
  `drive_file` / `drive_folder` rows in one transaction.
- **Upload (`src/drive-files.tsx`):** `POST /tep/bat-dau` (JSON): checks leader of unit, connection
  `ok`, target belongs to the unit (RLS), ensures folders (under a row lock on the connection), starts
  the resumable session with the request's `Origin`, returns `{ sessionUrl, folderId }`.
  `POST /tep/xong` (JSON `{ driveId, … }`): `verifyFile` (parent is the folder the Worker chose for
  this target, not trashed, size > 0) then inserts the row; duplicate `driveId` is idempotent.
  Neither route receives file bytes.
- **Browser (`public/drive-upload.js`, `image-compress.js`, `pdf-assemble.js`, `pdf-scan.js`):**
  pick or capture files (multi-page capture loop with reorder/remove), level choice (Gốc / Vừa /
  Nhỏ), PDF "Nén", chunked `PUT` (multiple of 256 KiB) with progress and resume from the session's
  status on failure; compressed result used only when smaller. Pure parts (`resizeTo`, PDF writer,
  chunk planning) are plain ES functions imported by Vitest in Node.
- **List (`GET /tep?doan=&doan_sinh=&loai=`):** every Huynh trưởng. One query with joins; thumbnail
  `<img src=…/thu-nho>` for images; "Tải lên" for everyone when connected; otherwise the
  "chưa kết nối Drive" notice (managers get the button). Per file: name, kind, Thuộc về, who and when,
  size; "Mở", "Tải về", and "Đổi tên" / "Xóa" only when `canManageFile`. Đoàn sinh page gets a "Tệp"
  link to the filtered list and "Tải lên" prefilled.
- **View (`GET /tep/<id>/noi-dung`, `…/thu-nho`):** row via RLS (other unit → 404), Drive stream with
  `Range` forwarded, headers from `viewHeaders`. Drive 404 → "File không còn trên Drive" with
  manager-only "Gỡ khỏi danh sách"; `DriveLost` → the reconnect message.
- **Rename/delete:** `POST /tep/<id>/doi-ten`, `…/xoa` (confirm page): `canManageFile` checked before
  the body is read; Drive first, then the row.
- **Links to other specs:** unit delete (spec 005): best-effort token revoke in the delete path, then
  the cascade; Đoàn delete (spec 001): nothing (`set null`); Đoàn sinh delete: cascade of rows only;
  export (spec 006): no new sheet, test that no token appears; data terms (`terms-content.ts`,
  `terms-wording.ts`): add that files live on the unit's own Google Drive, bump `TERMS_VERSION`
  (ADR 0009, 0010 get a dated note); runbook: Google Cloud OAuth app **In production**, redirect URI,
  `DRIVE_TOKEN_KEY` and rotation.
- **Screens first:** T4 and T6 start with a mock-up for the PO (`/uiux` skill).

## Data
Migration `0032_drive.sql` (drizzle generate; ADR 0023, 0024): `drive_connection`, `drive_folder`,
`drive_file`, all with `unit_isolation` and grants to the app role. Personal data (constitution VI):
`drive_file` holds file names, which can name a child (e.g. "Giay-khai-sinh-Nguyen-Van-A.pdf");
`drive_connection` holds the Google account email of the unit's shared account and the encrypted
token. Neither goes into the debug payload of spec 008. File contents are on Google Drive, not here.

## Screens / routes
- `GET /don-vi/<unit>/drive` — status (every Huynh trưởng); `POST …/drive/ket-noi`, `GET|POST …/drive/ngat`
  (managers).
- `GET /drive/callback` — Google redirect (one fixed URL).
- `GET /don-vi/<unit>/tep?doan=&doan_sinh=&loai=` — list; `GET …/tep/tai-len` — upload screen.
- `POST …/tep/bat-dau`, `POST …/tep/xong` — JSON, no file bytes.
- `GET …/tep/<id>/noi-dung`, `…/thu-nho` — view / thumbnail.
- `POST …/tep/<id>/doi-ten`, `GET|POST …/tep/<id>/xoa` — manage.
- Unit home: "Tệp" row (every Huynh trưởng); Đoàn sinh page: "Tệp" link.

## Testing
Unit: `test/drive-crypto.test.ts`, `test/drive-rules.test.ts`, `test/image-compress.test.ts`,
`test/pdf-assemble.test.ts`. Integration (`app.request()`, PostgreSQL 16, fake Drive):
`test/drive-connect.test.ts`, `test/drive-files.test.ts`, `test/drive-view.test.ts`. e2e Playwright at
360 and 1280 against the built Worker with a fake Drive server started by the test
(`e2e/drive.spec.ts`, `e2e/layout.spec.ts`). Real Google is only used by the T0 spike, by hand.

| AC (spec 013, in order) | Test | Task |
|---|---|---|
| 1 Connect → one connection, scope `drive.file` | Integration: authorization URL scope; callback saves one row; granted scope without `drive.file` refused | T2 |
| 2 Login asks only `openid email` | Existing `auth.test.ts` stays green + case asserting scope string | T2 |
| 3 Non-manager connect/disconnect refused | Integration (direct POST, each role) | T2 |
| 4 Second account refused until disconnect | Integration | T2 |
| 5 Token encrypted, absent from logs, responses, export | Unit (round trip, wrong unit AAD fails); integration (raw column is not the token; grep of export and feedback debug) | T1, T9 |
| 6 Not connected → notice, no upload | Integration | T4 |
| 7 Vừa: ≤ 2000 px and smaller | Unit `image-compress` (size math); e2e (real canvas, 4000×3000 photo) | T5, T10 |
| 8 Gốc: identical | Unit; e2e (bytes equal) | T5, T10 |
| 9 Scan + Nén smaller; no Nén unchanged | e2e with fixture scan PDF; unit for "use only if smaller" | T5, T10 |
| 10 Several photos → one PDF in order | Unit `pdf-assemble` (page order, valid xref); e2e | T5, T10 |
| 11 Bytes browser → Google; request to server without content | Integration (`bat-dau`/`xong` bodies are small JSON; no route accepts multipart); e2e (fake Drive receives the PUT) | T4, T6, T10 |
| 12 Right folder, missing folders created | Integration with fake Drive (call log); two parallel starts → one folder | T3, T4 |
| 13 Any type/size accepted; Drive errors in Vietnamese | Integration (100 MB size, `.exe`, quota 403 → message) | T4 |
| 14 Video / other unchanged | Unit (no compress path for non-image, non-PDF) | T5 |
| 15 Delete/rename permissions | Unit `canManageFile`; integration (manager any; Đoàn trưởng own Đoàn only; uploader, other leaders refused; direct POST) | T8 |
| 16 View: unit member yes; other unit, anonymous refused | Integration + `isolation.test.ts` catalog check covers the new tables | T7 |
| 17 Safe headers; HTML/SVG not run | Unit `viewHeaders`; integration (`.html` → `attachment`, `nosniff`, CSP) | T7 |
| 18 Lost → message; reconnect; old files viewable | Integration (fake `invalid_grant` → `lost`, message on list, upload, view; reconnect same account → files open) | T3, T7 |
| 19 Disconnect / unit delete: Drive files kept, connection and token gone | Integration (fake Drive saw no delete call; rows gone; token revoke attempted) | T2, T9 |
| 20 Phone and desktop, camera capture | e2e layout 360 and 1280 (box sizes, no horizontal scroll, ≥ 44×44) | T10 |

## Decisions
- [ADR 0023](../../decisions/0023-drive-connection-and-token-storage.md): one connection per unit,
  `drive.file`, refresh token encrypted with a Worker-secret key (Proposed).
- [ADR 0024](../../decisions/0024-drive-file-data-and-transfer.md): `drive_file` table, resumable
  upload from the browser, Worker streams views with safe headers (Proposed).
- [ADR 0025](../../decisions/0025-client-side-compression-and-pdf-assembly.md): compress in the
  browser, pdf.js + own PDF writer (Proposed).
The PO must accept all three before `/build`.

## Risks
- **CORS on the resumable `PUT`** (ADR 0024): proven or refuted by T0 before any other work.
- **OAuth app in "Testing"**: refresh tokens die after 7 days; production publishing is a manual
  Google Cloud step (T9 runbook), the PO or Operator does it; until then connection looks "lost".
- **PO/Operator setup needed before T2 can be tried for real**: Google Cloud project, Drive API on,
  redirect URI, `DRIVE_TOKEN_KEY`. Tests do not need them.
- **List drifts from Drive** (file deleted on Drive): handled by the "không còn trên Drive" state.
- **Folders keep old names** after a Đoàn or Đoàn sinh is renamed or a Đoàn sinh changes Đoàn
  (Drive ids are stable, paths are not). Accepted; the list in the app is the source of truth.
- **File names can contain personal data** (child's name in `drive_file.name`): covered by RLS and the
  terms; not in debug payloads.
- **Big PDFs on cheap phones** can run out of memory (ADR 0025): page-by-page, progress, "Gốc" escape.
- **Streaming large videos through the Worker** counts requests (one per `Range`), not bytes; watch
  the free plan's request limit (runbook).
