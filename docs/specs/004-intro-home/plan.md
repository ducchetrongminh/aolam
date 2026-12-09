# Plan 004: Intro home page

Spec: `./spec.md`. No new ADR: no dependency, data, hosting or auth change (ADRs 0006, 0007, 0008 apply
as they are). Acceptance criteria are named A1–A11 in spec order.

## Approach
`/` becomes one static page for everyone, rendered by Hono JSX in `src/app.tsx` (split into
`src/home.tsx` if it grows). It reads no database and no session data except "is there an email", which
only picks the main button. Same markup otherwise, so A6 is a string comparison in a test.

The landing rule of spec 002 (`units.get("/")` in `src/unit.tsx`) moves to a new route
`/vao-don-vi` (login required, same logic, same redirects). Two callers use it: the "Đơn vị của tôi"
button on `/`, and the Google callback when there is no `next` (today the fallback `/` did the
redirect). `safeNext` keeps `/` as its own fallback; only the callback's default changes.

Screenshots: a small Playwright script (`scripts/home-screenshots.ts`, already a dev dependency)
seeds fake members and writes phone and laptop PNGs into `public/img/`, committed (PO, 09/12/2026).
Served by the existing Workers `assets` binding: same origin, no cookie, no external request. `<img>`
has `alt` (Vietnamese), `loading="lazy"`, `width`/`height`.

Footer "không chính thức" line: already in `Layout` (`footer`); the intro page also shows it under the
description. Pages that have a footer today keep it (A5).

## Data
None. No personal data, no new cookie.

## Screens / routes
- `GET /`: intro page, 200 for everyone; button "Đăng nhập bằng Google" (`/dang-nhap/google`) or
  "Đơn vị của tôi" (`/vao-don-vi`).
- `GET /vao-don-vi`: the former landing redirect.
- Links: `/dieu-khoan`, public repository (URL from a constant).

## Testing
| AC | Test |
|----|------|
| A1 | integration (`test/app.test.ts`): logged out `/` has sections 1–7, link `/dang-nhap/google`, no "Đơn vị của tôi" button |
| A2 | integration: logged in `/` is 200 (no redirect), same body except the button |
| A3 | integration (`test/unit.test.ts`, moved landing cases): `/vao-don-vi` recent unit → only unit → list |
| A4 | integration (`test/auth.test.ts`): callback without `next` redirects to `/vao-don-vi` |
| A5 | e2e 360×640 and 1280×800: line visible without scrolling; integration: all `footer` pages contain it |
| A6 | integration: body with a seeded unit and member equals body without; no query on the app role (spy) |
| A7 | e2e: click link, URL `/dieu-khoan` |
| A8 | e2e `checkPhoneLayout` at 360 and 1280 plus computed body font ≥ 16 px |
| A9 | integration: every `<img>` has non-empty `alt`, `loading=lazy`, `width`, `height`, `src` starts `/img/`; fake-data check by review of the script's seed |
| A10 | integration: no `http(s)://` in `src`/`href` other than the repo link, no `<link>` to other hosts, no `set-cookie` header on `/` logged out |
| A11 | integration: page text has no "nhóm" |

## Decisions
None needed. Choice of fake-data screenshots by script (not hand-made) so they can be redone when the
UI changes.

## Risks
- Screenshots go stale when the UI changes: script is one command, noted in the task.
- Moving the landing route breaks existing tests that call `/`; they are updated in T1.
- Spec 002 AC L2 wording ("`/` redirects") must follow: PO amended 004; T1 updates spec 002 text with
  the PO's merge.
