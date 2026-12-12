# Plan 017: AI full access

Spec: `./spec.md` (Approved, PO 2026-12-12). Builds on plan 016 (MCP endpoint, OAuth, guard, preview/confirm,
audit; T1–T6 shipped) and on the plans of the features it opens (001, 002, 007, 011, 012, 013, 014).
Needs **ADR 0033** (scopes, who may connect), **ADR 0034** (field classification: read all but PII) and
**ADR 0035** (file upload through MCP), all **Proposed**: the PO accepts them before `/build`.
Acceptance criteria are referred to by the IDs in "Testing", in spec order.

## Approach
No new service, no dependency. Spec 016 built the door; this plan adds **rooms**. Four changes to the shared
parts, then one task per group of tools.

1. **Groups and scopes (ADR 0033).** Tools get a `group` and an `access` (`read` | `write`). `ai_connection`
   gets a `scope` column. The consent page lists the groups with off / chỉ đọc / đọc và ghi, all off by
   default. `tools/list` returns only tools the connection's scope allows, and `tools/call` refuses the rest
   (a refusal is audited). Any active Huynh trưởng may connect; the per-call check is "active leader of the
   unit", then each tool applies the web's role helper from `member-access.ts` (`canEditMember`,
   `canTransfer`, `canEditAsset`, `canDeleteActivity`…) so the AI never has more than the grantor.
2. **Field classification (ADR 0034).** `src/ai-schema.ts` becomes a map: per table, every column is `read`,
   `pii` or `never`; a test fails on an unclassified column. Read tools project only `read` columns; write tools
   accept `read` and `pii` columns the web lets the grantor edit. `describe_schema` is generated from the map
   and the zod schemas, so it is always true, for every group.
3. **A write kit, not 20 hand-written pairs.** Spec 016 wrote `preview_import` / `confirm_import` and the edit
   pair by hand. T3 extracts `defineWrite({group, kind, input, plan, commit})`: `plan(tx, input)` runs the web's
   validators and returns `{result, affected, fingerprint}` without writing; `commit(tx, input)` writes. The kit
   stores `ai_preview` (hashes only), exposes **one pair per group**, `preview_<group>_change` and
   `confirm_<group>_change`, whose input is a zod **discriminated union on `action`** (e.g. `{action: "set_status",
   …}`), so about 8 pairs cover all writes and `tools/list` stays readable for the AI. At confirm it re-runs `plan`
   under `FOR UPDATE` on the unit row (as `import.tsx` does) and compares fingerprints; any change →
   "xem trước lại". The fingerprint covers the *current stored values* of the rows touched, so a change by
   someone else between preview and confirm is caught (spec 016 S2 for every group). The existing import and
   edit tools move onto the kit with no change in behaviour (their tests stay).
4. **Rules reused, not copied.** Most web write paths live inside route handlers in `.tsx` files
   (`activity.tsx`, `assets.tsx`, `roll-call.tsx`, `headcount.tsx`, `leaders.tsx`, `unit-info.tsx`,
   `doan-sinh-actions.tsx`). Each group task first **extracts the pure validation and the write into a
   function both the page and the tool call** (as spec 016 did for `commitImport` and `validateMemberChange`),
   with the page's tests unchanged, then adds the tool. No tool has its own copy of a rule.

**Groups and tools** (names final in the tasks; reads are `list_*` / `get_*`, writes go through the kit):

| Group | Reads | Write actions (`preview_/confirm_<group>_change`) | Role helper |
|---|---|---|---|
| `members` | `list_members`, `get_member`, `list_troops` | `add_members`, `update_member` (incl. PII fields), `set_status`, `transfer`, `set_study_level` / tự học; import stays `preview_import` / `confirm_import` | `canEditMember`, `canTransfer`, `canManageStructure` |
| `structure` | `list_squads` | `create_squad`, `rename_squad`, `assign_squad` | `canEditMember` (own Đoàn) |
| `leaders` | `list_leaders`, `get_leader` | `update_leader`, `update_leader_record`, `set_leave`, `return_leader` | spec 002 helpers in `leaders.tsx` |
| `attendance` | `get_week`, `get_headcount`, `get_roll_call`, history | `set_headcount`, `set_roll_call` | spec 007 rules in `headcount.tsx`, `roll-call.tsx` |
| `activities` | `list_activities`, `get_activity` | `create_activity`, `update_activity`, `set_activity_roll_call` | spec 012 rules in `activity-rules.ts` |
| `assets` | `list_assets`, `get_asset` | `create_asset`, `update_asset`, `set_quantity` | `canEditAsset`, `asset-rules.ts` |
| `unit_info` | `get_unit` | `update_unit` | managers (`managersOnly`) |
| `files` | `list_files` | `create_folder`, `rename_folder`, `rename_file`; `preview_upload` / `confirm_upload` (ADR 0035) | `drive-tree.ts` helpers |
| (no group) | `describe_schema`, `get_guide`, `convert_date` (lunar) | none | none |

