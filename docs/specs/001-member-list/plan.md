# Plan 001: Member list (Danh sách Đoàn sinh)

Spec: `./spec.md`. Builds on plan 002 (`../002-units-accounts/plan.md`) and ADRs 0006 (isolation),
0007 (stack), 0009 (hosting), all Accepted, and on ADR 0011 (members and accounts), **Accepted** (2026-12-08):
spec 002 T13 and this plan's T2 build on it (T1 does not depend on it). Acceptance criteria
are referred to by the IDs in "Testing", in spec order.

## Approach
Same shape as spec 002: Hono JSX pages rendered on the server, every form a normal `POST` that
validates with Zod, everything works without JavaScript. All routes live under
`/don-vi/<unit>/…` behind `unitGuard`, so each request already runs in one transaction with
`app.unit_id` set and the caller's `Roles` computed from the database (plan 002). This plan adds
no role check of its own; it only maps the spec's table onto the three existing facts:

| Spec says | Check (from `c.var.unit.roles`) |
|---|---|
| Thường vụ or Quản trị viên | `isManager` |
| Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên (chuyển Đoàn) | `canGrantKeyRoles` |
| Phụ trách Đoàn X | `troopsInCharge.includes(X)` |
| Everyone else | view only |

Three small helpers in one file (`src/member-access.ts`) turn that into the questions the routes
ask: `canManageStructure(roles)` (= `isManager`: add or delete Đoàn sinh, create, rename, delete
Đoàn, delete Đội/Chúng/Đàn), `canEditMember(roles, troopId)` (= `isManager` or in charge of
`troopId`), `canTransfer(roles)` (= `canGrantKeyRoles`). Every `POST` calls one of them first and
answers 403 otherwise, before reading the body; buttons are only drawn when the same helper says
yes. One helper per rule, tested per position (AC A3–A8).

**Pure rules in one module.** `src/member-rules.ts` (no database, no Hono) holds everything
the spec defines as a rule, so it is unit-tested without a server and 003 (import) reuses it:
- Dates are plain `YYYY-MM-DD` strings (no year-only mode, PO 08/12/2026): show as `dd/mm/yyyy`,
  parse from the date field, `compare`, range checks (1900-01-01 … today). Only the camp year is
  a year; `compareToYear` compares a date with it by year.
- Age (current year − birth year), branch age bands (6–12, 13–18, 19–50), gender-vs-Đoàn
  warning, the "3 months, no vow" reminder (from the join date, active members only), level suggestion (`suggestLevel`: latest `reached_on`, ties → later in the `NQ V.24` order; next bậc after a new exam date; `proposeLevel` takes the later of the two when one save has both, PO 08/12/2026).
- `fold(text)`: lower case, Unicode NFD, strip combining marks, `đ → d`; search matches when
  the folded name or dharma name contains the folded query.
- "Today" and "this year" come from `todayVN()` (Asia/Ho_Chi_Minh), injectable in tests.
- Levels and camps (`src/levels.ts`): code, Vietnamese label, branch, order, from `NQ V.24`
  and `NQ V.25`; the database stores the code.

**Isolation.** Every new table has `unit_id`, row-level security and the standard policy. Parent
rows are tied together with composite foreign keys that include `unit_id` (as `position` does), so
a row can never point at another unit's troop, squad or member even if the code is wrong. A
`troop_id` or `squad_id` posted in a form is looked up inside the unit (row-level security hides
the rest); a miss is the same validation error as a made-up id. Every task adds isolation tests
(ADR 0006): the same request with an id of unit B (where the user is also a leader) under unit A's
URL answers like a non-existent id and changes nothing in B.

**Search and sorting in code, not SQL.** A unit has about 50 Đoàn sinh (ADR 0006); the list page
loads all active ones in one query, filters with `fold` and sorts in the Worker. No `unaccent`
extension: it adds a dependency and cannot be indexed, and at this size it buys nothing. Sorting
uses `Intl.Collator("vi")` on given name (last word) then family name, as the Huynh trưởng list
already does. The list shows everyone, no pagination; if units grow far past a few hundred this is
the first thing to revisit (Risks).

