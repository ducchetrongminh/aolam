// Shared shapes of the AI tools (spec 016, ADR 0032).
import type { z } from "zod";
import type { Tx } from "./db/client";
import type { Roles } from "./unit";

export type ToolCtx = {
  tx: Tx;
  unitId: number;
  roles: Roles;
  leader: { id: number; fullName: string };
  connection: { id: number; clientName: string };
};

/** `ok: false` is a refusal: shown to the AI as an error, logged as "refused" for write tools. */
export type ToolResult = { ok: boolean; body: unknown; affected?: number };

export type Tool<S extends z.ZodType = z.ZodType> = {
  name: string;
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
