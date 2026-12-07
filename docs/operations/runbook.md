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
   ALTER DATABASE aolam OWNER TO aolam_owner;
   ```

   Why two roles: `aolam_owner` changes the database structure (only the deploy workflow uses
   it); `aolam_app` is what the running app uses and cannot bypass the unit isolation.
3. Press **Connect** (project dashboard). Pick database `aolam`, role `aolam_owner`, and
   **turn "Connection pooling" off**. Copy the connection string; it looks like
   `postgresql://aolam_owner:<password>@ep-xxxx.ap-southeast-1.aws.neon.tech/aolam?sslmode=require`.
   This is `MIGRATE_DATABASE_URL`. Do the same for role `aolam_app` and keep that string too
   (needed in step 2). Both hosts must have **no `-pooler`** in the name; Hyperdrive does its
   own pooling.

### 2. Cloudflare (where the app runs)

1. Sign up at dash.cloudflare.com. Open **Workers & Pages** once so the account gets its
   `workers.dev` name. Note two things: the **Account ID** (right-hand column of that page) and
   the **subdomain** (shown as `<subdomain>.workers.dev`).
2. Create the Hyperdrive config. On your computer, in the repository folder:

   ```sh
   npm ci
   npx wrangler login          # opens the browser; allow access
   npx wrangler hyperdrive create aolam --caching-disabled \
     --connection-string="<the aolam_app connection string from step 1.3>"
   ```

   It prints an **id** (32 characters). That is `HYPERDRIVE_ID`. Caching must stay off:
   the app reads data that must be fresh and isolated per unit.
3. Create the API token: top-right profile icon → **My Profile → API Tokens → Create Token**
   → template **Edit Cloudflare Workers** → account: your account → **Continue → Create Token**.
   Copy it once (it is not shown again). This is `CLOUDFLARE_API_TOKEN`. If a later deploy
   fails with a permission error, edit the token and add the permission the error names.

### 3. GitHub (the automatic deploy)

Repository → **Settings → Secrets and variables → Actions**.

- Tab **Secrets → New repository secret**: `CLOUDFLARE_API_TOKEN` (step 2.3) and
  `MIGRATE_DATABASE_URL` (the `aolam_owner` string, step 1.3).
- Tab **Variables → New repository variable**: `CLOUDFLARE_ACCOUNT_ID` (step 2.1) and
  `HYPERDRIVE_ID` (step 2.2). Add `DEPLOY_ENABLED` = `true` last: it switches the deploy on.

### 4. First deploy

**Actions → Deploy → Run workflow** is not offered (it runs on merge), so merge any change
to `main`, or push an empty-diff doc edit through a PR. Watch **Actions → Deploy**: it creates
the tables, then publishes the Worker at `https://aolam.<subdomain>.workers.dev`. The
page opens, but Google login does not work until step 5. If a step fails, the log says which;
fix the setting and re-run the failed job.

### 5. Google login

1. Go to console.cloud.google.com, create a project (any name, e.g. "aolam").
2. **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform**):
   user type **External**; app name, your support email. Keep the publishing status
   **Testing**. Under **Test users** add the Google emails allowed to log in (max 100). Only
   these people can log in, so no real data arrives by accident (ADR 0009).
3. **Credentials → Create credentials → OAuth client ID** → type **Web application** →
   under **Authorized redirect URIs** add
   `https://aolam.<subdomain>.workers.dev/dang-nhap/google/phan-hoi` → **Create**.
   Copy the **Client ID** and **Client secret**.
4. Give them to the Worker as secrets (never put them in the repository). Each command asks
   you to paste the value:

   ```sh
   npx wrangler secret put GOOGLE_CLIENT_ID --env production
   npx wrangler secret put GOOGLE_CLIENT_SECRET --env production
   ```
5. Open the site and log in with a listed email. The deploy workflow fails if `TEST_LOGIN` is
   in `wrangler.jsonc` or a production secret, and the code ignores it when `APP_ENV` is
   `production`.

## Checks after the first deploy

- Open the site, log in with a listed account, create a unit, delete it.
- **Idle cost:** leave it idle a few days, then read Neon's compute hours. If Hyperdrive keeps
  the database awake (cap: 100 compute-hours a month), tell the PO; the plan's fallback is a
  paid plan or option 2 of ADR 0009.
- **Query use:** Cloudflare dashboard → Hyperdrive; free cap is about 100,000 queries a day.
- Cron: `purge_expired()` runs daily at 20:17 UTC; check the Worker's cron logs once.

## Backups and restore (before real data, ADR 0010)

Not done yet. Needed: nightly encrypted dump stored off Neon, an alert when it fails or is
stale, and a restore drill into a scratch database. Record the drill here when done.

## Moving off the free tiers

The app only needs `DATABASE_URL`, Google keys and `APP_ENV`. To leave Cloudflare or Neon:
dump, restore into the new PostgreSQL 16, point `DATABASE_URL` at it, run `docker/roles.sql`
equivalents first. A Node entry point is not written yet (ADR 0009).