**No-JavaScript choices** (UI, decided here, reviewed with screenshots in the PRs):
- *Date fields:* one text field `dd/mm/yyyy` (`parseInputDate`) per date, plus a calendar icon button at the end of the field (revealed by
  a few lines of script) that opens the browser's calendar through a hidden native date input and writes the
  pick back as dd/mm/yyyy; without JavaScript one just types (PO, 08/12/2026), range 1900-01-01 … today checked on the server, no "year only" mode (PO, 08/12/2026): when only the year is known the user picks 1 January.
- *Choosing a Đoàn, then its Đội/Chúng/Đàn:* two steps. "Thêm Đoàn sinh" and "Chuyển Đoàn" first
  show the Đoàn as a list of rows (or go straight on when there is only one); the form after it
  offers only that Đoàn's groups, each labelled with its kind (Đội, Chúng, Đàn). The server
  refuses an Đội for a girl or a Chúng for a boy with a message (AC E10).
- *Warnings that need an answer* (changing gender while in an Đội/Chúng; changing a Đoàn's
  gender): the form is shown again with the warning and a "Vẫn lưu" button that sends the same
  fields plus `xac-nhan=1`. Nothing is stored in between.
- *Status:* buttons on the detail page ("Đã nghỉ", "Đã chuyển đi", "Đưa lại sinh hoạt"), not a
  field in the edit form, like the Huynh trưởng pages.

**Deleting a unit (spec 002 AC D3, task T11 there).** `member.unit_id` references `unit` with
`ON DELETE RESTRICT`, so the database refuses. The same PR that adds `Member` hides "Xóa đơn vị"
(`unit-info.tsx`, `leaders.tsx`) and makes both delete routes refuse when the unit has any Đoàn
sinh, with a message saying why. A Đoàn sinh added between the check and the delete is a rare race: the
database still refuses (trigger or foreign key) and the person gets a generic error, not the message.

## Data
`*` = personal data (constitution VI); children's data above all. Only fields the spec lists.
All ids UUID; every table has `unit_id`, row-level security and the policy of plan 002; the
app role owns nothing. New tables are added to the catalog test automatically (it checks every
table with `unit_id`); there are no new `SECURITY DEFINER` functions.

| Table | Fields | Notes |
|---|---|---|
| `Squad` (Đội/Chúng/Đàn) | `id`, `unit_id`, `troop_id`, `name`, `kind` (`doi`, `chung`, `dan`) | Unique (`unit_id`, `troop_id`, `id`) for the member FK. Name unique per Đoàn ignoring case and extra spaces (index, as `troop`). FK (`unit_id`, `troop_id`) → `troop`, cascade. `kind` is set when the squad is created: `dan` in a Đồng Đoàn, else `doi` (Đoàn Nam), `chung` (Đoàn Nữ) or the chosen one (Đoàn Chung). Changing the Đoàn's gender to Nam turns its `chung` squads into `doi`, to Nữ turns `doi` into `chung`, to Chung leaves them (PO, 08/12/2026; AC Q2). The kind is stored, not derived, because a Đoàn Chung needs the chosen one. "`dan` iff the Đoàn is ngành Đồng" crosses tables, so the code enforces it and a test covers it |
| `Member` (thành viên; ADR 0011) | Created by spec 002 T13 with the common columns: `id`, `unit_id`, `kind` (`doan_sinh`, `huynh_truong`), `full_name`\*, `dharma_name`\*, `status`, `created_at`. **This plan adds** (T2): `birth_date`\*, `gender` (`nam`, `nu`)\*, `troop_id` (null), `squad_id` (null), `squad_role` (null, `leader` or `assistant`), `joined_on`, `vow_on`, `guardian_name`\*, `guardian_phone`\*, `current_level` (code, null), and the tu học columns below. `status` gains `transferred` (`active`, `inactive`, `transferred`) | `unit_id` → `unit` stays `ON DELETE CASCADE` (Huynh trưởng rows must go with a deleted unit); the refusal to delete a unit that has Đoàn sinh (spec 002 D3) is a **trigger** `BEFORE DELETE ON unit` that raises when any `doan_sinh` row exists, written in T2's migration, and the code checks first to show the message. (`unit_id`, `troop_id`) → `troop` **RESTRICT**: a Đoàn with any Đoàn sinh cannot be deleted (AC Q4). (`unit_id`, `troop_id`, `squad_id`) → `squad` **RESTRICT**, so a group always belongs to the member's own Đoàn and cannot be deleted while it has anyone. Check: a `doan_sinh` has `troop_id`, `birth_date` and `gender`. `squad_role` requires `squad_id` (check). Unique index on (`squad_id`) where `squad_role = 'leader'`: one trưởng per group (PO, 08/12/2026); the code checks first to name the holder, as for positions (plan 002 P4). Phó has no limit. Date order is a code rule (AC E3), not a check |

