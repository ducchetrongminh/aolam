import { z } from "zod";

const schema = z.object({
  // Connection of the app role (never the owner). On Workers this comes from Hyperdrive.
  DATABASE_URL: z.string().url(),
  // Google OAuth client (ADR 0008). Absent in local runs that use the test login.
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Spec 013, ADR 0023: base64 of 32 random bytes; encrypts Drive refresh tokens. Absent = Drive
  // screens say "chưa cấu hình".
  DRIVE_TOKEN_KEY: z.string().optional(),
  APP_ENV: z.string().optional(),
  // "1" enables the test login unless APP_ENV is "production" (ADR 0008).
  TEST_LOGIN: z.string().optional(),
  // Spec 019: optional HTTP Basic Auth ("user:pass") Worker secret protecting staging.
  STAGING_BASIC_AUTH: z.string().optional(),
  // E2E only: base URL of a fake Google (e2e/fake-drive-server.ts). Ignored unless TEST_LOGIN is "1"
  // and APP_ENV is not "production", like the test login.
  DRIVE_FAKE_BASE: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

/** Reads the Worker bindings once per request; throws a readable error if one is missing. */
export function parseEnv(raw: unknown): Env {
  // Production reaches the database through the Hyperdrive binding (ADR 0009); it wins.
  const hyper = (raw as { HYPERDRIVE?: { connectionString?: string } } | null)?.HYPERDRIVE;
  return schema.parse(
    hyper?.connectionString ? { ...(raw as object), DATABASE_URL: hyper.connectionString } : raw,
  );
}
