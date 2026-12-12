# Plan 009: User guide (Tài liệu hướng dẫn sử dụng)

Spec: `./spec.md`. No new ADR: no dependency, data model, hosting or auth change (ADRs 0002, 0006,
0007 apply as they are). Acceptance criteria are named A1–A11 in spec order.

## Approach
One static page `GET /huong-dan`, rendered by Hono JSX in a new `src/guide.tsx`, same pattern as the
intro page (`src/home.tsx`, spec 004). It reads no database and no session data except "is there an
email", which only picks the header menu (`Layout loggedIn`). No guard: public like `/` and
`/dieu-khoan`.

Content is a typed array in `src/guide-content.ts`: `{ id, title, who: ActorLabel[], steps: Child[] }`.
The page maps it to the table of contents (`<nav>` of `#id` anchors) and the sections, so the
contents list and the sections cannot drift. `who` uses the Vietnamese names from `docs/domain/actors.md`;
a test reads that file and checks every label exists (A6).

Defaults taken from the spec's proposals for the open questions (PO to correct in this PR if wrong):
one long page; screenshots only for two hard steps (Excel import, roll call); no PDF (browser print);
Claude drafts the text from specs 001–008, PO reviews in the PR.

- **Entry points (A2, A3).** `Layout` header nav gets "Hướng dẫn" next to "Góp ý" when `loggedIn`.
  The intro page gets a link "Hướng dẫn sử dụng" beside the main button. Logged-out visitors reach
  the guide from the intro page and from the footer link added to `Layout footer`.
- **Table of contents (A4).** Plain anchor links, `scroll-margin-top` on sections. No script.
- **Search box.** In "Cái gì" but with no acceptance criterion; kept simple: a 15-line script
  (`public/huong-dan.js`, no dependency) hides sections whose text lacks the typed words. Without
  script the box is hidden and the browser's find still works. Tested in e2e as a bonus, not an AC;
  PO may drop it (see Risks).
- **Screenshots.** Extend the existing script (`scripts/home-screenshots.ts` pattern, ADR-free,
  Playwright already a dev dependency) into `scripts/guide-screenshots.ts`: seeds fake members, writes
  PNGs into `public/img/huong-dan/`, committed. `<img>` has Vietnamese `alt`, `loading="lazy"`,
  `width`, `height` (A9, A10). Redone with one command when the UI changes.
- **Unofficial line (A8).** Same text as the intro page, shown under the title and in the footer.
- **Layout (A10).** `max-w-4xl` main column (`Layout` default); text ≥ 16 px; every link ≥ 44 px.
  No tables wider than the screen: steps are numbered lists.
- **Staying current.** A line in `docs/specs/` conventions is not added; instead the `build` task
  list of any later spec that changes a screen is reminded by the glossary entry "Hướng dẫn sử dụng"
  naming `src/guide-content.ts`. (Spec rule: spec changes behavior → guide changes.)

## Data
None. No personal data, no cookie. Screenshots use fake data only (constitution VI).

## Screens / routes
- `GET /huong-dan`: the guide, 200 for everyone, anchors `#bat-dau`, `#huynh-truong`, `#doan-sinh`,
  `#nhap-excel`, `#sinh-hoat`, `#xuat-du-lieu`, `#xoa-don-vi`, `#gop-y`, `#hoi-dap`.
- Header link "Hướng dẫn" (logged in), footer link (everyone), intro page link.
- Links inside the guide go to existing routes (`/dang-nhap/google`, `/tao-don-vi`, `/don-vi-cua-toi`,
  `/gop-y`, `/dieu-khoan`); unit-specific pages are described in words, not linked (they need a unit id).

## Testing
| AC | Test |
|----|------|
| A1 | integration (`test/guide.test.ts`): logged out `GET /huong-dan` is 200, no redirect, contains every section title |
| A2 | integration: logged in, header of `/`, `/don-vi-cua-toi` and `/gop-y` contains link `/huong-dan` "Hướng dẫn"; logged out header has no menu |
| A3 | integration: `/` body contains link `/huong-dan` (logged out and in) |
| A4 | integration: every ToC `href="#x"` has an element `id="x"`; e2e: click an entry, URL hash set and section in viewport |
| A5 | integration: the nine section ids and titles exist, each with at least one step |
| A6 | integration: every section's `who` labels appear in `docs/domain/actors.md`; each section shows "Ai làm được" line |
| A7 | integration: page text has no Latin-only user-facing sentence from a list of English words used in UI (`Submit`, `Loading`, …) and `<html lang="vi">`; reviewed against ADR 0002 |
| A8 | integration: text "không phải sản phẩm chính thức" on the page; e2e: visible |
| A9 | integration: each `<img>` has non-empty `alt`, `loading=lazy`, `width`, `height`, `src` under `/img/huong-dan/`; page text has no email, phone number or name outside the fake list in `scripts/guide-screenshots.ts` |
| A10 | e2e `checkPhoneLayout` at 360 and 1280, body font ≥ 16 px, main width ≤ 56rem |
| A11 | integration: every `href` on the page is either `#id` with a matching id, or an existing route path (checked by requesting it: status 200 or 302 to login, never 404) |

## Decisions
None needed (no hard-to-reverse choice). Screenshots made by a script, not by hand, so they can be redone.

## Risks
- Guide goes stale when screens change: content lives in one file, glossary entry points to it, screenshots are one command.
- Screenshots may leak real data if the seed is changed: A9 test checks text; script seeds fixed fake names.
- Search box has no AC: if PO does not want it, delete T3's search part; nothing else depends on it.
- Text accuracy rests on specs 001–008; PO review of the drafted text is the only check on wording.
