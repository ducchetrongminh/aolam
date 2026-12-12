# Plan 010: User guide (Tài liệu hướng dẫn sử dụng)

Spec: `./spec.md`. No new ADR: no dependency, data model, hosting or auth change (ADRs 0002, 0006,
0007 apply as they are). Image compression uses Playwright, already a dev dependency (see Decisions).
Acceptance criteria are named A1–A14 in spec order.

## Approach
A small guide of many pages, built to grow: one index page and one page per article, all static, rendered
by Hono JSX like the intro page (`src/home.tsx`, spec 004). No database, no session data except "is there
an email", which only picks the header menu. No guard: public like `/` and `/dieu-khoan`.

Content is a typed list in `src/guide-content.ts`: `{ slug, title, summary, who: ActorLabel[], body }`
(order = reading order). `src/guide.tsx` maps it to the index and to `GET /huong-dan/:slug` (unknown slug →
404 page). Adding an article later = one entry in the list, nothing else: the index, the previous/next links,
the search and the tests all read the list.

- **Index (A4).** `GET /huong-dan`: title, short intro, search box, one `NavRow` per article (name +
  summary), the unofficial line.
- **Search (A5).** A 15-line script (`public/huong-dan.js`, no dependency) hides rows whose name or summary lack the
  typed words (case and accent insensitive). Without script the box is hidden; the list is short anyway.
- **Article page (A6–A9).** Title, "Ai làm được" line from `who`, numbered steps, optional images, links
  "Về mục lục", "‹ Bài trước", "Bài sau ›", the unofficial line.
- **Entry points (A2, A3).** `Layout` header nav: "Hướng dẫn" next to "Góp ý" when `loggedIn`. Intro page:
  link "Hướng dẫn sử dụng" beside the main button. Logged-out visitors also get a footer link
  (`Layout footer`).
- **Screenshots (A11, A12).** `scripts/guide-screenshots.ts`, same shape as `scripts/home-screenshots.ts`
  (fake unit seeded and deleted). It writes **JPEG** with Playwright (`type: "jpeg", quality: 70`) at device
  scale 1 and viewport width ≤ 1000, into `public/img/huong-dan/`, then checks each file is ≤ 150 KB and
  fails if not (so "compress when saving into the repo" is built into the command, not a manual step).
  Fake data convention (PO, 12/12/2026, for every guide and doc screenshot from now on): unit "GĐPT Tinh Tấn", Đoàn named as the app names them by default (e.g. "Đoàn Thiếu Nam"). Committed. `<img>` has Vietnamese `alt`, `loading="lazy"`, `width`, `height`.
- **Answers to the open questions** (PO, 12/12/2026) are in the spec; the FAQ article starts with a few
  questions drawn from specs 001–008 and grows later.
- **Staying current.** Glossary entry "Hướng dẫn sử dụng" names `src/guide-content.ts` so a spec that changes
  a screen also updates the article (spec rule).

## Data
None. No personal data, no cookie. Screenshots use fake data only (constitution VI).

## Screens / routes
- `GET /huong-dan`: index, 200 for everyone.
- `GET /huong-dan/:slug`: article. First slugs: `bat-dau`, `huynh-truong`, `doan-sinh`, `ho-so` (added with spec 009), `nhap-excel`,
  `sinh-hoat`, `xuat-va-xoa-du-lieu`, `gop-y-bao-loi`, `hoi-dap`.
- Header link "Hướng dẫn" (logged in), footer link (everyone), intro page link.
- Links inside articles go to existing routes (`/dang-nhap/google`, `/tao-don-vi`, `/don-vi-cua-toi`,
  `/gop-y`, `/dieu-khoan`); unit pages are described in words, not linked (they need a unit id).

## Testing
| AC | Test |
|----|------|
| A1 | integration (`test/guide.test.ts`): logged out, index and every article from the list are 200, no redirect |
| A2 | integration: logged in, header of `/`, `/don-vi-cua-toi`, `/gop-y` has link `/huong-dan` "Hướng dẫn"; logged out has no menu |
| A3 | integration: `/` contains link `/huong-dan` (logged out and in) |
| A4 | integration: index has one link per list entry with its title and summary, `href` = `/huong-dan/<slug>` |
| A5 | e2e: type a word, only matching rows visible; clear, all visible |
| A6 | integration: each article has "Về mục lục"; first has no "Bài trước"; last has no "Bài sau"; middle ones link to the right neighbours |
| A7 | integration: the eight slugs above exist, each with at least one step |
| A8 | integration: every `who` label appears in `docs/domain/actors.md`; each article shows "Ai làm được" |
| A9 | integration: `<html lang="vi">`; no English UI words from a fixed list; reviewed against ADR 0002 |
| A10 | integration: every page contains "không phải sản phẩm chính thức" |
| A11 | integration: every `<img>` has non-empty `alt`, `loading=lazy`, `width`, `height`, `src` under `/img/huong-dan/`; page text has no email, phone number or name outside the fake list in the script |
| A12 | unit test (`test/guide-images.test.ts`): every file in `public/img/huong-dan/` ≤ 150 KB and longest side ≤ 1000 px; the script itself fails over the limit |
| A13 | e2e `checkPhoneLayout` at 360 and 1280 on index and two articles, body font ≥ 16 px, main width ≤ 56rem |
| A14 | integration: every `href` is `#id` with a matching id, or an existing route (request it: 200, or 302 to login, never 404) |

## Decisions
No ADR. Compression options considered for A12:
1. Playwright JPEG output with a size check in the script — no new dependency, one command. **Chosen.**
2. `sharp` or `pngquant` after the screenshot — better ratio, but a native dependency (ADR needed, constitution VIII).
3. Compress by hand — forgotten, so images grow.
If the ratio proves too weak, option 2 comes back as a new ADR.

## Risks
- Guide goes stale when screens change: one content file, glossary pointer, screenshots one command.
- Screenshots may leak real data if the seed changes: A11 checks text; the script seeds fixed fake names.
- JPEG on UI screenshots is slightly blurry at text edges; quality 70 at width ≤ 1000 keeps text readable. Check by eye in T3.
- Wording rests on specs 001–008; PO review of the drafted text is the only check on it.
