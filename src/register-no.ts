import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { member, registerSequence } from "./db/schema";

// Số danh bộ Gia đình (spec 009, 3b): one sequence per unit, shared by Đoàn sinh and Huynh trưởng,
// never reset, never a duplicate (a unique index in the database, `member_family_register_no`).

export const REGISTER_PREFIX_MAX = 10;

export const formatRegisterNo = (prefix: string, digits: number, n: number) =>
  `${prefix}${String(n).padStart(digits, "0")}`;

/** Same comparison as the unique index: lower case, outer spaces ignored. */
const same = (col: unknown, no: string) => sql`lower(trim(${col})) = lower(trim(${no}))`;

/** Name of the person (any kind, any status) who holds `no`, or undefined. */
export async function registerNoHolder(
  tx: Tx,
  no: string,
  exceptId?: number,
): Promise<string | undefined> {
  const rows = await tx
    .select({ id: member.id, name: member.fullName })
    .from(member)
    .where(and(isNotNull(member.familyRegisterNo), same(member.familyRegisterNo, no)));
  return rows.find((r) => r.id !== exceptId)?.name;
}

/** A unit made before the table existed, or seeded by hand, gets its default row. */
export const ensureSequence = (tx: Tx, unitId: number) =>
  tx.insert(registerSequence).values({ unitId }).onConflictDoNothing();

/** Takes the next free number of the unit's sequence (skips numbers typed by hand). */
export async function takeRegisterNo(tx: Tx, unitId: number): Promise<string | undefined> {
  await ensureSequence(tx, unitId);
  for (let i = 0; i < 10000; i++) {
    const row = (
      await tx
        .update(registerSequence)
        .set({ nextNo: sql`${registerSequence.nextNo} + 1` })
        .where(eq(registerSequence.unitId, unitId))
        .returning({
          prefix: registerSequence.prefix,
          digits: registerSequence.digits,
          taken: sql<number>`${registerSequence.nextNo} - 1`,
        })
    )[0];
    if (!row) return undefined;
    const no = formatRegisterNo(row.prefix, row.digits, row.taken);
    if (!(await registerNoHolder(tx, no))) return no;
  }
  return undefined;
}

/**
 * After saving a person: a person with a vow date and no number gets the next one (N1). A vow
 * date removed later or a number edited by hand never changes the sequence.
 */
export async function fillRegisterNo(tx: Tx, unitId: number, memberId: number): Promise<void> {
  const m = (await tx.select().from(member).where(eq(member.id, memberId)))[0];
  if (!m?.vowOn || m.familyRegisterNo) return;
  const no = await takeRegisterNo(tx, unitId);
  if (no) await tx.update(member).set({ familyRegisterNo: no }).where(eq(member.id, memberId));
}

const missing = and(isNotNull(member.vowOn), isNull(member.familyRegisterNo));

/** How many people "fill the empty ones" would number now, and the first and last number. */
export async function countMissingRegisterNos(tx: Tx): Promise<number> {
  const r = await tx.select({ n: sql<number>`count(*)::int` }).from(member).where(missing);
  return r[0]?.n ?? 0;
}

/** Numbers everyone with a vow date and no number, by vow date then id (N4). */
export async function fillAllRegisterNos(tx: Tx, unitId: number): Promise<number> {
  const rows = await tx
    .select({ id: member.id })
    .from(member)
    .where(missing)
    .orderBy(asc(member.vowOn), asc(member.id));
  let n = 0;
  for (const r of rows) {
    const no = await takeRegisterNo(tx, unitId);
    if (!no) break;
    await tx.update(member).set({ familyRegisterNo: no }).where(eq(member.id, r.id));
    n++;
  }
  return n;
}

export type RegisterFormat = { prefix: string; digits: number; nextNo: number };

export async function registerFormat(tx: Tx, unitId: number): Promise<RegisterFormat> {
  const r = (
    await tx.select().from(registerSequence).where(eq(registerSequence.unitId, unitId))
  )[0];
  return r
    ? { prefix: r.prefix, digits: r.digits, nextNo: r.nextNo }
    : { prefix: "", digits: 3, nextNo: 1 };
}
