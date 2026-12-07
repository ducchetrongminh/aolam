import { z } from "zod";

const schema = z.object({
  // Connection of the app role (never the owner). On Workers this comes from Hyperdrive.
  DATABASE_URL: z.string().url(),
});

export type Env = z.infer<typeof schema>;

/** Reads the Worker bindings once per request; throws a readable error if one is missing. */
export function parseEnv(raw: unknown): Env {
  return schema.parse(raw);
}
