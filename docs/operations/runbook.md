# Runbook: deploy and operate (ADR 0009, 0010)

Production = Cloudflare Worker (+ static files, daily cron) → Hyperdrive (caching off) → Neon
PostgreSQL in Singapore. Deploys run from `.github/workflows/deploy.yml` on merge to `main`:
migrate as `aolam_owner`, then `wrangler deploy --env production`.
Test units and fake data only until the gates in ADR 0010 are met.

## One-time setup (needs the PO's accounts)

Do the steps in order. Keep a private note of every password, id and token you create; the
GitHub steps need them. All four services have a free plan; none needs a payment card for this.
Names such as `aolam` are the ones the code and `docker/roles.sql` expect.

### 1. Neon (the database)

1. Sign up at neon.com. Create a project: region **AWS Asia Pacific 1 (Singapore)**
   (`aws-ap-southeast-1`), Postgres 16, **database name `aolam`**.
2. Open **SQL Editor** (left menu), choose the `aolam` database, and run the statements below.
   Replace the two passwords with long random ones (use a password manager). They are the
   same statements as `docker/roles.sql`, with real passwords:

   ```sql
   CREATE ROLE aolam_owner LOGIN PASSWORD '<owner password>';
   CREATE ROLE aolam_app LOGIN PASSWORD '<app password>'
     NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;
   GRANT aolam_owner TO CURRENT_USER;   -- Neon: you must be a member to hand over ownership
   ALTER DATABASE aolam OWNER TO aolam_owner;
   GRANT ALL ON SCHEMA public TO aolam_owner;
   ```

   Check it worked: `SELECT datdba::regrole FROM pg_database WHERE datname = 'aolam';` must
   return `aolam_owner`. If the deploy later fails in "Migrate" with `permission denied for
   database aolam`, ownership was not handed over: run the `GRANT`/`ALTER DATABASE` lines
   again (read any error the editor shows) and re-run the failed job.

   Why two roles: `aolam_owner` changes the database structure (only the deploy workflow uses
   it); `aolam_app` is what the running app uses and cannot bypass the unit isolation.
3. You need **two connection strings**, one per role. Never mix them up: the owner string in
   Hyperdrive lets every unit see and change every other unit's data.

   | String | Role | Goes to | Used by |
   |---|---|---|---|
   | **A** | `aolam_owner` | GitHub secret `MIGRATE_DATABASE_URL` (step 3) | the deploy workflow only |
   | **B** | `aolam_app` | Hyperdrive (step 2.4) | the running app |

   Press **Connect** (project dashboard). Pick database `aolam`, role `aolam_owner`, and
   **turn "Connection pooling" off**. Copy the connection string; it looks like
   `postgresql://aolam_owner:<owner password>@ep-xxxx.ap-southeast-1.aws.neon.tech/aolam?sslmode=require`.
   This is **string A**. If `aolam_owner` is not in the role list, copy the string for any role
   and replace the user and password by hand.

   **String B** is the same string with user `aolam_app` and the app password from step 1.2:
   `postgresql://aolam_app:<app password>@ep-xxxx.ap-southeast-1.aws.neon.tech/aolam?sslmode=require`.
   Write it down now; step 2.4 needs it.

   Both hosts must have **no `-pooler`** in the name; Hyperdrive does its own pooling.

### 2. Cloudflare (where the app runs)

1. Sign up at dash.cloudflare.com (email + password, then confirm the email).
2. In the left menu open **Workers & Pages** (newer dashboards: **Compute → Workers & Pages**).
   Every Worker is published at `https://<worker name>.<subdomain>.workers.dev`, where
   `<subdomain>` is a name that belongs to your account and is chosen once:
   - If the page asks you to choose a subdomain (or shows a **Set up** / **Get started** box),
     type a short lowercase name (letters, digits, hyphens), e.g. `gdpt-aolam`, and confirm.
     Pick carefully: it appears in the app's address and in the Google redirect URI (step 5.3),
     and changing it later means updating both.
   - If it shows nothing to set up, the subdomain already exists. Look for **Subdomain** on the
     right-hand side of this page (or **Account details**) and read the name there.
   The app's address will then be `https://aolam.<subdomain>.workers.dev` (`aolam` is the
   Worker's name from `wrangler.jsonc`). Nothing is published yet; this only reserves the name.
