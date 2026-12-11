// Who is on a Đoàn's roll call for a week (spec 007 part 2). Pure, unit-tested.

export type Candidate = {
  id: number;
  name: string;
  kind: "doan_sinh" | "huynh_truong";
  status: "active" | "inactive" | "transferred";
  troopId: number | null;
  squadId: number | null;
  joinedOn: string | null;
  inCharge: boolean; // Huynh trưởng: Đoàn trưởng, Đoàn phó or giao tạm of this Đoàn
};

export type RollStatus = "present" | "excused" | "unexcused";

export type Person = {
  id: number;
  name: string;
  kind: Candidate["kind"];
  squadId: number | null;
  /** Saved before, but no longer eligible; the reason to show. */
  note: string;
  /** Eligible now but not in the saved record: optional ("Mới thêm, chưa điểm danh"). */
  added: boolean;
  mark: RollStatus | "";
};

export type RollCallPeople = {
  leaders: Person[];
  doanSinh: Person[]; // caller groups by squad
  added: Person[];
  hidden: { joinedLater: number; elsewhere: number };
};

/**
 * `saved`: marks of this Đoàn's record of the week (empty when not saved). `elsewhere`: member ids
 * marked in another Đoàn of the same week. Eligible now: active, of this Đoàn (Đoàn sinh) or in
 * charge of it (Huynh trưởng), not marked elsewhere, Đoàn sinh not joined after the meeting.
 * Saved people always stay, with their old mark, even when no longer eligible.
 */
export function rollCallPeople(p: {
  troopId: number;
  meetingOn: string;
  candidates: Candidate[];
  saved: Map<number, RollStatus>;
  elsewhere: Set<number>;
}): RollCallPeople {
  const out: RollCallPeople = {
    leaders: [],
    doanSinh: [],
    added: [],
    hidden: { joinedLater: 0, elsewhere: 0 },
  };
  const hasRecord = p.saved.size > 0;
  for (const m of p.candidates) {
    const mark = p.saved.get(m.id);
    const here = m.kind === "huynh_truong" ? m.inCharge : m.troopId === p.troopId;
    const eligible = m.status === "active" && here;
    if (mark === undefined && !eligible) continue;
    let note = "";
    if (mark !== undefined && !eligible) {
      note =
        m.status === "transferred"
          ? "Đã chuyển đi"
          : m.status === "inactive"
            ? "Đã nghỉ"
            : m.kind === "huynh_truong"
              ? "Không còn phụ trách Đoàn"
              : "Đã chuyển Đoàn";
    }
    if (mark === undefined) {
      if (p.elsewhere.has(m.id)) {
        out.hidden.elsewhere++;
        continue;
      }
      if (m.kind === "doan_sinh" && m.joinedOn && m.joinedOn > p.meetingOn) {
        out.hidden.joinedLater++;
        continue;
      }
    }
    const person: Person = {
      id: m.id,
      name: m.name,
      kind: m.kind,
      squadId: m.squadId,
      note,
      added: mark === undefined && hasRecord,
      mark: mark ?? "",
    };
    if (person.added) out.added.push(person);
    else if (m.kind === "huynh_truong") out.leaders.push(person);
    else out.doanSinh.push(person);
  }
  return out;
}

export const MARKS: RollStatus[] = ["present", "excused", "unexcused"];
export const isMark = (v: unknown): v is RollStatus => MARKS.includes(v as RollStatus);