**Quá trình tu học is columns of `Member`, not tables** (PO, 08/12/2026): there are exactly twelve
bậc and three camps for Đoàn sinh (`NQ V.24`, `NQ V.25`), so each gets its own columns. This makes
"a bậc once, a camp one row" true by construction (no unique index to forget) and maps 1:1 onto
spec 003's template columns. For each of the 12 bậc `<code>`: `lv_<code>_on` (date, null = not
recorded) + `lv_<code>_exam_on` (date, null = no exam date); check: `exam_on` needs `_on`. For each of the 3 camps: `camp_<code>_year`
(null = did not attend) + `camp_<code>_passed` (boolean, default false; checks: passed needs a
year; `year` between 1900 and the current year is checked in code, the database cannot know
"now"). 12 × 2 + 3 × 2 = 30 columns, declared in `schema.ts` by looping over `LEVELS` and `CAMPS`
(`src/levels.ts`), so the list is written once. The **current bậc is stored** in `current_level` (PO, 08/12/2026), not computed. A new Đoàn sinh
gets the smallest bậc of the Đoàn's ngành. `suggestLevel(row, change)` in `member-rules.ts`
returns what to propose after a save of the tu học page: for a changed ngày lên bậc, the bậc with
the latest date (ties → later in the order); for a new ngày trúng cách of bậc X, the next bậc in
the ngành (none after Tung Bay, Chánh Thiện, Trực). The page shows the proposal with a confirm
button (`xac-nhan=1`); nothing changes until confirmed, and the stored value can also be edited by
hand on the edit form. Adding a bậc or camp later (the Nội quy changes) is one migration that adds columns.
No separate table also means no extra row-level-security policy, no cascade and no unit join.

`joined_on`/`vow_on`/`lv_*_on`/… are are `date` columns in the unit's calendar (no
time zone). The import (003) only inserts `Member` rows.
Spec 003 will need "same name (normalised) and same birth date or year" matching; that is a
read over `Member` and needs no extra column, so none is added here.

Migrations are generated by `drizzle-kit` from `src/db/schema.ts`; the `RESTRICT` rule and the
check constraints are in the same migration. Grants to the app role follow the pattern of
`drizzle/0000_app_role_grants.sql` (default privileges); no table is owned by the app role.

## Screens / routes
Vietnamese UI, one layout, 360px first and a wider layout from `md` (768px) to 1920px; tap
targets ≥ 44×44px (constitution IX, spec "Giao diện"). Paths are Vietnamese without diacritics
and hyphenated (plan 002). The unit home gets two new rows, "Đoàn sinh" and "Đoàn".
Skill `uiux` is run before each screen task (list, form, empty state, permission message).

| Route | Screen | Who |
|---|---|---|
| `/don-vi/<u>/doan-sinh` | List of Đoàn sinh đang sinh hoạt (`?dang=bang`: a table with chosen columns `?cot=`, sort `?sx=&h=`, filters `?q= doan= gt= bac=`; view and columns remembered in cookies `ds-dang`, `ds-cot`; server-rendered, no table library), grouped Đoàn → group → "Chưa xếp", count per group, search box (`?q=`), Đoàn filter (`?doan=`); `?trang-thai=da-nghi` shows "Đã nghỉ / chuyển đi" | Every leader |
| `/don-vi/<u>/doan-sinh/them` | Add: Đoàn picker, then the form | `isManager` |
| `/don-vi/<u>/doan-sinh/<id>` | Detail: whole profile, age, ngành with gender, chính thức or not, bậc đang học, tu học by date, warnings, reminder, `tel:` link; buttons by right | Every leader |
| `/don-vi/<u>/doan-sinh/<id>/sua` | Edit profile, group and role (not the Đoàn) | `canEditMember` |
| `/don-vi/<u>/doan-sinh/<id>/tu-hoc` (`GET`, `POST`) | Quá trình tu học: one page with the 12 bậc (grouped by ngành, current ngành first) and the 3 camps; each shows what is recorded; fill a field to record, change it to overwrite, empty it to remove | `canEditMember` |
| `/don-vi/<u>/doan-sinh/<id>/chuyen-doan` | Transfer: Đoàn picker, then optional group | `canTransfer` |
| `/don-vi/<u>/doan-sinh/<id>/trang-thai` (`POST`) | Đã nghỉ / Đã chuyển đi / Đang sinh hoạt | `canEditMember` |
| `/don-vi/<u>/doan-sinh/<id>/xoa` | Delete for good, one more confirmation | `isManager` |
| `/don-vi/<u>/doan` | Đoàn list (member counts from T3: đang sinh hoạt only); create (name, ngành, giới tính) | list: every leader; create: `isManager` |
| `/don-vi/<u>/doan/<id>` | Đoàn page: rename, change gender (with the "N Đoàn sinh sẽ khác giới tính" step), delete, its groups; "Thêm Đoàn sinh" | page: every leader; changes: `isManager`; groups: see next |
| `/don-vi/<u>/doan/<id>/nhom` (create), `/don-vi/<u>/nhom/<id>` (rename, delete) | Groups | create, rename: `canEditMember(roles, troop)`; delete: `isManager` |