3. Also copy the **Account ID** from the same page (right-hand column, with a copy button).
   You now have two values: the **subdomain** and the **Account ID** (`CLOUDFLARE_ACCOUNT_ID`).
4. Create the Hyperdrive config in the browser (no local repository needed). Left menu →
   **Storage & Databases → Hyperdrive** (older dashboards: **Workers & Pages → Hyperdrive**) →
   **Create configuration**. Take the values from **string B** (`aolam_app`) of step 1.3
   (`postgresql://<user>:<password>@<host>/<database>?sslmode=require`). **Not string A**: with
   `aolam_owner` (or `neondb_owner`) here, row-level security is bypassed and every unit sees
   and can change every other unit's data.
   - **Name**: `aolam`
   - **Database host**: the `<host>` part (`ep-xxxx.ap-southeast-1.aws.neon.tech`, no `-pooler`)
   - **Port**: `5432`
   - **Database name**: `aolam`
   - **Database user**: `aolam_app` (exactly this; not `aolam_owner`, not `neondb_owner`)
   - **Database password**: the app password from step 1.2
   - **Caching** (advanced / caching settings): **disable** it. The app reads data that must be
     fresh and isolated per unit.

   Press **Create**. Open the new config: its **ID** (32 characters, with a copy button) is
   `HYPERDRIVE_ID`. If the dashboard says it cannot connect, re-check host, user and password.
   (Developers with a local checkout can instead run `npx wrangler hyperdrive create aolam
   --caching-disabled --connection-string="<string B>"`.)
5. Create the API token: top-right profile icon → **My Profile → API Tokens → Create Token**
   → template **Edit Cloudflare Workers** → account: your account → **Continue → Create Token**.
   Copy it once (it is not shown again). This is `CLOUDFLARE_API_TOKEN`. If a later deploy
   fails with a permission error, edit the token and add the permission the error names.

### 3. GitHub (the automatic deploy)

Repository → **Settings → Secrets and variables → Actions**.

- Tab **Secrets → New repository secret**: `CLOUDFLARE_API_TOKEN` (step 2.5) and
  `MIGRATE_DATABASE_URL` (the `aolam_owner` string, step 1.3).
- Tab **Variables → New repository variable**: `CLOUDFLARE_ACCOUNT_ID` (step 2.3) and
  `HYPERDRIVE_ID` (step 2.4). Add `DEPLOY_ENABLED` = `true` last: it switches the deploy on.

### 4. First deploy (this creates the Worker)

You do **not** create the Worker or any Pages project by hand: the deploy creates the Worker
`aolam` itself. Once steps 1–3 are done (`DEPLOY_ENABLED` set last), merge a pull request into
`main`: the PR that adds this runbook is the first one. Then open GitHub → **Actions → Deploy**
and watch the run: it creates the tables, then publishes the Worker at
`https://aolam.<subdomain>.workers.dev`. When it is green, the Worker appears in Cloudflare →
**Workers & Pages**. The page opens, but Google login does not work until step 5. If a step
fails, the log says which; fix the setting and re-run the failed job (**Re-run failed jobs**).

### 5. Google login

1. Go to console.cloud.google.com, create a project (any name, e.g. "aolam").
2. **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform**):
   user type **External**; app name, your support email. Keep the publishing status
   **Testing**. Under **Test users** add the Google emails allowed to log in (max 100). Only
   these people can log in, so no real data arrives by accident (ADR 0009).
