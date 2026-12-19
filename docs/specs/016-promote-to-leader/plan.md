# Plan 016: Promote a Đoàn sinh to Huynh trưởng

Spec: `./spec.md`. Builds on plans 001, 002, 007, 009 and ADRs 0006, 0011, 0015. ADR 0029 and
ADR 0030 are **Accepted** (PO, 2026-12-12).

## Approach
Promotion is **one UPDATE of the same `member` row** inside one transaction (`kind` changes,
`id` stays), so the số danh bộ, dates, bậc, camps and `roll_call` rows (which point at
`member.id`) follow with no copy. Four layers.

1. **Rules** (pure, `src/promote-rules.ts`, no database): `promotePatch(member)` returns the
   column changes (`kind` Huynh trưởng; `troopId`, `squadId`, `squadRole` null; `currentLevel` the
   chosen Huynh trưởng value, replacing the Đoàn sinh bậc); `demotePatch(member, troop, squad)` the reverse
   (`currentLevel` from `suggestLevel`, else `smallestLevel` of the
   Đoàn's ngành, as import does). Both can be tested as plain objects. Guardian and father/mother
   columns and the `leader_*` columns are **never written**: they stay stored and are only not
   shown for the other kind (spec: "giữ nhưng ẩn").
2. **Promote route** (`src/doan-sinh-actions.tsx`): `GET/POST /don-vi/:unit/doan-sinh/:id/len-huynh-truong`,
   `managersOnly` (like import and the other manager-only routes); the Đoàn sinh is read by id
   inside the unit under row-level security (a miss is "not found", ADR 0006) and with
   `kind = 'doan_sinh' and status = 'active'`. The POST takes `select id from unit for update`
   (the lock of the other manager actions), re-reads the row, then in order: validates the
   email (if typed; refused when it is already an account, allow-list entry or request,
   with the same messages as `invite.tsx`) and the chosen positions (the existing position
   rules in `positions.tsx`: caps, who may grant, `canGrantKeyRoles`), runs the UPDATE
   with `where kind = 'doan_sinh' and status = 'active'` (a second tab or a concurrent
   "Đã nghỉ" updates 0 rows → "đã xử lý" page, nothing changes), inserts positions
   (default `trainee_leader`) and the `allowed_email` entry with `member_id`. Roll call rows stay as they are: they
   name the Đoàn the person was marked in.
3. **Linking a login** (ADR 0030): `allowed_email.member_id`; `join_unit` inserts only the
   `account` when the entry has a member; `unit_by_token` also returns `linked_name` so the join
   page shows the record's name and does not ask for another; approval in `requests.tsx` takes
   an optional `ho-so` (member id): when set it inserts the `account` for that record instead of
   a new member, after checking, under the unit lock, that the record is an active Huynh
   trưởng without an account. A Huynh trưởng page for a record without an account gets "Mời đăng
   nhập" (email form) = the same allow-list insert, so "thêm sau" works too.
   `leaders.tsx` (`selectLeaders`, the SQL at line 36) and `positions.tsx` change `account`
   from inner to left join; code that reads `email` / `isAdmin` treats null as "chưa có tài
   khoản" (shown as a lozenge); roles stay computed from `account` only for logged-in users
   (`unit.tsx`), so a record without account gets no access by itself.
4. **Reverse route** (`src/leaders.tsx`): `GET/POST /don-vi/:unit/huynh-truong/:id/ve-doan-sinh`,
   `managersOnly`; same lock. Refused when the target is the last active manager (the existing
   rule and message of "Đã nghỉ" / "xóa", `leaders.tsx:141`); not for oneself. In order: delete
   the person's `position`, `troop_assignment` and `account` rows (the `position` foreign key
   includes `member_kind`, so they must go **before** the `kind` update), delete their
   `allowed_email`, then UPDATE `kind = 'doan_sinh'` with the chosen Đoàn (same gender or
   Chung, spec 001 rule reused from `chuyen-doan`) and optional Đội/Chúng/Đàn. The existing
   `member_doan_sinh_profile` check (Đoàn, birth date, gender) is the backstop: a Huynh trưởng
   with no birth date or gender cannot be reversed; the form asks for them first.

**Screens.** Đoàn sinh detail: button "Chuyển lên Huynh trưởng" (manager only, drawn with the
same helper that guards the POST, `canManageStructure`). Confirmation page lists what is lost and what is kept, then:
email (optional), bậc đang học (Kiên, Trì, Định, Lực; Trì pre-selected; may be empty), chức
vụ (check boxes, "Huynh trưởng Tập sự" pre-checked). Huynh trưởng detail: shows the new bậc;
"Chuyển về Đoàn sinh" and, when there is no account, "Mời đăng nhập". Requests page: a select
"Nối với hồ sơ chưa có tài khoản" per request, listing only those records. Mobile first, plain
forms, no script (plan 001 style; `uiux` skill patterns "add/assign an item on a person").
Vietnamese only (ADR 0002).

## Data
`*` = personal data (constitution VI). **No new category of personal data**: nothing is added to the
data terms, `TERMS_VERSION` unchanged (the guardian names and phone were already collected).

| Change | Column | Note |
|---|---|---|
| Huynh trưởng's current bậc | `member.current_level` check widened to the `LEVELS` codes plus `kien_huynh_truong`, `tri`, `dinh`, `luc`; new check: a `doan_sinh` row holds a `LEVELS` code or null, a `huynh_truong` row a Huynh trưởng value or null | ADR 0029 |
| Pre-made record to link | `allowed_email.member_id` integer null, foreign key `(unit_id, member_id)` → `member` on delete cascade | ADR 0030 |
| SQL functions | `join_unit`, `unit_by_token` replaced | ADR 0030 |

