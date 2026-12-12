// The write kit (spec 017 T3, plan "A write kit"): one preview/confirm pair per group, whose input is
// a discriminated union on `action`. A group file lists its actions; the kit does the rest:
//   preview: `plan` runs the web's own validators and writes nothing; the kit stores hashes only.
//   confirm: the same input plus preview_id; the kit takes the preview once (1 h), locks the unit
//     row, runs `plan` again and accepts only if the fingerprint (the current stored values of the
//     rows touched plus the intended result) is the one the preview saw. Any change → xem trước lại.
// Audit group and action, the rate weight and the "Do AI" marks are done in mcp.ts from the result.
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Group } from "./ai-groups";
import { savePreview, sha, takePreview } from "./ai-preview";
import { done, REVIEW_AGAIN, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";

/** Most items one preview may carry (plan "Caps"). */
export const MAX_ITEMS = 200;

export type Problem = { field?: string; row?: number; message: string };
export type Touched = NonNullable<ToolResult["touched"]>;

export type Plan =
  | { kind: "errors"; errors: Problem[] }
  | { kind: "none" }
  | {
      kind: "ready";
      /** What the person sees: old → new, never a stored PII value. */
      changes: unknown[];
      /** Hash of the current stored values of the rows touched and the intended result. */
      fingerprint: string;
      apply: () => Promise<{ affected: number; touched?: Touched }>;
    };

// biome-ignore lint/suspicious/noExplicitAny: each action has its own input shape, checked by its zod schema
export type Action<I = any> = {
  /** The `action` value an AI sends, e.g. "set_status". */
  action: string;
  description: string;
  /** Fields of the action, without `action`. */
  shape: z.ZodRawShape;
  /** Runs inside the unit's transaction. Returns undefined when the grantor may not (a "not found"). */
  plan: (ctx: ToolCtx, input: I) => Promise<Plan | ToolResult>;
};

const isResult = (p: Plan | ToolResult): p is ToolResult => "ok" in p;

export function defineWrites(group: Group, label: string, actions: Action[]): Tool[] {
  const kind = `change_${group}`;
  const byName = new Map(actions.map((a) => [a.action, a]));
  const variant = (a: Action, extra: z.ZodRawShape) =>
    z
      .object({ action: z.literal(a.action).describe(a.description), ...a.shape, ...extra })
      .strict();
  const previewVariants = actions.map((a) => variant(a, {}));
  const confirmVariants = actions.map((a) => variant(a, { preview_id: z.string().min(1).max(64) }));
  const previewIn = z.discriminatedUnion(
    "action",
    previewVariants as unknown as [
      (typeof previewVariants)[0],
      ...(typeof previewVariants)[number][],
    ],
  );
  const confirmIn = z.discriminatedUnion(
    "action",
    confirmVariants as unknown as [
      (typeof confirmVariants)[0],
      ...(typeof confirmVariants)[number][],
    ],
  );
  const list = actions.map((a) => a.action).join(", ");

  const run = async (ctx: ToolCtx, input: { action: string }) => {
    const a = byName.get(input.action) as Action;
    return { a, p: await a.plan(ctx, input) };
  };

  const preview: Tool<typeof previewIn> = {
    name: `preview_${group}_change`,
    group,
    level: "write",
    description:
      `Xem trước một thay đổi ở nhóm "${label}" (cũ → mới). Không ghi gì. Chọn action: ${list}. ` +
      `Trả về preview_id: sau khi người dùng đồng ý, gọi confirm_${group}_change với đúng các tham số đó và preview_id.`,
    schema: previewIn,
    write: false,
    run: async (ctx, input) => {
      const { p } = await run(ctx, input);
      if (isResult(p)) return p;
      if (p.kind === "errors")
        return refuse("Chưa ghi được, hãy sửa các lỗi rồi xem trước lại.", { errors: p.errors });
      if (p.kind === "none") return done({ message: "Không có gì thay đổi.", changes: [] });
      if (p.changes.length > MAX_ITEMS)
        return refuse(`Mỗi lần chỉ xem trước tối đa ${MAX_ITEMS} mục. Hãy chia nhỏ.`);
      const id = await savePreview(ctx, kind, await sha(input), p.fingerprint);
      return done({
        preview_id: id,
        valid_for_minutes: 60,
        action: input.action,
        changes: p.changes,
        next: `Cho người dùng xem các thay đổi, hỏi họ có đồng ý không, rồi gọi confirm_${group}_change.`,
      });
    },
  };

  const confirm: Tool<typeof confirmIn> = {
    name: `confirm_${group}_change`,
    group,
    level: "write",
    description:
      `Ghi thay đổi đã xem trước ở nhóm "${label}". Chỉ khi người dùng đã đồng ý. Gửi lại đúng các tham số ` +
      `của preview_${group}_change cùng preview_id. Dùng được một lần.`,
    schema: confirmIn,
    write: true,
    run: async (ctx, input) => {
      const { preview_id, ...rest } = input as { preview_id: string; action: string };
      const stored = await takePreview(ctx, preview_id, kind, await sha(rest));
      if (!stored) return refuse(REVIEW_AGAIN);
      // One confirm at a time per unit, as the web's import does.
      await ctx.tx.execute(sql`select 1 from unit for update`);
      const { a, p } = await run(ctx, rest);
      if (isResult(p)) return p;
      if (p.kind !== "ready" || p.fingerprint !== stored) return refuse(REVIEW_AGAIN);
      const out = await p.apply();
      return {
        ...done({ done: true, action: a.action, affected: out.affected }, out.affected),
        action: a.action,
        touched: out.touched,
      };
    },
  };
  return [preview, confirm] as unknown as Tool[];
}
