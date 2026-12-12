import type { ACTIVITY_KINDS } from "./db/schema";
import { formatDate, parseInputDate } from "./member-rules";

// Hoạt động (spec 012). Pure rules: validation of the form, who is listed for attendance,
// grouping and counting. Unit-tested; routes are in `activity.tsx`.

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** Kinds in the order the form offers them (most used first). */
export const KINDS: { code: ActivityKind; label: string }[] = [
  { code: "camp", label: "Trại" },
  { code: "ceremony", label: "Lễ" },
  { code: "retreat", label: "Khóa tu" },
  { code: "other", label: "Khác" },
];
export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.code, k.label])) as Record<
  ActivityKind,
  string
>;
export const isKind = (v: unknown): v is ActivityKind => KINDS.some((k) => k.code === v);

export const NAME_MAX = 120;
export const PLACE_MAX = 200;
export const NOTE_MAX = 1000;
export const GUESTS_MAX = 9999;

export type ActivityInput = Partial<
  Record<"name" | "kind" | "startsOn" | "endsOn" | "place" | "note", unknown>
>;
export type ActivityValues = {
  name: string;
  kind: ActivityKind;
  startsOn: string;
  endsOn: string | null;
  place: string | null;
  note: string | null;
};

const text = (v: unknown) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ") : "");

/** All errors at once (field → message), or the clean values. Dates are `dd/mm/yyyy` or ISO. */
export function validateActivity(
  i: ActivityInput,
): { ok: true; values: ActivityValues } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = text(i.name);
  if (!name) errors.name = "Nhập tên hoạt động.";
  else if (name.length > NAME_MAX) errors.name = `Tên dài tối đa ${NAME_MAX} chữ.`;
  if (!isKind(i.kind)) errors.kind = "Chọn loại hoạt động.";
  const startRaw = text(i.startsOn);
  const startsOn = parseInputDate(startRaw);
  if (!startRaw) errors.startsOn = "Nhập ngày bắt đầu.";
  else if (!startsOn)
    errors.startsOn = "Ngày không hợp lệ. Viết dạng ngày/tháng/năm, ví dụ 10/07/2026.";
  const endRaw = text(i.endsOn);
  const endsOn = endRaw ? parseInputDate(endRaw) : undefined;
  if (endRaw && !endsOn)
    errors.endsOn = "Ngày không hợp lệ. Viết dạng ngày/tháng/năm, ví dụ 13/07/2026.";
  else if (startsOn && endsOn && endsOn < startsOn)
    errors.endsOn = "Ngày kết thúc không được trước ngày bắt đầu.";
  const place = text(i.place);
  if (place.length > PLACE_MAX) errors.place = `Địa điểm dài tối đa ${PLACE_MAX} chữ.`;
  const note = typeof i.note === "string" ? i.note.trim() : "";
  if (note.length > NOTE_MAX) errors.note = `Ghi chú dài tối đa ${NOTE_MAX} chữ.`;
  if (Object.keys(errors).length > 0 || !startsOn || !isKind(i.kind)) return { ok: false, errors };
  return {
    ok: true,
    values: {
      name,
      kind: i.kind,
      startsOn,
      // One-day activity: an end equal to the start is the same as blank.
      endsOn: endsOn && endsOn !== startsOn ? endsOn : null,
      place: place || null,
      note: note || null,
    },
  };
}

/** A whole number ≥ 0 (blank = 0), else undefined. */
export function parseGuests(v: unknown): number | undefined {
  const s = typeof v === "string" ? v.trim() : "";
  if (s === "") return 0;
  if (!/^\d{1,4}$/.test(s)) return undefined;
  return Number(s);
}

/** `10/07/2026` or `10/07/2026 – 13/07/2026`. */
export const dateRange = (startsOn: string, endsOn: string | null) =>
  endsOn && endsOn !== startsOn
    ? `${formatDate(startsOn)} – ${formatDate(endsOn)}`
    : formatDate(startsOn);

// ---------------------------------------------------------------- who is listed

export type ActivityCandidate = {
  id: number;
  name: string;
  kind: "doan_sinh" | "huynh_truong";
  status: "active" | "inactive" | "transferred";
  troopId: number | null;
  squadId: number | null;
};

