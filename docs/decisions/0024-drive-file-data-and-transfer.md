# 0024. Drive files: metadata in our database, browser uploads straight to Google, Worker streams views

- Status: Accepted (data model partly superseded by ADR 0029, 12/12/2026)
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #99)

## Context
Spec 013: any leader uploads any file of any size and type; it goes from the browser to Google, not
through the Worker; files live in `Aolam/<Đơn vị>/<Đoàn>/<Đoàn sinh>/`; every leader of the unit
views; Thường vụ manage all files, a Đoàn's leaders manage that Đoàn's files. With `drive.file` the
app cannot list Drive; it must remember what it created. Workers free plan: 10 ms CPU, 50
subrequests, no big bodies in memory (ADR 0009).

## Options
### Where the list of files lives
1. **Table `drive_file` (unit, Đoàn, Đoàn sinh, kind, Drive id, name, type, size, who, when).**
   Pros: permission by Đoàn is one join; fast list with filters; unit isolation by row-level
   security like every table. Cons: can drift from Drive (a file deleted in Drive stays listed
   until the view fails; we show "File không còn trên Drive" and let a manager remove the row).
2. **Ask Drive each time (`files.list`).** Pros: no drift. Cons: slower, one more call per page,
   no Đoàn/Đoàn sinh/Loại fields except in `appProperties`, permission by Đoàn is awkward.

### How bytes reach Drive
3. **Resumable upload started by the Worker, bytes sent by the browser.** The Worker checks the
   person and the target, gets an access token, starts the session
   (`POST upload/drive/v3/files?uploadType=resumable` with name, parent folder, type, and the
   browser's `Origin` header so Google allows the browser's later `PUT`s) and gives the session
   URL to the browser; the browser sends chunks (multiple of 256 KiB) and can resume on a bad
   connection; at the end it tells the Worker the Drive file id and the Worker verifies it
   (`files.get`: parent is the Worker-chosen folder, size is non-zero) before inserting the row.
   Pros: no file bytes through the Worker (constitution: free CPU), resumable on 3G; no token
   reaches the browser. Cons: depends on Google allowing the browser `PUT` (CORS); the first task
   is a real-Google spike and stops if it fails.
4. **Browser sends chunks to the Worker, Worker forwards.** Pros: no CORS risk. Cons: every byte
   through the Worker, request body limits (100 MB on free), contradicts the spec; fallback only.
5. **Browser gets a short-lived access token and talks to Drive itself.** Cons: token for the
   whole unit Drive in a phone's memory and in JS; rejected.

### How files are shown
6. **Worker checks the person's right to view, then streams `files.get?alt=media` back**,
   forwarding `Range` (video seeking) and answering with `Content-Type` from an allow-list
   (`image/jpeg|png|webp|gif`, `application/pdf`, `video/mp4`, `video/webm`, `audio/mpeg`; anything
   else `application/octet-stream` with `Content-Disposition: attachment`), always
   `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox; default-src 'none'`,
   `Cache-Control: private`. Thumbnails: the Worker reads `thumbnailLink` and streams it, so the
   browser never gets Google URLs and the same check applies. Pros: one permission check; streaming
   costs almost no CPU. Cons: file bandwidth passes the Worker (not billed on Workers; free plan
   has a request count, not bytes).
7. **Redirect the browser to a Drive link (`webContentLink`).** Cons: needs the file shared or the
   viewer to have a Google login on the right account; bypasses our check.

## Decision
Options 1, 3 and 6.
- `drive_file (id, unit_id, troop_id null, member_id null, kind, drive_id, name, mime, size,
  uploaded_by null, uploaded_at)`: `kind in ('giay_to','anh','bien_ban')` (labels Giấy tờ Đoàn
  sinh, Ảnh sinh hoạt, Biên bản; `giay_to` requires `member_id`); unique `(unit_id, drive_id)`;
  FK `(unit_id, troop_id)` → `troop` `ON DELETE SET NULL (troop_id)` (files fall back to the unit
  level, nothing lost, as ADR 0021); `(unit_id, member_id)` → `member` `ON DELETE CASCADE`
  (the row goes with the Đoàn sinh; the file stays on Drive, in the unit's hands, spec 013);
  `uploaded_by` → leader `SET NULL`; `unit_id` → `unit` `CASCADE`; row-level security.
  The Đoàn that decides who may manage a file is the **current** Đoàn of the Đoàn sinh
  (join on `member`), else `troop_id`, else none (Thường vụ only).
- `drive_folder (unit_id, troop_id null, member_id null, drive_id)` caches folder ids so a folder is
  created once (unique per key); a renamed Đoàn keeps its old folder name (accepted, risk in plan).
  Folder creation runs under a row lock on `drive_connection` so two phones do not create two.
- Names sent to Drive are sanitised (control characters removed, length ≤ 200). No file size or type
  limit in the app (PO); Drive's own errors (full, quota) are shown in Vietnamese.
- Drive access goes through one module with an injectable `fetch`, so tests run against a fake
  Drive and CI never calls Google.
- Delete/rename in the app call Drive (`files.delete` / `files.update`) then the row; if Drive says
  404 the row is removed anyway.
- Fallback (option 4) only if the spike shows the browser cannot `PUT` to the session URL; that
  comes back to the PO as a spec change, because the spec says bytes skip the Worker.

## Consequences
- Easier: one permission check for list, view, delete; Đoàn rules in SQL; no token in the browser.
- Harder: our list can drift from Drive; the Drive module must be kept behind its interface; Google
  API changes (CORS behaviour of resumable sessions) are outside our control, hence the spike.
- Harder: a file uploaded but never "finished" (tab closed) exists on Drive without a row; harmless
  (not listed), but the owner sees it on Drive.

## Spike result (T0, 2026-12-12)
Confirmed with a real Google test account (`scripts/drive-spike.ts`, scope `drive.file`, offline):
- The refresh token was issued; the Worker-side code used only it to get access tokens.
- The server started a resumable session sending the browser's `Origin` (`http://localhost:8787`);
  the browser then `PUT` 20 MiB straight to the session URL in 8 MiB chunks (multiple of 256 KiB):
  `308`, `308`, `200`. No CORS failure.
- `files.get` after upload returned the id, the exact size (20971520), `trashed: false` and a parent.
- Not proven: resume after a dropped connection, and a production origin (https, Worker domain);
  T6 and T10 cover them. Fallback (option 4) not needed.