Rows the viewer may not change show no button; a direct request is refused (403) all the same.
A page for an id that is not in this unit answers like a missing page (404, same body).

## Testing
Vitest against a real PostgreSQL as the app role (`npm test`); "Unit" = pure functions in
`member-rules.ts`; "Int" = request through the Hono app with a test session (real routes,
middleware, database, row-level security, permissions); "DB" = SQL constraints and policies;
"E2E" = Playwright against `wrangler dev`; "UI" = the Playwright layout check at 360px and 1280px
(no horizontal scroll, ≥ 44×44px) on every screen of the task; the layout is fluid up to 1920px and each screen is also screenshotted there. Seeds use fake names only. Every
route is tested with the same request from a non-manager and from a leader of the other unit
(P11-style, plan 002), posted directly, not through the form. A Playwright run per task walks the
new screens as a first-time user (UI checklist in `CLAUDE.md`).

| AC | Spec criterion (short) | Test | Task |
|---|---|---|---|
| A1 | Logged-out → login page, no data | Int | T1, T3 |
| A2 | Ids of unit B under unit A's URL (also for a leader of both) = non-existent; nothing read or changed | Int per route, DB (composite FKs reject a cross-unit `troop_id`/`squad_id`) | T1–T8 |
| A3 | Non-manager cannot add/delete Đoàn sinh, create/edit/delete Đoàn, delete a group; direct request refused, buttons hidden | Int (each position and a Huynh trưởng with no position), Unit (`member-access`) | T1, T4, T6, T7 |
| A4 | Only `canGrantKeyRoles` transfers; Liên Đoàn phó, Thủ quỹ, Đoàn trưởng refused | Int per position | T8 |
| A5 | In-charge creates and renames groups in own Đoàn only; others refused | Int | T1 |
| A6 | In-charge edits members of own Đoàn only, also via giao tạm | Int | T5, T6, T7 |
| A7 | Removing the position or giao tạm ends the right from the next request | Int | T5, T6, T7 |
| A8 | Leader with no position and no Đoàn sees every member and the parent's phone, no edit buttons | Int | T3 |
| V1 | List: active only, Đoàn → group → "Chưa xếp", counts, sort by name then family name, row = name, dharma name, bậc đang học | Int, Unit (sort) | T3 |
| V2 | Search by part of name or dharma name, ignoring case and accents ("duc" finds "Đức") | Unit (`fold`), Int | T3 |
| V3 | Filter by Đoàn | Int | T3 |
| V4 | Detail: profile, age, ngành + gender ("Thiếu Nữ", "Nam Oanh Vũ"), chính thức, bậc đang học, history by date | Int, Unit | T3 |
| V5 | "Đủ 3 tháng, chưa phát nguyện" on detail and list | Unit (clock injected), Int | T3 |
| V6 | Parent's phone is a `tel:` link | Int | T3 |
| E1 | Missing required field: not saved, the field named | Int | T4 |
| E2 | Future date, camp year after this year: not saved | Unit, Int | T4, T6 |
| E3 | Date order (birth ≤ others, vow ≥ join, pass ≥ reach), a date against a camp year by year | Unit (the examples in the spec), Int | T4, T6 |
| E4 | Each date is one `dd/mm/yyyy` field (1900-01-01 … today), shown `dd/mm/yyyy` everywhere, editable | Unit, Int, E2E | T3, T4, T5, T6 |
| E5 | Same-date (or same-year) bậc → the later one in the order is current | Unit | T3, T6 |
| E7 | Age outside the ngành's band: warning, still saved; shown on the detail page after saving (PO to confirm: no extra confirm step) | Unit, Int | T4, T5, T8 |
| E8 | Gender differs from a Nam/Nữ Đoàn: warning on add, edit and detail; Chung: none | Unit, Int | T4, T5 |
| E14 | Transfer only to a Đoàn of the member's gender or Chung, and only an active member; otherwise refused, also by direct post (PO, 08/12/2026) | Int | T8 |
| E9 | After save the list and detail show the new data | Int, E2E | T4, T5 |
| E10 | Group choice: Đội only for nam, Chúng only for nữ, Đàn any in a Đồng Đoàn | Int | T4, T5, T8 |
| E11 | Changing gender while in an Đội/Chúng: warned first; saved → "Chưa xếp", role gone | Int | T5 |
| E12 | Old role dropped when the group changes (edit; a role picked afresh with the new group is kept) or the Đoàn changes (transfer); to another Đoàn → "Chưa xếp" unless a group is chosen | Int | T5, T8 |
| L1 | Bậc of any ngành, grouped by ngành with the current one first | Int | T6 |
| L2 | Camp of any ngành, grouped the same way | Int | T6 |
| L3 | Moving to another ngành keeps the history | Int | T8 |
| L4 | Change or empty a ngày lên bậc / ngày trúng cách → the proposal is right (latest date; next bậc after a new exam date; none at the end of a ngành), nothing changes before confirming | Unit, Int | T6 |
| L6 | New Đoàn sinh gets the smallest bậc of the Đoàn's ngành | Int | T4 |
| S1 | Đã nghỉ / Đã chuyển đi leaves the active list, stays in "Đã nghỉ / chuyển đi", can be restored; a trưởng/phó role is dropped, the group kept (PO, 08/12/2026) | Int | T7 |
| S2 | Delete for good, with a second confirmation; nothing left, tu học included | Int, DB (no rows of the member in any table) | T7 |
| Q1 | Create a Đoàn with ngành and gender; name unique per unit | Int | T1 |
| Q2 | Change a Đoàn's gender after "N Đoàn sinh sẽ khác giới tính"; groups change kind as above; others refused | Int | T1, T2 |
| Q3 | Group kind by Đoàn ngành and gender; Chung must choose; name unique per Đoàn | Int, DB (index) | T1 |
| L5 | A bậc is recorded once and a camp is one row: the page shows what exists, saving overwrites (no second row possible) | Int, DB (columns) | T6 |
| E13 | Making someone trưởng of a group that has one: refused naming the holder; phó unlimited | Int, DB (unique index) | T4, T5 |
| Q4 | Delete a Đoàn or group that still has Đoàn sinh (any status): refused with the reason; rename always works | Int, DB (RESTRICT) | T2 |
| D3 | (spec 002) Unit with any Đoàn sinh: "Xóa đơn vị" hidden, direct request refused, DB refuses too | Int, DB | T2 |
| G1 | Vietnamese only; no horizontal scroll and ≥ 44×44px at 360px and 1280px (UI check); 1920px checked by one screenshot per screen | UI per task, UI-checklist review of screenshots | T1–T8 |

