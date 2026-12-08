import { and, count, eq } from "drizzle-orm";
import type { Tx } from "./db/client";
import { member } from "./db/schema";

// Counts of Đoàn sinh (any status) used by the delete rules (AC Q4, spec 002 D3) and the
// gender-change step (AC Q2). Row-level security limits every query to the open unit.

export async function countDoanSinh(tx: Tx, where?: ReturnType<typeof eq>): Promise<number> {
  const rows = await tx
    .select({ n: count() })
    .from(member)
    .where(and(eq(member.kind, "doan_sinh"), where));
  return rows[0]?.n ?? 0;
}

export const countInTroop = (tx: Tx, troopId: string) =>
  countDoanSinh(tx, eq(member.troopId, troopId));

export const countInSquad = (tx: Tx, squadId: string) =>
  countDoanSinh(tx, eq(member.squadId, squadId));

/** Đoàn sinh whose gender differs from `gender` (a Nam/Nữ Đoàn; Chung has none). */
export async function countOtherGender(
  tx: Tx,
  troopId: string,
  gender: "nam" | "nu" | "chung",
): Promise<number> {
  if (gender === "chung") return 0;
  const rows = await tx
    .select({ n: count() })
    .from(member)
    .where(
      and(
        eq(member.kind, "doan_sinh"),
        eq(member.troopId, troopId),
        eq(member.gender, gender === "nam" ? "nu" : "nam"),
      ),
    );
  return rows[0]?.n ?? 0;
}

/** Đoàn sinh đang sinh hoạt per Đoàn, for the Đoàn list. */
export async function activeCounts(tx: Tx): Promise<Map<string, number>> {
  const rows = await tx
    .select({ troopId: member.troopId, n: count() })
    .from(member)
    .where(and(eq(member.kind, "doan_sinh"), eq(member.status, "active")))
    .groupBy(member.troopId);
  return new Map(rows.flatMap((r) => (r.troopId ? [[r.troopId, r.n] as const] : [])));
}