No tool exists for: delete, role or position change, assigning a Đoàn's leader, join approval or invite,
connection management, Drive connect or disconnect, leaving the unit, export, reading file content.
`convert_date` waits for spec 014 (not built yet): its task is last and may slip without blocking the rest.

**Markers and audit.** `ai_audit` gains `action` (the `action` value of the call, e.g. `set_status`) and
`group`. A new table `ai_touch (unit_id, audit_id, entity, entity_id, at)` records the ids of rows the AI
created or changed (ids only). Detail pages (Đoàn sinh, Huynh trưởng, hoạt động, khí mãnh) show a small
"Do AI" mark for 30 days when a row exists; that is the only change to those pages.

**Caps.** Reads: at most 100 rows a call, with `limit` / `offset`. Writes: at most 200 items a preview. Rate
limit as spec 016 (100 calls / 10 min); a write call counts 5 (ADR 0031 said "tune after real use").

## Data
Migration after the latest on main (number taken at build time).
- `ai_connection.scope jsonb not null default '{}'`; backfill existing rows to `{"members": "write"}` (ADR 0033).
  Check constraint: keys in the group list, values `read` | `write`.
- `ai_preview.kind`: the check `('import','edit')` widens to the list of groups' kinds (the constraint is
  rewritten in the migration; no data change).
- `ai_audit`: add `tool_group text`, `action text` (null for spec 016 rows). No personal content, as before.
- `ai_touch` (unit table, RLS `unit_isolation`, cascade from `unit`): ids only; purged after 30 days with
  `purge_expired()` (extended); never exported (spec 006) or in the feedback debug payload (spec 008), tested.
- Personal data (constitution VI): none stored by this feature beyond what the web already stores. PII
  columns (ADR 0034) are written through existing validators and never returned.
- Owner functions: `ai_token_lookup` also returns `scope`; the migration updates it and `APP_FUNCTIONS`
  and the catalog test follow.

## Screens / routes
- `GET/POST /oauth/authorize` consent page: group toggles (off / chỉ đọc / đọc và ghi), plain-words
  description of each group, the PII sentence ("số điện thoại, địa chỉ… chỉ AI ghi được, không đọc"), the
  warning about the AI provider, 90 days. Unit picker now lists units where the person is an active leader.
- `GET /don-vi/:unit/ket-noi-ai`: open to every Huynh trưởng (managers: whole unit's connections and log;
  others: own). Shows each connection's groups and level; audit log has a group filter.
- Detail pages: the "Do AI" mark. No other web page changes.
- `POST /mcp`: unchanged shape; new tools.

## Testing
Vitest against `app.request` and the real database with `test/fake-ai.ts` (extended: connect with a chosen
scope, call tools), as plan 016. Real AI apps cannot run in CI; the PO checklist covers them (T14).
Each group's task adds `test/ai-<group>.test.ts`; the web pages' existing tests must stay green (they prove
the extraction did not change behaviour).