## Decisions
**ADR 0011: one `member` table for Đoàn sinh and Huynh trưởng, login in `account`**
(PO, 08/12/2026). It replaces `leader` and is done first as spec 002 T13, so the `member` table
exists before this plan's T2. Other hard-to-reverse choices were already made: row-level security
by `unit_id` (0006), the stack (0007), where the data lives (0009, 0010). The rest is data model
and screens the spec dictates, and rights that reuse plan 002's `Roles`. If the PO wants
database-level enforcement of the write rights too (a bigger design), say so on the PR and an ADR
will be written first.

## Decided by the PO (08/12/2026; the first two are added to spec 001 in this PR)
- One trưởng per Đội/Chúng/Đàn (phó: no limit, my reading).
- A bậc once per Đoàn sinh; a camp is one row, saving it again overwrites.
- Quá trình tu học is columns of `Member` (see Data), one page to edit them.
- Status (Đã nghỉ, Đã chuyển đi, restore): whoever may edit that Đoàn sinh (managers, and the
  Huynh trưởng in charge of the Đoàn).
- No "Đủ 3 tháng, chưa phát nguyện" reminder for Đã nghỉ / Đã chuyển đi.
- "N Đoàn sinh sẽ khác giới tính" counts all statuses.
- Dates: one date picker per date, no year-only flag (PO, 08/12/2026; spec 001 and 003 amended:
  an import cell with only a year is read as 1 January, with a warning).