export type ActivityPerson = {
  id: number;
  name: string;
  kind: ActivityCandidate["kind"];
  /** The Đoàn shown: the one stored with the record, else the current one. Null for Huynh trưởng. */
  troopId: number | null;
  squadId: number | null;
  /** Saved before but no longer active: "Đã nghỉ" / "Đã chuyển đi". */
  note: string;
  checked: boolean;
};

/**
 * Active Đoàn sinh and Huynh trưởng, plus anyone in the saved record (any status). `saved` maps
 * member id → the Đoàn stored at saving (null: Huynh trưởng, or that Đoàn was deleted).
 */
export function activityPeople(p: {
  candidates: ActivityCandidate[];
  saved: Map<number, number | null>;
}): ActivityPerson[] {
  const out: ActivityPerson[] = [];
  for (const m of p.candidates) {
    const inRecord = p.saved.has(m.id);
    if (m.status !== "active" && !inRecord) continue;
    const isDs = m.kind === "doan_sinh";
    out.push({
      id: m.id,
      name: m.name,
      kind: m.kind,
      troopId: !isDs ? null : inRecord ? (p.saved.get(m.id) ?? null) : m.troopId,
      squadId: isDs ? m.squadId : null,
      note: m.status === "transferred" ? "Đã chuyển đi" : m.status === "inactive" ? "Đã nghỉ" : "",
      checked: inRecord,
    });
  }
  return out;
}

export type Troop = { id: number; name: string };
export type Squad = { id: number; troopId: number; label: string };
export type SquadGroup = { squadId: number | null; label: string; people: ActivityPerson[] };
export type TroopGroup = { troopId: number | null; name: string; squads: SquadGroup[] };

const collator = new Intl.Collator("vi");
const byName = (a: ActivityPerson, b: ActivityPerson) => collator.compare(a.name, b.name);

/**
 * Đoàn → Đội/Chúng/Đàn → people, Đoàn and groups by name, "Chưa xếp" last, "Chưa xếp Đoàn" for
 * people whose Đoàn is gone; Huynh trưởng apart. A squad that is not of the person's shown Đoàn
 * (they moved) counts as "Chưa xếp".
 */
export function groupPeople(
  people: ActivityPerson[],
  troops: Troop[],
  squads: Squad[],
): { troops: TroopGroup[]; leaders: ActivityPerson[] } {
  const leaders = people.filter((p) => p.kind === "huynh_truong").sort(byName);
  const ds = people.filter((p) => p.kind === "doan_sinh");
  const known = new Map(troops.map((t) => [t.id, t.name]));
  const ids: (number | null)[] = [...troops]
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((t) => t.id);
  ids.push(null);
  const out: TroopGroup[] = [];
  for (const id of ids) {
    const here = ds.filter(
      (p) => (p.troopId !== null && known.has(p.troopId) ? p.troopId : null) === id,
    );
    if (here.length === 0) continue;
    const mine = squads
      .filter((s) => s.troopId === id)
      .sort((a, b) => collator.compare(a.label, b.label));
    const groups: SquadGroup[] = [];
    for (const s of mine) {
      const rows = here.filter((p) => p.squadId === s.id).sort(byName);
      if (rows.length > 0) groups.push({ squadId: s.id, label: s.label, people: rows });
    }
    const mineIds = new Set(mine.map((s) => s.id));
    const none = here.filter((p) => !p.squadId || !mineIds.has(p.squadId)).sort(byName);
    if (none.length > 0) groups.push({ squadId: null, label: "Chưa xếp", people: none });
    out.push({
      troopId: id,
      name: id === null ? "Chưa xếp Đoàn" : (known.get(id) ?? ""),
      squads: groups,
    });
  }
  return { troops: out, leaders };
}

/** "Tham dự X người (Đoàn sinh A, Huynh trưởng B), khách K". */
export function countAttendance(people: { kind: ActivityCandidate["kind"] }[], guests: number) {
  const doanSinh = people.filter((p) => p.kind === "doan_sinh").length;
  const huynhTruong = people.length - doanSinh;
  return {
    total: people.length,
    doanSinh,
    huynhTruong,
    line: `Tham dự ${people.length} người (Đoàn sinh ${doanSinh}, Huynh trưởng ${huynhTruong}), khách ${guests}`,
  };
}
