import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Login sessions (ADR 0008). No unit, no user table: the email is the identity. The app role
 * has no rights on it; it goes through the session_* functions (drizzle/0002_session_functions.sql).
 */
export const session = pgTable("session", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
