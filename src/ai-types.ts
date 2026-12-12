// Shared shapes of the AI tools (spec 016, ADR 0032).
import type { z } from "zod";
import type { Group, Level, Scope } from "./ai-groups";
import type { Tx } from "./db/client";
import type { Env } from "./env";
import type { Roles } from "./unit";

export type ToolCtx = {
  tx: Tx;
  unitId: number;
  roles: Roles;
  leader: { id: number; fullName: string };
  connection: { id: number; clientName: string };
  scope: Scope;
  /** Worker bindings: the Drive tools need the Drive key and Google client (spec 017 T10). */
  env: Env;
};

/** `ok: false` is a refusal: shown to the AI as an error, logged as "refused" for write tools. */
export type ToolResult = {
  ok: boolean;
  body: unknown;
  affected?: number;
  /** Set by write kits: the `action` value and the rows touched, for the audit and the "Do AI" mark. */
  action?: string;
  touched?: { entity: "member" | "activity" | "asset"; id: number }[];
};

export type Tool<S extends z.ZodType = z.ZodType> = {
  name: string;
  /** Spec 017 ADR 0033: no group = a reference tool every connection may call. */
  group?: Group;
  /** Level the connection needs in `group`. Default: `write` for write tools, else `read`. A preview needs `write`. */
  level?: Level;
  description: string;
  schema: S;
  /** Write tools never carry `destructiveHint`: the AI apps then ask the person to approve. */
  write: boolean;
  run: (ctx: ToolCtx, args: z.infer<S>) => Promise<ToolResult>;
};

export const done = (body: unknown, affected = 0): ToolResult => ({ ok: true, body, affected });
export const refuse = (message: string, more: Record<string, unknown> = {}): ToolResult => ({
  ok: false,
  body: { message, ...more },
});
export const REVIEW_AGAIN = "Dữ liệu đã thay đổi hoặc bản xem trước đã hết hạn. Hãy xem trước lại.";
