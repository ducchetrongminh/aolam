// What the AI may see (ADR 0034, replacing the allowlist paragraphs of ADR 0032): every column of
// every AI-visible table is `read`, `pii` (write-only: the AI may write it, never read it back) or
// `never` (internal). A test walks the Drizzle schema and fails on a column missing here, so a new
// column is a conscious choice (spec 017 T2). Read tools build output only from `read` columns.
import { getTableColumns } from "drizzle-orm";
import {
  activity,
  activityAttendee,
  asset,
  driveFile,
  driveFolder,
  headcount,
  member,
  position,
  rollCall,
  squad,
  troop,
  troopAssignment,
  unit,
} from "./db/schema";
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
  "status",
] as const;

/**
 * Written by the AI (add and edit), never returned. Spec 017 narrows spec 016: the guardian's name is
 * write-only too (ADR 0034). The other `pii` columns (birth place, parents' names) the AI can neither
 * read nor write, because the add and edit tools do not carry them.
 */
export const WRITE_ONLY_FIELDS = ["guardian_name", "guardian_phone", "address"] as const;

export type Class = "read" | "pii" | "never";
type TableClass = Record<string, Class>;

// Per table: the Drizzle property names of the columns that are not `read`; every other column is
// `read` only if it is listed in `read`. Level and camp columns (lv_*, camp_*, leader_*) are `read`.
const LEVEL_COL = /^(leader_)?(lv|camp)_[a-z_]+_(on|exam_on|decision_no)$/;
const c = (read: string[], pii: string[], never: string[]): TableClass => ({
  ...Object.fromEntries(read.map((k) => [k, "read" as Class])),
  ...Object.fromEntries(pii.map((k) => [k, "pii" as Class])),
  ...Object.fromEntries(never.map((k) => [k, "never" as Class])),
});

/** The map. Add a column here when you add it to the schema; CI says which one is missing. */
export const AI_CLASSIFICATION = {
  member: {
    table: member,
    cols: c(
      [
        "id",
        "kind",
        "fullName",
        "dharmaName",
        "status",
        "createdAt",
        "birthDate",
        "gender",
        "squadRole",
        "joinedOn",
        "vowOn",
        "currentLevel",
        "familyRegisterNo",
        "bhdRegisterNo",
        "refugeOn",
        "ordinationMaster",
      ],
      ["guardianName", "guardianPhone", "birthPlace", "address", "fatherName", "motherName"],
      ["unitId", "troopId", "squadId"],
    ),
    pattern: LEVEL_COL,
  },
  troop: { table: troop, cols: c(["id", "name", "branch", "gender"], [], ["unitId"]) },
  squad: { table: squad, cols: c(["id", "name", "kind"], [], ["unitId", "troopId"]) },
  position: {
    table: position,
    cols: c(["id", "kind"], [], ["unitId", "memberId", "memberKind", "troopId"]),
  },
  troopAssignment: {
    table: troopAssignment,
    cols: c(["id"], [], ["unitId", "memberId", "memberKind", "troopId"]),
  },
  unit: {
    table: unit,
    cols: c(
      ["id", "name", "commune", "templeName", "templeAddress", "meetingWeekday", "intro"],
      [],
      [
        "joinToken",
        "createdAt",
        "termsVersion",
        "termsAcceptedAt",
        "termsAcceptedByEmail",
        "deleteRequestedAt",
      ],
    ),
  },
  headcount: {
    table: headcount,
    cols: c(
      [
        "id",
        "weekStart",
        "meetingOn",
        "enrolled",
        "returningPresent",
        "newPresent",
        "huynhTruongPresent",
        "savedAt",
      ],
      [],
      ["unitId", "troopId", "savedBy"],
    ),
  },
  rollCall: {
    table: rollCall,
    cols: c(
      ["id", "weekStart", "meetingOn", "status", "savedAt"],
      [],
      ["unitId", "troopId", "memberId", "savedBy"],
    ),
  },
  activity: {
    table: activity,
    cols: c(
      [
        "id",
        "name",
        "kind",
        "startsOn",
        "endsOn",
        "place",
        "note",
        "guests",
        "createdAt",
        "attendanceSavedAt",
      ],
      [],
      ["unitId", "createdBy", "attendanceSavedBy"],
    ),
  },
  activityAttendee: {
    table: activityAttendee,
    cols: c(["id"], [], ["unitId", "activityId", "memberId", "troopId"]),
  },
  asset: {
    table: asset,
    cols: c(
      ["id", "name", "kind", "quantity", "location", "note", "savedAt"],
      [],
      ["unitId", "troopId", "savedBy"],
    ),
  },
  driveFolder: {
    table: driveFolder,
    cols: c(
      ["id", "subject", "slot", "name", "managerOnly", "refreshedAt", "goneAt", "createdAt"],
      [],
      ["unitId", "parentId", "troopId", "memberId", "driveId", "driveParentId", "createdBy"],
    ),
  },
  driveFile: {
    table: driveFile,
    cols: c(
      ["id", "name", "mime", "size", "uploadedAt", "goneAt"],
      [],
      ["unitId", "folderId", "driveId", "uploadedBy"],
    ),
  },
} as const;

export type ClassifiedTable = keyof typeof AI_CLASSIFICATION;

/** The class of one column; `undefined` = unclassified (the test fails on it). */
export function classOf(t: ClassifiedTable, col: string): Class | undefined {
  const e = AI_CLASSIFICATION[t] as { cols: TableClass; pattern?: RegExp };
  return e.cols[col] ?? (e.pattern?.test(col) ? "read" : undefined);
}

/** Columns the schema has but the map does not know: must stay empty. */
export function unclassified(): string[] {
  const out: string[] = [];
  for (const [name, e] of Object.entries(AI_CLASSIFICATION))
    for (const col of Object.keys(getTableColumns(e.table)))
      if (!classOf(name as ClassifiedTable, col)) out.push(`${name}.${col}`);
  return out;
}

/** Column names of a table in one class, from the schema (for projections and describe_schema). */
export function columnsOf(t: ClassifiedTable, cls: Class): string[] {
  return Object.keys(getTableColumns(AI_CLASSIFICATION[t].table)).filter(
    (col) => classOf(t, col) === cls,
  );
}

/** Keeps only `read` columns of a row (by Drizzle property name): the projection helper. */
export function project<T extends Record<string, unknown>>(t: ClassifiedTable, row: T) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (classOf(t, k) === "read") out[k] = v;
  return out as Partial<T>;
}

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
    status: m.status,
  } satisfies Record<(typeof AI_MEMBER_FIELDS)[number], unknown>;
}