| ID | Acceptance criterion | How |
|---|---|---|
| P1 | Only enabled groups are callable | `ai-scope.test.ts`: scope `{members: write}`: `list_assets` refused, `list_members` ok; `tools/list` omits the rest |
| P2 | Read-only blocks writes | `ai-scope.test.ts`: every write tool under `read` refused, every read tool ok, for every group (table-driven over `AI_GROUPS`) |
| P3 | Same rights as the grantor | `ai-rights.test.ts`: roles × (group, action) table against the web helpers; Đoàn trưởng edits own Đoàn only; Huynh trưởng thường cannot edit leaders or unit info; refusal text equals the web's |
| P4 | Unit isolation | extend `ai-isolation.test.ts` to every new tool: ids of unit Y never found; catalog test: `ai_touch` has RLS |
| P5 | Tool list fixed | `ai-tools.test.ts`: snapshot of tool names; fails on any delete, role, approve, invite, connection, export, file-read tool |
| P6 | Reads never contain PII | `ai-schema.test.ts`: every column classified; `ai-pii.test.ts`: seed a value in each `pii` column of each table, call every read tool and every preview and error path, scan all bodies |
| R1 | Lists match web, paged, capped | per-group tests compare `list_*` with the page's query; limit 100, offset works |
| R2 | Lunar conversion | `ai-calendar.test.ts` against spec 014's fixtures (when 014 is built) |
| W1 | Preview writes nothing | kit test: row counts and `updated` stamps unchanged after every `preview_*`, per group |
| W2 | Stale or expired preview refused; double confirm once | kit test: change between preview and confirm, 1 h clock, altered input, second confirm; per group |
| W3 | Confirm writes exactly the preview, via the web's validators | per-group tests assert same validation errors and messages as the page's tests (shared fixtures) |
| W4 | One audit row per write, no personal content | `ai-audit.test.ts`: group, action, count; scan rows for seeded names, dates, phones |
| W5 | "Do AI" mark | `ai-touch.test.ts`: row created by AI shows the mark on the detail page, gone after 30 days (injected clock) |
| W6 | PII written, new value in preview, old never | `ai-pii.test.ts` write path: valid → written on confirm; preview shows new and only "đã có giá trị, sẽ thay" / "chưa có"; invalid refused per row; audit has field names only |
| A1 | Attendance rules of spec 007 | `ai-attendance.test.ts`: weekday rule, who may write, overwrite flagged in preview, history kept |
| A2 | Person outside the Đoàn refused per row | `ai-attendance.test.ts` |
| A3 | Activity rules of spec 012 | `ai-activities.test.ts` |
| B1 | Asset rules of spec 011 | `ai-assets.test.ts` |
| B2 | Transfer rights and Drive folder move | `ai-members.test.ts`: only `canTransfer`; preview names old → new Đoàn and the Drive move; fake Drive records the move |
| B3 | Leader and unit edits need the web's rights | `ai-leaders.test.ts`, `ai-unit.test.ts` |
| B4 | Folder create and rename stay in the unit tree | `ai-files.test.ts` with `test/fake-drive.ts`: system folders refused; Drive not connected refused |
| U1 | Upload preview and confirm; no read-back | `ai-upload.test.ts`: preview shows path, size, type, "không nén"; size mismatch refused; no tool returns file content |
| U2 | Upload refused: Drive off, other unit's folder, over limit | `ai-upload.test.ts`; the over-limit text names the web page |
| L1 | Rate limit, writes weigh more | `ai-guard.test.ts` extended |
| L2 | Row caps | per-group tests: 101st row of a read, 201st of a write refused |
| L3 | Revoke or expiry stops every tool | `ai-guard.test.ts` over the whole tool table |
| G1 | Vietnamese, 360–1920 px, 44 px targets | `e2e/ai-connection.spec.ts` extended: consent with toggles, connection list; `/uiux` review |

Also: `ai-secrets.test.ts` (no token or hash in export, debug payload, logs) stays; `ai-touch` is added to its scan;
CPU time of the heaviest preview per group (100 rows) and of an upload at `AI_UPLOAD_MAX` recorded in their PRs.

## Decisions
- ADR 0033 — [AI scopes per connection, and who may connect](../../decisions/0033-ai-scopes-and-who-may-connect.md)
- ADR 0034 — [What the AI reads: everything except PII, by column classification](../../decisions/0034-ai-field-classification.md)
- ADR 0035 — [How an AI uploads a file to the unit's Drive](../../decisions/0035-ai-file-upload.md)

## Risks
- **More Huynh trưởng can connect, more children's data reaches AI providers.** Terms and parental-consent
  wording (spec 016 T7, still open) must be accepted before any real data, and now cover all leaders; T14
  blocks on it. Scopes default off.
- **Guardian name becomes write-only** (spec 017 PII list, narrower than spec 016). AIs that relied on reading
  it stop seeing it; noted in ADR 0034 and the runbook.
- **Many tools confuse AI apps.** One pair per group with an `action` union keeps `tools/list` near 25
  entries; the PO checklist checks that each provider calls them correctly. If one provider cannot handle
  unions, split the pair for that group.
- **Upload through MCP may be too small to be useful** (ADR 0035). T12 starts with a measured spike and can
  stop; the PO then chooses.
- **Free-plan CPU (10 ms).** Writes re-run `plan` at confirm; heavy groups (roll call of a big Đoàn) are
  measured in their PR; 200-item cap on previews.
- **Extraction churn.** Moving write code out of `.tsx` handlers touches working pages. Mitigation: extraction
  and tool land in one task per group with the page tests unchanged, and no behaviour change in the page.
- **Spec 014 (lunar) is not built.** `convert_date` is the last task and may wait.
- **Provider quirks** still cannot be tested from CI (as plan 016); T14 records which AIs passed.