Nothing else changes: `kind`, `current_level`, the guardian*, `father_name`*, `mother_name`* and `leader_*`
columns already exist. Row-level security: unchanged (same tables, `unit_id` on every row). The
catalog and isolation tests (`test/catalog.ts`) cover the new columns.

## Screens / routes
- `GET|POST /don-vi/:unit/doan-sinh/:id/len-huynh-truong`
- `GET|POST /don-vi/:unit/huynh-truong/:id/ve-doan-sinh`
- `POST /don-vi/:unit/huynh-truong/:id/moi-dang-nhap` (email → allow list with `member_id`)
- `POST /don-vi/:unit/yeu-cau/:id/duyet` gains optional field `ho-so`
- Pages changed: Đoàn sinh detail, Huynh trưởng detail and list, requests, join (`/tham-gia/:token`),
  user guide (spec 010) gets a short section.

## Testing
AC numbers are the order in the spec: **A1–A9** Chuyển, **A10–A12** bậc, chức vụ, phụ huynh ẩn,
**N1–N2** số danh bộ, **L1–L4** đăng nhập, **R1–R3** chuyển ngược, **D1–D3** dữ liệu cũ, cách ly.

| AC | Test |
|---|---|
| A1, A2, A3 | `test/promote.test.ts`: button drawn for manager only; POST as Đoàn trưởng, Huynh trưởng thường, anonymous refused with the row unchanged; already-nghỉ, đã chuyển đi, and a Huynh trưởng refused |
| A4 | same file: GET lists lost data; no write on GET; cancel link |
| A5, A6, A7 | `test/promote-rules.test.ts` (patch is exactly the listed columns; guardian and `leader_*` untouched) and `test/promote.test.ts` (row in `huynh_truong` list, not in Đoàn sinh list, same id; squad leader slot freed; no position, no assignment, no admin) |
| A8, A9 | `test/promote.test.ts`: two POSTs, second refused; POST after "Đã nghỉ" refused; row consistent (the guarded `where`) |
| A10, A11 | `test/promote.test.ts`: default Trì, empty allowed, `current_level` saved (Kiên stored as `kien_huynh_truong`); the kind check refuses a Đoàn sinh bậc on a Huynh trưởng and the reverse; Tập sự default, unticked, Thường vụ cap refused, a non-key-role granter refused, nothing changes on refusal (one transaction) |
| A12 | `test/record-routes.test.ts` + `test/export.test.ts`: no guardian names or phone in page, Excel, record file after promotion; present again after reverse |
| N1, N2 | `test/promote.test.ts`: number kept; no auto-fill beyond spec 009 rules; the old number cannot be given to another person |
| L1, L2, L3 | `test/promote-login.test.ts`: allow-list entry with `member_id` + `join_unit` → one `account` on the same member, no new member; refused duplicate email (3 kinds); promotion without email works, no access |
| L4 | `test/promote-login.test.ts` + `test/requests.test.ts`: approval with `ho-so` links; without keeps today's behaviour; a record that already has an account, another unit's record, a Đoàn sinh id refused |
| R1, R2, R3 | `test/promote.test.ts`: reverse clears position, assignment, account, admin; keeps number, levels, dates; guardian shown again; no Đoàn / wrong gender / last manager / missing birth date refused; non-manager refused |
| D1 | `test/attendance.test.ts` addition: roll call rows of the member intact and still listed |
| D2 | `test/record-routes.test.ts`: mẫu Huynh trưởng with Đoàn sinh bậc and camps |
| D3 | `test/isolation.test.ts` addition: unit A manager POSTs both routes with an id of unit B → not found, B unchanged, for every new route and for `ho-so` |
| e2e | `e2e/promote.spec.ts`: manager promotes with email, the person opens the link and lands in the same record; reverse |

`npm run typecheck`, `lint`, `test`, `e2e -- --trace off` per task. Every task that touches unit
data gets `/security-review` (ADR 0011: children's and Huynh trưởng data share a table).

## Decisions
- [ADR 0029](../../decisions/0029-leader-current-level-column.md): Huynh trưởng's current bậc in `current_level` with the value `kien_huynh_truong` for Kiên (Accepted).
- [ADR 0030](../../decisions/0030-link-login-to-existing-member.md): link a login to an existing record (Accepted).

## Risks
- A Huynh trưởng without `account` vanishes from lists that inner-join `account`. T3 fixes the
  two known places and adds a test that lists one; grep for others in review.
- `position` foreign key carries `member_kind`: reverse must delete positions before the update,
  else the database refuses. Covered by R1.
- Hidden guardian data stays in the table for an adult: kept on the PO's word; if a data
  protection rule later says delete, a follow-up migration clears it for `huynh_truong` rows.
- `join_unit` is security-definer and runs before a unit is open: the new branch is tested for
  "entry of another unit", "member of another unit" and "member that now has an account".
- Reverse of an old promotion: the Đoàn sinh bậc was replaced on promotion; `suggestLevel` may differ from what
  it was. Accepted: the manager can edit it afterwards.
- Code that reads `current_level` as a Đoàn sinh bậc (`doan-sinh.tsx`, `export.tsx`, filters) must
  not meet a Huynh trưởng value: those read only `doan_sinh` rows, and `isLevel` guards the rest (T3 test).
