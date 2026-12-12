// What the AI may see (ADR 0032): an allowlist, never a deny list. A column added to `member`
// later is invisible to the AI until someone adds it here on purpose (spec 016, Q4).
import type { member } from "./db/schema";
import { CAMPS, campOnCol, LEVELS, levelOnCol } from "./levels";

/** Every key a read tool may put on a Đoàn sinh. Test: nothing else is ever returned. */
export const AI_MEMBER_FIELDS = [
  "id",
  "full_name",
  "dharma_name",
  "birth_date",
  "gender",
  "troop",
  "squad",
  "squad_role",
  "joined_on",
  "vow_on",
  "current_level",
  "levels",
  "camps",
  "guardian_name",
  "status",
] as const;

/** Written by the AI, never returned (guardian phone, address). */
export const WRITE_ONLY_FIELDS = ["guardian_phone", "address"] as const;

type Row = typeof member.$inferSelect;

export function memberView(m: Row, troop: string | null, squad: string | null) {
  const levels: Record<string, string> = {};
  for (const l of LEVELS) {
    const v = m[levelOnCol(l.code)];
    if (v) levels[l.code] = v;
  }
  const camps: Record<string, string> = {};
  for (const k of CAMPS) {
    const v = m[campOnCol(k.code)];
    if (v) camps[k.code] = v;
  }
  return {
    id: m.id,
    full_name: m.fullName,
    dharma_name: m.dharmaName,
    birth_date: m.birthDate,
    gender: m.gender,
    troop,
    squad,
    squad_role: m.squadRole,
    joined_on: m.joinedOn,
    vow_on: m.vowOn,
    current_level: m.currentLevel,
    levels,
    camps,
    guardian_name: m.guardianName,
    status: m.status,
  } satisfies Record<(typeof AI_MEMBER_FIELDS)[number], unknown>;
}