- Huynh trưởng and Đoàn sinh share the `member` table (`kind`), login data moves to `account`;
  the Đoàn sinh columns (bậc, trại) also exist for Huynh trưởng, who keep their history (ADR
  0011). Huynh trưởng records without an account, and linking an email to an existing record, are
  for a later spec.
- `current_level` is stored; new Đoàn sinh get the smallest bậc of the ngành; the app proposes a
  change after a ngày lên bậc or a new ngày trúng cách (my reading: proposal with a confirm, not an
  automatic change).
- Squads change kind with the Đoàn's gender (spec 001, Q2).
- Chuyển Đoàn only to a Đoàn of the member's gender or Chung (AC E14; PO, build of T6–T8); only
  Đoàn sinh đang sinh hoạt are moved, a resting one is restored first (PO, 08/12/2026).
- Marking a Đoàn sinh Đã nghỉ / Đã chuyển đi drops a trưởng/phó role and keeps the group (AC S1).
- One tu học save with both a changed ngày lên bậc and a new ngày trúng cách proposes the later bậc
  in the `NQ V.24` order (`proposeLevel`).

## Risks
- **Children's personal data (constitution VI, ADR 0010).** This is the first feature that stores
  it. Collect only the listed fields; no names in logs, tests or screenshots (fake data only);
  `/security-review` on every task; no real data before the ADR 0010 gates (terms, consent, backups,
  restore drill; the dossiers were dropped, ADR 0010 amendment).
- **Rights are enforced in code, isolation in the database.** A missing `canEditMember` call is
  an authorization bug the database would not catch. Mitigation: one helper per rule, every route
  tested directly per position, and a test that walks every `POST` route of the app and posts it
  as a view-only leader (added in T4 and extended in each task).
- **Cross-table rules the database cannot check** (group kind vs Đoàn ngành, Đội for nam only).
  Covered by tests and by the composite foreign keys for the part that can be expressed.
- **Code names.** The glossary has `Member.vowDate` and `SquadLeader`; the schema here uses
  `vow_on` and `squad_role`. T2 reconciles the glossary with the schema (the schema is the source)
  and adds `MEMBER_GENDERS` (`nam`, `nu`) next to `GENDERS`, which includes `chung`.
- **List scales to one page.** Fine for about 50–150 people; if a unit grows much larger, paging
  or server-side search is needed (the rules module keeps the logic independent of where it runs).
- **Workers CPU (10 ms free plan).** One query for the list, folding and sorting in memory; T3
  measures a 150-member list locally and records it in the PR.
- **Dates and camp years are compared in one place.** All comparison goes through `compare` and
  `compareToYear` with the spec's examples as tests; no screen or query compares dates itself.
- **Spec 003 coupling.** 003 inserts `Member` (tu học columns included) and `Squad` and calls
  `member-rules.ts` (date parsing, group rules, warnings); changes to those here must keep it
  usable. 003's own plan will take them as they are.
- **Spec 002 T11** ships in T2's PR (the delete trigger and the hidden button must arrive
  together). T12 (deployment) is unaffected.
- **Shared table, two kinds.** Đoàn sinh routes must never read or change a `huynh_truong` row,
  and the Huynh trưởng pages never a `doan_sinh` row. Every query filters by `kind`; tests post
  a Huynh trưởng id to a Đoàn sinh route and the other way round (as A2).

## Amendment 2026-12-10: integer ids (ADR 0015)
The lines above that say ids are UUIDs, and the policy's `::uuid` cast, are superseded by
ADR 0015: every `id` is `integer GENERATED BY DEFAULT AS IDENTITY`, every `*_id` an integer, the
policy casts `::integer`. `createUnit` takes the unit's id with `nextval` before the insert.
Built in plan 006, task T1 (migration `drizzle/0025_integer_ids.sql`).
