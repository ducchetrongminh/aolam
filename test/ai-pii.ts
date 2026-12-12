// The PII scan harness (spec 017 T2, ADR 0034): put a unique marker in every `pii` column of a row,
// then check that none of them shows up in anything the AI is sent (read results, previews, errors).
import type pg from "pg";
import { expect } from "vitest";
import { AI_CLASSIFICATION, columnsOf } from "../src/ai-schema";

export const MARK = "PIIMARK";
const snake = (k: string) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

/** Every `pii` column of `member`, with a marker value no real data would equal. */
export const piiValues = (id: number): Record<string, string> =>
  Object.fromEntries(columnsOf("member", "pii").map((k) => [snake(k), `${MARK}${k}${id}`]));

/** Writes the markers into one member row (as the owner role). */
export async function seedPii(owner: pg.Client, memberId: number) {
  const v = piiValues(memberId);
  const cols = Object.keys(v);
  await owner.query(
    `update member set ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")} where id = $1`,
    [memberId, ...cols.map((c) => v[c])],
  );
  return v;
}

/** Fails if any marker appears in what the AI was sent. */
export function expectNoPii(...bodies: (string | undefined)[]) {
  for (const b of bodies) expect(b ?? "").not.toContain(MARK);
}

/** Tables the map knows (for tests that must cover them all). */
export const CLASSIFIED_TABLES = Object.keys(AI_CLASSIFICATION);
