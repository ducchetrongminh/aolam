# Plan 008: Feedback and bug report (Góp ý và báo lỗi)

Spec: `./spec.md`

## Approach
One server-rendered form, one small script, one table pair. No new dependency, no new service.

- **Button.** `Layout` (`src/layout.tsx`) gets a "Góp ý" link (short, PO 11/12/2026; the page itself is titled "Góp ý / Báo lỗi") in the header nav when
  `loggedIn`, so it is on every page, in and out of a unit (spec: "mọi màn hình"). It goes to
  `GET /gop-y?tu=<current path>`.
- **Form (`src/feedback.tsx`).** `GET /gop-y` (`tu` = the page the person came from, a local
  path only, query string dropped); `POST /gop-y` multipart. Fields: loại (Góp ý / Báo lỗi,
  radio), nội dung (textarea), up to 3 images (`<input type=file accept=image/* multiple>`, camera
  on phones), hidden `debug` (JSON, filled by the script). Needs login (`sessionGuard`), no unit
  needed: the unit is taken from `tu` when it is `/don-vi/<id>/…` and the person is a member,
  else null. Result: redirect back to `tu`; a 2-minute cookie `da-gui` makes `sentBanner` (middleware) put the banner "Đã gửi, cảm ơn" under the first `<h1>` of the next HTML page, once.
- **Compression on the phone (ADR 0018).** The script (`public/feedback.js`, plain, no
  build step; loaded only on `/gop-y`) draws each chosen image on a canvas, longest side 1280 px,
  JPEG quality 0.7 (steps down to 0.5 until ≤ 300 KB), and replaces the file in the form with the
  result. Without script, the form still sends text only (images are disabled with a line
  "Cần bật JavaScript để đính kèm hình"). The server does not trust the client: it checks type by
  magic bytes (JPEG only after compression), max 3 images, each ≤ 400 KB, total ≤ 1.2 MB; an
  original over 10 MB is refused by the script before reading it ("Hình quá lớn, tối đa 10 MB").
- **Debug data (Báo lỗi only).** A tiny collector, inline in `Layout` for logged-in pages (≈ 40
  lines, no dependency), keeps in `sessionStorage` (never sent until the person presses "Gửi"):
  the last error (`window.onerror`, `unhandledrejection`: name, message cut to 300 chars, file,
  line, column, stack cut to 1500 chars; URLs lose host and query string — PO asked 11/12/2026 for
  enough to debug a minified bundle) and the last 5 requests from `PerformanceNavigationTiming`/`resource` entries
  (path without query string, `responseStatus`, duration). `/gop-y` adds user agent, screen and
  viewport size, language, the page `tu`, time. The form shows the JSON in a `<details>` "Thông
  tin kèm theo" before sending. Server adds `session` hash, leader id, unit id; it never
  stores request bodies, cookies, headers, query strings or any name field. The server
  re-validates `debug`: JSON object, known keys only, ≤ 8 KB, strings cut.
- **Write path.** The app role has no table rights (like `session`, ADR 0008). `feedback_submit()`
  is a SECURITY DEFINER function that inserts the row and images, so a submission outside a unit
  works and nobody can read others' rows through the app (AC: no screen, no read right).
- **Reading.** The operator reads `feedback` and `feedback_image` with a database tool (PO). A
  runbook paragraph in `docs/operations/runbook.md` gives the two queries.
- **Retention.** `purge_expired()` also deletes `feedback` older than 6 months (images cascade).
  `feedback.unit_id` is `references unit on delete cascade`, so deleting a unit deletes its
  submissions (spec 005). Rows with null unit go only by age.
- **Export.** Not in the unit export (spec 006): feedback is the project's, not the unit's data.
  The data terms text (`src/terms-content.ts`) gets one sentence on it, in T2.

## Data
Migration `0028_feedback.sql` (Drizzle schema in `src/db/schema.ts` first).
- `feedback (id integer identity pk, unit_id integer null → unit on delete cascade, leader_id
  integer null → leader on delete set null, kind text check in (gop_y, bao_loi), body text not
  null (≤ 4000), debug jsonb null, created_at timestamptz default now())`. **Personal data:**
  `body` and images may hold personal data the person typed or photographed; `debug` holds no
  names (constitution VI). Index on `created_at`. No row-level security policy: no app role
  rights at all, access only through the function and the owner.
- `feedback_image (id integer identity pk, feedback_id integer not null → feedback on delete
  cascade, position smallint, bytes bytea not null check length ≤ 400000)`.
- `feedback_submit(p_unit, p_leader, p_kind, p_body, p_debug, p_images bytea[]) returns void`,
  `purge_expired()` replaced to add the 6-month delete. Both revoked from PUBLIC, granted to
  `aolam_app`.

## Screens / routes
- `GET|POST /gop-y` — the form; mobile one column, 48 px targets, wide screens centred like other
  forms (constitution IX). Header link on every logged-in page.
- No screen to read submissions.

## Testing
| Acceptance criterion | Test |
|---|---|
| Button on any page | `test/feedback.test.ts` render `Layout loggedIn` and a unit page; e2e T3 |
| Góp ý saved with kind, body, unit, sender, date | `test/feedback.test.ts` POST, then read as owner |
| Image compressed, smaller, ≤ 1280 px, ≤ ~300 KB | `e2e/feedback.spec.ts` upload a 4000×3000 JPEG, check the stored bytes and size (script step); `test/feedback.test.ts` server limits |
| > 3 images, not an image, > 400 KB, original > 10 MB refused in Vietnamese | `test/feedback.test.ts` (server three); e2e (10 MB, in script) |
| Báo lỗi shows the data before sending, stores it | e2e: `<details>` content equals stored `debug` |
| Empty body and no image refused | `test/feedback.test.ts` |
| Debug has no field contents, response bodies, names, query strings | `test/feedback-debug.test.ts` (whitelist and cut on the server); e2e: type a name in a field, send, check `debug` |
| Not logged in refused | `test/feedback.test.ts` |
| No app read right; no screen | `test/isolation.test.ts`: `aolam_app` cannot `select` `feedback`; `test/feedback.test.ts` no GET list route |
| 6 months and unit delete remove rows and images | `test/feedback.test.ts` (purge with an old row; delete unit) |
| Phone and desktop layout, camera input | `e2e/feedback.spec.ts` (logged-in page, needs a seeded unit, so not in `layout.spec.ts`): `checkPhoneLayout` at 360 on every state, both projects run (360 and 1280); `accept` and `multiple` asserted |

## Decisions
- ADR 0018: where feedback images are stored (Postgres) and where they are compressed (the
  phone). Proposed.

## Risks
- Neon free tier is small: 3 × ~300 KB × 6 months. Fifty submissions a month with three images
  is about 270 MB, too much. Mitigation: most have no or one image; operator watches size
  (runbook); the 6-month purge; if it grows, a new ADR moves images to object storage.
- Old or odd browsers without canvas compression: text-only fallback; server refuses big files.
- The collector runs on every logged-in page: kept tiny, errors in it are swallowed so it can
  never break a page.
- A script error message can contain a value (e.g. a JSON parse error quotes text). Mitigation: cut
  to 300 chars and the person sees the data before sending.
- Photos can show other children's data: the form says "Đừng đính kèm hình có tên, mặt trẻ em
  nếu không cần" (constitution VI).
