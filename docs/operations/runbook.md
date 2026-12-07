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
3. Press **Connect** (project dashboard). Pick database `aolam`, role `aolam_owner`, and
   **turn "Connection pooling" off**. Copy the connection string; it looks like
   `postgresql://aolam_owner:<password>@ep-xxxx.ap-southeast-1.aws.neon.tech/aolam?sslmode=require`.
   This is `MIGRATE_DATABASE_URL`. Do the same for role `aolam_app` and keep that string too
   (needed in step 2). Both hosts must have **no `-pooler`** in the name; Hyperdrive does its
   own pooling.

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
   **Create configuration**. Take the values from the `aolam_app` connection string of step 1.3
   (`postgresql://<user>:<password>@<host>/<database>?sslmode=require`):
   - **Name**: `aolam`
   - **Database host**: the `<host>` part (`ep-xxxx.ap-southeast-1.aws.neon.tech`, no `-pooler`)
   - **Port**: `5432`
   - **Database name**: `aolam`; **Database user**: `aolam_app`; **Database password**: the app
     password from step 1.2
   - **Caching** (advanced / caching settings): **disable** it. The app reads data that must be
     fresh and isolated per unit.

   Press **Create**. Open the new config: its **ID** (32 characters, with a copy button) is
   `HYPERDRIVE_ID`. If the dashboard says it cannot connect, re-check host, user and password.
   (Developers with a local checkout can instead run `npx wrangler hyperdrive create aolam
   --caching-disabled --connection-string="<aolam_app string>"`.)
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
