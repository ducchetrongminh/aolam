# Tasks 022: Unit finance book and event ledgers

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [x] T1 Create migration `0044_finance_and_doc_kinds.sql` (`finance_book`, `finance_entry`, partial unique main book index, RLS & grants) and update `src/db/schema.ts` — covers AC 1, 5
- [x] T2 Implement `src/thu-chi.tsx` (main book auto-init, event books CRUD, entries CRUD, VND totals & filtering, strict `canEditFinance` gate) — covers AC 1–5
- [x] T3 Wire `Thu chi` into unit home tiles (`src/unit-home-view.tsx`) and Thủ quỹ navbar (`src/layout.tsx`) — covers AC 4
- [x] T4 Verify in `test/roles-7-matrix.test.ts` and live browser across desktop & mobile — covers AC 1–5
- [ ] T5 PO review of open questions (event carry-over & spec 006 export) and PR approval
