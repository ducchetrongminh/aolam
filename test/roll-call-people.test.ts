import { describe, expect, it } from "vitest";
import { type Candidate, type RollStatus, rollCallPeople } from "../src/roll-call-people";

// Spec 007 part 2: who is listed on a Đoàn's roll call. Fake names only.
const T = 1;
const ON = "2026-12-06";
const ds = (id: number, o: Partial<Candidate> = {}): Candidate => ({
  id,
  name: `Đoàn sinh ${id}`,
  kind: "doan_sinh",
  status: "active",
  troopId: T,
  squadId: null,
  joinedOn: null,
  inCharge: false,
  ...o,
});
const ht = (id: number, o: Partial<Candidate> = {}): Candidate => ({
  id,
  name: `Huynh trưởng ${id}`,
  kind: "huynh_truong",
  status: "active",
  troopId: null,
  squadId: null,
  joinedOn: null,
  inCharge: true,
  ...o,
});
const run = (
  candidates: Candidate[],
  saved: [number, RollStatus][] = [],
  elsewhere: number[] = [],
) =>
  rollCallPeople({
    troopId: T,
    meetingOn: ON,
    candidates,
    saved: new Map(saved),
    elsewhere: new Set(elsewhere),
  });
const ids = (l: { id: number }[]) => l.map((p) => p.id);

describe("rollCallPeople", () => {
  it("lists active Đoàn sinh of the Đoàn and Huynh trưởng in charge", () => {
    const r = run([ds(1), ds(2, { troopId: 9 }), ht(3), ht(4, { inCharge: false })]);
    expect(ids(r.doanSinh)).toEqual([1]);
    expect(ids(r.leaders)).toEqual([3]);
    expect(r.added).toEqual([]);
  });
  it("leaves out inactive and transferred people", () => {
    const r = run([
      ds(1, { status: "inactive" }),
      ds(2, { status: "transferred" }),
      ht(3, { status: "inactive" }),
    ]);
    expect(ids(r.doanSinh)).toEqual([]);
    expect(ids(r.leaders)).toEqual([]);
  });
  it("hides, and counts, a Đoàn sinh who joined after the meeting; joining on the day counts", () => {
    const r = run([
      ds(1, { joinedOn: "2026-12-07" }),
      ds(2, { joinedOn: ON }),
      ds(3, { joinedOn: null }),
    ]);
    expect(ids(r.doanSinh)).toEqual([2, 3]);
    expect(r.hidden).toEqual({ joinedLater: 1, elsewhere: 0 });
  });
  it("hides, and counts, people already marked in another Đoàn that week", () => {
    const r = run([ds(1), ds(2), ht(3)], [], [2, 3]);
    expect(ids(r.doanSinh)).toEqual([1]);
    expect(ids(r.leaders)).toEqual([]);
    expect(r.hidden).toEqual({ joinedLater: 0, elsewhere: 2 });
  });
  it("keeps saved people with their mark and a reason when no longer eligible", () => {
    const r = run(
      [
        ds(1, { troopId: 9 }),
        ds(2, { status: "inactive" }),
        ds(3, { status: "transferred" }),
        ht(4, { inCharge: false }),
        ds(5),
      ],
      [
        [1, "unexcused"],
        [2, "excused"],
        [3, "present"],
        [4, "present"],
        [5, "present"],
      ],
    );
    expect(r.doanSinh.map((p) => [p.id, p.mark, p.note])).toEqual([
      [1, "unexcused", "Đã chuyển Đoàn"],
      [2, "excused", "Đã nghỉ"],
      [3, "present", "Đã chuyển đi"],
      [5, "present", ""],
    ]);
    expect(r.leaders.map((p) => [p.id, p.note])).toEqual([[4, "Không còn phụ trách Đoàn"]]);
  });
  it("on reopen, people eligible now but not in the record are 'added' and optional", () => {
    const r = run([ds(1), ds(2), ht(3)], [[1, "present"]]);
    expect(ids(r.doanSinh)).toEqual([1]);
    expect(ids(r.added)).toEqual([2, 3]);
    expect(r.added.every((p) => p.added && p.mark === "")).toBe(true);
  });
  it("a saved person marked in another Đoàn is not hidden by that", () => {
    const r = run([ds(1)], [[1, "present"]], [1]);
    expect(ids(r.doanSinh)).toEqual([1]);
    expect(r.hidden.elsewhere).toBe(0);
  });
});
