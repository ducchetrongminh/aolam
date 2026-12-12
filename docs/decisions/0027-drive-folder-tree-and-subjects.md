# 0027. Drive folders: a tree by subject, kept in our database; Drive catches up on open

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12)

## Context
Spec 013 (revised 12/12/2026) wants the Tệp screen to work like Google Drive: folders, then files.
Every file belongs to exactly one **subject** (the unit, a Đoàn, a Đoàn sinh, a Huynh trưởng, later
an activity), the tree is fixed by the app and users add their own folders. ADR 0024 modelled a flat
list (`drive_file` with `kind`, `troop_id`, `member_id`) and a folder cache (`drive_folder`). With
`drive.file` the app sees only what it created (ADR 0023), so the database must remember the tree.
Forces: permission by Đoàn must stay one query (Đoàn trưởng manage their Đoàn's subtree); a Đoàn
sinh who moves Đoàn must move on Drive too, without a Drive call inside the member-update request
(Workers free plan: 50 subrequests, 10 ms CPU); `Sao lưu` is visible to managers only; no real
data exists yet in `drive_folder` / `drive_file` (no screen writes to them), so they can be reshaped.

## Options
### Shape of the tree in the database
1. **One table `drive_folder` (id, parent, subject columns, system `slot`, name, Drive id) plus
   `drive_file` pointing to a folder.** The subject is stored as real nullable foreign keys
   (`troop_id`, `member_id`, later `activity_id`) with a check that the columns match `subject`;
   user-made folders copy the subject of their parent. Pros: foreign keys and cascades like every
   other table; Đoàn permission is a join on `troop_id`; the browser is "children of this folder".
   Cons: subject columns repeated on user-made folders.
2. **Polymorphic `subject_type` + `subject_id`.** Pros: one pair of columns. Cons: no foreign key, so
   deleting a Đoàn or Đoàn sinh leaves orphans and the isolation test cannot check it.
3. **Keep the flat `drive_file` and compute folders from `kind`/Đoàn/Đoàn sinh.** Pros: no new table
   shape. Cons: no user-made folders, no place for activity or backup folders; spec asks for them.

### How a folder follows a Đoàn sinh to a new Đoàn
4. **Derive, then catch up.** Children of a Đoàn's `Đoàn sinh` folder are the member folders whose
   member's current `troop_id` equals that Đoàn (a join, not `parent_id`). The transfer handler
   writes nothing new. When that folder is opened, up to 5 member folders whose recorded Drive
   parent differs from the right one are moved on Drive (`files.update addParents/removeParents`)
   and their `drive_parent_id` updated. Pros: member update stays DB-only and cheap; idempotent;
   works after a failure. Cons: Drive's tree can lag until someone opens the folder (the app never
   shows the lag).
5. **Move on Drive inside the transfer request.** Pros: Drive is right at once. Cons: a Drive call
   (and a possible Drive error) inside spec 001's request; the Đoàn's folders may not exist yet;
   a failure must be retried anyway.

### How the app learns about changes made on Drive
6. **On opening a folder, one `files.list` of its children (rate-limited to once per 60 s per
   folder), then reconcile**: missing or trashed → `gone_at` set; changed name → updated. Pros: one
   call per open, no background job, works with `drive.file`. Cons: change shows only on open.
7. **`changes.list` with a stored page token.** Pros: exact feed. Cons: token to keep per unit, replay
   logic, and it needs a job to be useful.
8. **No refresh.** Pros: simplest. Cons: deleted files stay listed until a view fails (ADR 0024).

## Decision
Options 1, 4 and 6.
- `drive_folder (id, unit_id, parent_id null, subject in ('unit','troop','member','leader'),
  troop_id null, member_id null, slot null, name, drive_id, drive_parent_id, manager_only,
  refreshed_at null, gone_at null, created_by null, created_at)`.
  - `slot` is set on system folders (`hanh_chinh`, `quyet_dinh`, `bien_ban`, `tai_chinh`,
    `tai_lieu`, `sao_luu`, `doan`, `doan_sinh`, `giay_to`, `anh`, `huynh_truong`, `hoat_dong`,
    `nam`, `khac`; the list lives in `src/drive-tree.ts`), and is null on user-made folders. System
    folders are unique per `(unit_id, subject, troop_id, member_id, slot)` (partial unique index);
    users cannot rename or delete them.
  - `manager_only = true` on `sao_luu`; everything under it is hidden from other leaders.
  - `parent_id` → same table (`unit_id, id`) `ON DELETE CASCADE` (rows only; Drive is untouched).
  - `troop_id` → `troop`, `member_id` → `member`, both `ON DELETE CASCADE`: deleting a Đoàn or a
    person removes their folder rows; **the files stay on Drive** (spec 013: Drive is the unit's).
    This replaces ADR 0024's "fall back to unit level" for Đoàn delete.
- `drive_file (id, unit_id, folder_id → drive_folder CASCADE, drive_id, name, mime, size,
  uploaded_by null, uploaded_at, gone_at null)`; unique `(unit_id, drive_id)`. `kind` is dropped.
  The subject of a file is its folder's.
- Who may manage a folder or file = manager, or the folder's Đoàn (for a Đoàn sinh folder, the
  member's **current** `troop_id`) is in the person's `troopsInCharge`. `hanh_chinh`, `huynh_truong`,
  `hoat_dong`, `khac` and everything under them: managers only.
- Folders are created lazily under a row lock on `drive_connection` (ADR 0024), parent chain first.
- The old tables are dropped and recreated in migration `0035` (no rows exist). Both keep
  row-level security.
- ADR 0024 stays Accepted for the upload and view parts (browser upload, Worker streaming, safe
  headers); its `drive_file` and `drive_folder` data lines are superseded by this ADR.

## Consequences
- Easier: any new subject (activity, spec 015) is a new column and a slot, not a new mechanism; the
  tree can change in one file; Đoàn permission and visibility are SQL.
- Easier: member-update (spec 001) needs no change; the catch-up is in the folder view.
- Harder: Drive's own tree can lag a transfer until the folder is opened; the app list is always
  right. A Đoàn delete removes its file list in the app (files remain on Drive).
- Harder: `Sao lưu` visibility is an app rule, not a row-level rule (RLS knows the unit, not the
  role); tests cover list, view and direct URL.
- A user who moves or deletes things on Drive by hand is only noticed on open, and only for things
  the app created.