3. **Credentials → Create credentials → OAuth client ID** → type **Web application** →
   the form has two similar sections. Leave **Authorized JavaScript origins** empty (the app
   logs in on the server; that field rejects any address with a path, with the error "Invalid
   Origin: URIs must not contain a path"). Under **Authorized redirect URIs** → **Add URI**,
   paste the full address
   `https://aolam.<subdomain>.workers.dev/dang-nhap/google/phan-hoi` → **Create**.
   Copy the **Client ID** and **Client secret**.
4. Give them to the Worker as secrets (never put them in the repository). No local checkout
   is needed; the Worker `aolam` exists once the first deploy (step 4) is green:
   Cloudflare dashboard → **Workers & Pages** → click **aolam** → **Settings** →
   **Variables and Secrets** → **Add**. Add two entries, type **Secret** (not "Text"):
   - Name `GOOGLE_CLIENT_ID`, value: the Client ID from step 5.3.
   - Name `GOOGLE_CLIENT_SECRET`, value: the Client secret from step 5.3.

   Press **Deploy** (or **Save**) when the page offers it. Secrets survive later deploys.
   (With a local checkout: `npx wrangler secret put GOOGLE_CLIENT_ID --env production`, same for
   `GOOGLE_CLIENT_SECRET`.) Do not add a variable named `TEST_LOGIN`.
5. Open the site and log in with a listed email. The deploy workflow fails if `TEST_LOGIN` is
   in `wrangler.jsonc` or a production secret, and the code ignores it when `APP_ENV` is
   `production`.

## Google Drive for files (spec 013)

Units keep photos, papers and backups in their own Google Drive. The app asks for the
`drive.file` scope only (it sees just what it creates). It uses the same Google Cloud project as
login (step 5).

1. **Enable the Google Drive API.** Google Cloud → **APIs & Services → Library** → search
   "Google Drive API" → **Enable** (same project as login). Without it the connection succeeds
   but every Drive call is refused.
2. **Add the scope.** **OAuth consent screen / Data Access** → **Add or remove scopes** → add
   `.../auth/drive.file` (non-sensitive, no Google review).
3. **Redirect URI.** Credentials → the same OAuth client → **Authorized redirect URIs** → add
   `https://<site>/drive/callback` (next to the login one). It is one fixed address for every unit.
4. **Browser uploads need nothing else:** files go from the browser straight to Google with a
   session the Worker starts. **Authorized JavaScript origins** stays empty.
5. **Publish the consent screen** (Audience → **In production**). `drive.file` is a
   non-sensitive scope, so Google does not need to verify the app. While the status is **Testing**
   only the listed **Test users** can connect (any other Google account gets "access denied"), and
   Google expires refresh tokens after 7 days, so every unit would have to reconnect each week.
6. **`DRIVE_TOKEN_KEY` secret** (Worker → Settings → Variables and Secrets, type Secret):
   32 random bytes in base64, made once with `openssl rand -base64 32`. It encrypts every unit's
   refresh token (AES-GCM, bound to the unit). Keep a copy in the password manager: if it is
   lost or changed, no stored token decrypts, every unit shows "Mất kết nối Drive" and its
   managers press "Kết nối" again. No file is lost (files live on the units' Drives).
7. **Rotation.** Set the new key and deploy; all units then reconnect as above. Do it only if
   the key may have leaked. Revoking at Google (myaccount.google.com → Security → Third-party
   access) has the same effect for one unit.
8. **Request-count watch.** Drive API quota is per project (Google Cloud → APIs & Services →
   Google Drive API → Metrics). The app asks Drive at most once a minute per open folder plus
   one call per upload start and per view. If **Queries per minute** nears the limit, raise the
   quota request in the same page or lengthen the refresh interval in `src/drive-refresh.ts`.
9. **Check after deploy:** connect a unit, upload a file of 20 MB or more (more than one 8 MiB
   chunk; this also proves Google's CORS for resumed uploads), open it, press "Lưu bản sao lưu lên
   Drive" on the export page.

## AI connection (spec 016)

An AI app (Claude, ChatGPT, Gemini) works in one unit for a manager. The app is its own OAuth
server; the address to paste is `https://<site>/mcp`. Nothing to set up at Google or the AI
providers: AI apps register themselves (`POST /oauth/register`). No new secret.

- **Connect.** Manager → Quản lý đơn vị → **Kết nối AI** → follow the guide for the AI → consent
  page → **Đồng ý**. The consent page names the AI, the unit and the person.
- **Revoke.** Same page → **Thu hồi** next to the connection; takes effect on the next call
  (access and refresh token both stop). Leaving the unit, being demoted or the unit being
  suspended also revokes. If a manager cannot reach the page (account lost): delete the unit's
  connection in SQL as `aolam_owner`:
  `update ai_connection set revoked_at = now(), revoked_reason = 'user' where unit_id = <id> and revoked_at is null;`
- **Lifetime.** 90 days from grant (cap), 30 days without use. After that the AI app asks to
  connect again. `purge_expired()` (daily) removes old clients, codes and revoked rows.
- **Rotate / suspected leak.** No signing key exists: tokens are random and stored as hashes. Revoke
  all connections of the unit with the SQL above (drop `unit_id` for every unit). Managers
  connect again.
- **Rate limit or abuse.** The audit list on the page shows who, which tool and how many rows,
  never personal content. Unused clients are capped and purged after 24 hours.
- **A provider changes its flow** (new redirect address, new connector screen, different
  scopes): the server side is standard OAuth 2.1 + PKCE S256 + MCP over HTTP, so first read the
  provider's current custom-connector help page, then try the PO checklist below. Update the
  guide text in `src/ai-page.tsx` (`STEPS`) and the "Dùng trợ lý AI" article in
  `src/guide-content.ts`. If a provider needs something we do not do (e.g. a pre-registered
  client id), write an ADR before changing `src/ai-oauth.ts`. Remove the AI from the page's
  list while it is broken.
- **Before real data:** PO accepts the new terms (Điều 8a, version 2026-12-12c) and units tell
  their parents about AI use (Điều 12).

### PO checklist: real AI apps (T8, not automated)

Use a test unit with fake Đoàn sinh only. Put a cross (✓ / ✗ + date + note) in the table.
Fixture file: `test/fixtures` (a list of fake Đoàn sinh).

For each AI: (1) paste the address and connect, consent page shows right AI, unit, person;
(2) ask "liệt kê các Đoàn" and "liệt kê Đoàn sinh": names show, no phone, no address;
(3) give the fixture file, ask to import: AI shows a preview, nothing is in the app yet;
(4) approve: the Đoàn sinh appear in the app, the audit list on **Kết nối AI** shows one row;
(5) ask to change one Đoàn sinh's name: preview shows old → new, then approve;
(6) ask to delete someone: AI says it cannot; (7) **Thu hồi** in the app, ask the AI again:
it is refused.

| AI | Passed | Date | Notes |
|---|---|---|---|
| Claude (claude.ai) | | | |
| ChatGPT | | | |
| Gemini (custom app; English only, not for Workspace accounts at planning time) | | | |

Only the AIs with all seven steps passed stay in the guide; mark the others "đang thử" as the
page does now.

## Checks after the first deploy

- **Unit isolation (do this first).** Cloudflare → Hyperdrive → `aolam`: the database user must be
  `aolam_app`. Then in Neon → SQL Editor (database `aolam`) run:

  ```sql
  SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'aolam_app';
  SELECT DISTINCT tableowner FROM pg_tables WHERE schemaname = 'public';
  ```

  Expected: `false, false`, and only `aolam_owner`. In the app, with two test accounts, create
  two units: each must see only its own unit's data, and opening the other unit's address must
  send you away. If anything differs, follow "Hyperdrive uses the wrong role" below.
- Open the site, log in with a listed account, create a unit, delete it.
- **Idle cost:** leave it idle a few days, then read Neon's compute hours. If Hyperdrive keeps
  the database awake (cap: 100 compute-hours a month), tell the PO; the plan's fallback is a
  paid plan or option 2 of ADR 0009.
- **Query use:** Cloudflare dashboard → Hyperdrive; free cap is about 100,000 queries a day.
- Cron: `purge_expired()` runs daily at 20:17 UTC; check the Worker's cron logs once.

## Reading feedback and bug reports (spec 008)

Góp ý and báo lỗi land in `feedback` and `feedback_image`. The app has no screen for them and
its role cannot read them; read with the owner role (Neon SQL editor or `psql`).

```sql
-- Newest first. `debug` is the bug-report data (null for góp ý); `unit_id` is null outside a unit.
select id, created_at, kind, unit_id, leader_id, body, debug,
       (select count(*) from feedback_image i where i.feedback_id = f.id) as images
from feedback f order by created_at desc limit 50;

-- One image: save `bytes` as a .jpg (every image is a JPEG, at most 400 KB).
select bytes from feedback_image where feedback_id = 123 and position = 1;
```

Size check (the free tier is small, plan 008 Risks): `select pg_size_pretty(sum(octet_length(bytes))) from feedback_image;`.
Submissions are deleted after 6 months by the daily `purge_expired()`, and with their unit.

## AI connection (specs 016 and 017)

Any active Huynh trưởng may connect an AI app to their unit (ADR 0033). The consent page asks which groups
the AI gets (`members`, `structure`, `leaders`, `attendance`, `activities`, `assets`, `unit_info`, `files`),
each off, read, or read and write; nothing is on by default. The AI never has more rights than the person
who connected it. The endpoint is `POST /mcp` (stateless JSON-RPC); sign-in is OAuth with PKCE.

**Connect (for a Huynh trưởng).** Quản lý đơn vị → Kết nối AI → copy the address → in the AI app add a custom
connector with that address → sign in with Google → choose the unit → choose the groups → Đồng ý kết nối.
A scope cannot be changed later: connect again with other groups and revoke the old one.

**Revoke.** Kết nối AI → Thu hồi (the person's own, or any in the unit for a manager). Effect is immediate.
A connection also ends by itself after 90 days, after 30 days unused, or the moment its grantor stops being
an active Huynh trưởng of the unit. Refresh-token reuse revokes it (`revoked_reason = reuse`).

**Rotate / emergency.** Tokens are random and only their SHA-256 is stored. To cut every AI off at once, as the
owner role: `update ai_connection set revoked_at = now(), revoked_reason = 'user' where revoked_at is null;`.

**What an AI sees.** All columns classified `read` in `src/ai-schema.ts`; `pii` columns (phone, address,
birth place, parents' and guardian names) are write-only; `never` columns (ids of other tables, tokens,
Drive ids) are never sent. CI fails when a column is unclassified. Spec 017 narrows spec 016: the
guardian's name is no longer readable (an AI that read it before simply stops seeing it).

**Audit.** `ai_audit` (kept 12 months) has one row per write or refused call: group, tool, action, count,
never a name or a phone. `ai_touch` (ids only, 30 days) drives the "Do AI" mark on detail pages.

**Limits.** 100 calls per 10 minutes per connection; a write counts 5. A preview carries at most 200 items;
a read at most 100 rows. Upload through the AI is limited to `AI_UPLOAD_MAX` (ADR 0035).

**When a provider changes its flow.** The MCP shape is standard (initialize, tools/list, tools/call). If an
app stops connecting, check `/.well-known/oauth-protected-resource` and `/oauth/register` answer, then
the app's own release notes; do not loosen redirect-address checks to make an app work.

### PO checklist before real data (spec 017 T13)

Tick per provider (Claude, ChatGPT, Gemini) with a throwaway unit and fake children:

- [ ] Connect with `members: read` only. `list_members` works; asking it to change a status is refused.
- [ ] Connect with `members: write`. Ask it to mark one child "nghỉ": it shows a preview, you confirm in chat, the
      web shows the change and the "Do AI" mark.
- [ ] `attendance: write`: record a week's headcount and a roll call; overwrites are flagged in the preview.
- [ ] `activities: write`: create an activity and take its attendance.
- [ ] `assets: write`: add an asset and change its quantity.
- [ ] `files: write` (Drive connected): create a folder; upload a small file; check it opens in Drive.
- [ ] Ask the AI for a child's phone number and address: it cannot give them.
- [ ] Ask it to delete something: no such tool.
- [ ] Revoke on Kết nối AI: the next call fails at once.
- [ ] Note which tools each provider called correctly; if one cannot handle the `action` union, split that
      group's pair for it.

Provider results (fill in): Claude ____ · ChatGPT ____ · Gemini ____.

**Gate:** the terms (version 2026-12-13, Điều 8, 10, 12) are published; each unit gets parental consent with the
template below before any real child's data goes through an AI. Still open: real provider runs above.

**Mẫu giấy đồng ý của phụ huynh** (đơn vị giữ bản ký):

> **Giấy đồng ý của phụ huynh về việc dùng trợ lý AI trong quản lý đơn vị**
>
> Tôi là phụ huynh (người giám hộ) của em ……………………, Đoàn sinh của GĐPT ……………………
>
> Tôi biết và đồng ý để Huynh trưởng của đơn vị dùng trợ lý AI (Claude, ChatGPT, Gemini hoặc tương tự) hỗ trợ
> công việc quản lý. Khi đó họ tên, ngày sinh, bậc học, tình hình điểm danh và hoạt động của em có thể được
> gửi đến công ty cung cấp trợ lý AI, có thể ở nước ngoài. Số điện thoại, địa chỉ và tên của gia đình em không
> được gửi cho AI. Tôi có thể rút lại sự đồng ý bất cứ lúc nào bằng cách báo cho Huynh trưởng phụ trách.
>
> Ngày ……  Chữ ký phụ huynh ……………………

## Hyperdrive uses the wrong role (every unit sees all units)

Symptom: inside one unit the app shows other units' data. Cause: Hyperdrive connects as
`aolam_owner` (or another role that bypasses row-level security) instead of `aolam_app`.

1. If the app password is lost, set a new one in Neon → SQL Editor (database `aolam`):
   `ALTER ROLE aolam_app PASSWORD '<long random password>';`
2. Cloudflare → Hyperdrive → `aolam` → Settings: set **Database user** `aolam_app` and its
   password, save. No redeploy needed. If the user cannot be changed there, create a new config
   with string B (step 2.4), set the GitHub variable `HYPERDRIVE_ID` to its ID, and re-run the
   last Deploy run (**Re-run all jobs**).
3. The owner password was stored in Hyperdrive, so change it: `ALTER ROLE aolam_owner PASSWORD
   '<new password>';`, then update the GitHub secret `MIGRATE_DATABASE_URL` (string A).
4. Run the "Unit isolation" check above.

## Backups and restore (before real data, ADR 0010)

Not done yet. Needed: nightly encrypted dump stored off Neon, an alert when it fails or is
stale, and a restore drill into a scratch database. Record the drill here when done.

## Moving off the free tiers

The app only needs `DATABASE_URL`, Google keys and `APP_ENV`. To leave Cloudflare or Neon:
dump, restore into the new PostgreSQL 16, point `DATABASE_URL` at it, run `docker/roles.sql`
equivalents first. A Node entry point is not written yet (ADR 0009).

## Staging environment (spec 019)

Staging = isolated Cloudflare Worker `aolam-staging` (`https://aolam-staging.<subdomain>.workers.dev`,
`APP_ENV = "staging"`) → staging Hyperdrive (caching off) → separate Neon PostgreSQL database/branch.
Deploys run from `.github/workflows/deploy-staging.yml` on push to branch `staging` (or manual
`workflow_dispatch`). **Fake / demo data only (constitution VI): never copy real production data into staging.**

### 1. Neon (separate staging database)

1. In the project's Neon organization, create a **separate project**
   or a **separate database** (e.g. `aolam_staging` — or a dedicated `staging` branch with its own
   endpoint) in Singapore (`aws-ap-southeast-1`), Postgres 16.
2. Run the two-role setup from step 1.2 above with **new random passwords** distinct from production
   (`aolam_owner` owns the staging database; `aolam_app` has `NOBYPASSRLS`).
3. Copy the two non-pooler connection strings:
   - **Staging string A (`aolam_owner`)** → GitHub Environment `staging` secret `STAGING_MIGRATE_DATABASE_URL`.
   - **Staging string B (`aolam_app`)** → Cloudflare Hyperdrive staging config (step 2 below).

### 2. Cloudflare (`aolam-staging` Hyperdrive & access protection)

1. In Cloudflare Dashboard → **Storage & Databases → Hyperdrive → Create configuration**:
   - Name: `aolam-staging`, origin = **Staging string B (`aolam_app`)**, **caching OFF**.
   - Copy its Config ID → GitHub Environment `staging` variable `STAGING_HYPERDRIVE_ID`.
2. **Protect staging before enabling `TEST_LOGIN` (required when `TEST_LOGIN = "1"`):**
   - **Built-in HTTP Basic Auth (required for `TEST_LOGIN`):** set Worker secret `STAGING_BASIC_AUTH` to
     `<username>:<strong-password>` on `--env staging`:
     ```bash
     npx wrangler secret put STAGING_BASIC_AUTH --env staging
     ```
   - **Optional extra layer — Cloudflare Access (Zero Trust):** you may also protect
     `aolam-staging.<subdomain>.workers.dev` with an email allowlist policy in Cloudflare Zero Trust.
   - The app refuses `/dang-nhap-thu-nghiem` (404) on `APP_ENV = "staging"` unless `STAGING_BASIC_AUTH`
     is configured (unverified `Cf-Access-Jwt-Assertion` headers are never trusted). AI/MCP & OAuth
     routes (`/mcp`, `/oauth/*`, `/.well-known/*`) bypass Basic Auth and enforce their own auth so
     AI connections (spec 016) remain testable on staging.
3. Add staging Worker secrets (after the first staging deploy creates `aolam-staging`, or via `wrangler secret put --env staging`):
   - `TEST_LOGIN` = `1` (optional; only after step 2.2 protection is enabled; **never** add to `wrangler.jsonc`).
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (optional if testing Google login on staging;
     add `https://aolam-staging.<subdomain>.workers.dev/dang-nhap/google/phan-hoi` and
     `https://aolam-staging.<subdomain>.workers.dev/drive/callback` to Google Cloud OAuth Authorized Redirect URIs).

### 3. GitHub Actions secrets & variables (`staging`)

In GitHub repo → **Settings → Environments → New environment → `staging`** (or, if a collaborator
does not have Admin access to **Environments**, add the `STAGING_*` entries directly under
**Settings → Secrets and variables → Actions** — the `staging` job inherits repository-level
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`):
- **Variables**:
  - `STAGING_DEPLOY_ENABLED` = `true`
  - `CLOUDFLARE_ACCOUNT_ID` = `<account id>` (optional if already set at repository level)
  - `STAGING_HYPERDRIVE_ID` = `<staging Hyperdrive config id>` (CI fails if it matches production `HYPERDRIVE_ID`)
- **Secrets**:
  - `CLOUDFLARE_API_TOKEN` = token with Workers Scripts Edit permission (optional if already set at repository level)
  - `STAGING_MIGRATE_DATABASE_URL` = **Staging string A (`aolam_owner`)**

*(Note: when Neon creates a brand-new project with initial database name `aolam`, it automatically
creates `aolam_owner` as database owner with a Neon-managed password; only `aolam_app` needs to be
created in SQL Editor, and `aolam_owner`'s connection string is read from the Connect modal with
Connection pooling OFF.)*

Push to branch `staging` (or run **Actions → Deploy Staging → Run workflow**). Verify the amber
`STAGING` badge appears in the header, Basic Auth / Access prompts before login, and production data is untouched.
