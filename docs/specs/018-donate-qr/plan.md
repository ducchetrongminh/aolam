# Plan 018: Donate by QR code

Spec: `./spec.md`

## Approach
Static content, no database, no new dependency. One shared component `DonateCard` (in a new
`src/donate.tsx`) renders the call-to-action sentence, the QR `<img>` (`/img/ung-ho-qr.jpg`, a file
served by the existing `public` assets) and the "voluntary / unofficial" line. It is used by the
home page (before the "Về dự án" footer block) and by a new public route `GET /ung-ho`
(`donateRoutes`, mounted in `app.tsx` like `termsRoutes`, no login needed, `Layout footer`).
`Layout` gets two links: "Ủng hộ" in the "Khác ▾" menu (logged-in users) and in its footer. The home
page has its own dark footer, so it gets the link in its "Dự án" column. The `<img>` has fixed
`width`/`height` (no layout jump), `loading="lazy"`, Vietnamese `alt`, and is a first-party file.

## Data
None. No personal data collected or stored. The QR image already shows the account holder name and
account number (PO's choice, spec "Cái gì"); nothing else about it is added to the page text.

## Screens / routes
- `GET /ung-ho` (public): title, sentence, large QR, unofficial line.
- `/`: new "Ủng hộ Áo Lam" block.
- Header menu "Khác ▾": item "Ủng hộ" → `/ung-ho`. Layout footer and home footer: link "Ủng hộ".

## Testing
| Criterion | Test | Task |
|---|---|---|
| `/` shows block with QR, alt, holder name | `test/home.test.ts`: logged out and in | T1 |
| "Khác ▾" has "Ủng hộ" → `/ung-ho` | `test/donate.test.ts`: logged-in page HTML | T2 |
| `/ung-ho` public, no redirect | `test/donate.test.ts`: 200 without cookie | T1 |
| Footer link | `test/donate.test.ts`: page with `footer` | T2 |
| 360 px and 1280 px, QR scannable, no horizontal scroll | `e2e/donate.spec.ts` (uses `e2e/layout.ts` helpers) | T3 |
| First-party image, no new cookie, no data collected | unit test: `<img src>` starts with `/`, no `set-cookie` | T1 |
| No block, nag or pop-up elsewhere | `test/donate.test.ts`: unit pages do not contain `/ung-ho` body block | T2 |
| Voluntary and unofficial wording | `test/donate.test.ts`: text present | T1 |

## Decisions
No ADR: no dependency, data model, hosting or auth change.

## Risks
- The JPG is a Messenger screenshot (about 680×900). Must stay scannable when scaled down on a
  phone; checked in T3 by screenshot, and by decoding the QR from the served file in a one-off check.
- Changing the account later means replacing the file only; nothing in code names it.
