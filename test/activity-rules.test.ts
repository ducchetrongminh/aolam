import { describe, expect, it } from "vitest";
import {
  type ActivityCandidate,
  activityPeople,
  countAttendance,
  dateRange,
  groupPeople,
  parseGuests,
  validateActivity,
} from "../src/activity-rules";

const ok = {
  name: " Trại hè  2026 ",
  kind: "camp",
  startsOn: "10/07/2026",
  endsOn: "",
  place: "",
  note: "",
};

describe("validateActivity", () => {
  it("accepts the required fields only; blank optionals become null", () => {
    expect(validateActivity(ok)).toEqual({
      ok: true,
      values: {
        name: "Trại hè 2026",
        kind: "camp",
        startsOn: "2026-07-10",
        endsOn: null,
        place: null,
        note: null,
      },
    });
  });
  it("end equal to start means one day", () => {
    const r = validateActivity({ ...ok, endsOn: "10/07/2026" });
    expect(r.ok && r.values.endsOn).toBeNull();
  });
  it("keeps an end after the start", () => {
    const r = validateActivity({ ...ok, endsOn: "13/07/2026", place: " Chùa A " });
    expect(r.ok && [r.values.endsOn, r.values.place]).toEqual(["2026-07-13", "Chùa A"]);
  });
  it("names every wrong field at once", () => {
    const r = validateActivity({
      name: " ",
      kind: "x",
      startsOn: "",
      endsOn: "",
      place: "",
      note: "",
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["kind", "name", "startsOn"]);
  });
  it("refuses an end before the start and impossible dates", () => {
    const a = validateActivity({ ...ok, endsOn: "09/07/2026" });
    expect(!a.ok && a.errors.endsOn).toMatch(/trước ngày bắt đầu/);
    const b = validateActivity({ ...ok, startsOn: "31/02/2026" });
    expect(!b.ok && b.errors.startsOn).toMatch(/không hợp lệ/);
    const c = validateActivity({ ...ok, endsOn: "abc" });
    expect(!c.ok && c.errors.endsOn).toMatch(/không hợp lệ/);
  });
  it("limits lengths", () => {
    const r = validateActivity({
      ...ok,
      name: "a".repeat(121),
      place: "p".repeat(201),
      note: "n".repeat(1001),
    });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["name", "note", "place"]);
  });
});

describe("parseGuests", () => {
  it("blank is 0, whole numbers pass, anything else fails", () => {
    expect(parseGuests("")).toBe(0);
    expect(parseGuests(" 12 ")).toBe(12);
    for (const bad of ["-1", "1.5", "a", "12345", "1e3"]) expect(parseGuests(bad)).toBeUndefined();
  });
});

const c = (id: number, o: Partial<ActivityCandidate> = {}): ActivityCandidate => ({
  id,
  name: `P${id}`,
  kind: "doan_sinh",
  status: "active",
  troopId: 1,
  squadId: null,
  ...o,
});

describe("activityPeople", () => {
  it("lists active people, nobody checked on a first record", () => {
    const r = activityPeople({
      candidates: [
        c(1),
        c(2, { status: "inactive" }),
        c(3, { status: "transferred" }),
        c(4, { kind: "huynh_truong", troopId: null }),
      ],
      saved: new Map(),
    });
    expect(r.map((p) => p.id)).toEqual([1, 4]);
    expect(r.every((p) => !p.checked)).toBe(true);
  });
  it("keeps saved people who left, with their note and old Đoàn", () => {
    const r = activityPeople({
      candidates: [
        c(1, { troopId: 2 }),
        c(2, { status: "inactive" }),
        c(3, { status: "transferred" }),
      ],
      saved: new Map<number, number | null>([
        [1, 1],
        [2, 1],
        [3, null],
      ]),
    });
    expect(r.find((p) => p.id === 1)).toMatchObject({ troopId: 1, checked: true, note: "" });
    expect(r.find((p) => p.id === 2)).toMatchObject({ note: "Đã nghỉ", checked: true });
    expect(r.find((p) => p.id === 3)).toMatchObject({ note: "Đã chuyển đi", troopId: null });
  });
  it("a new person on an old record takes the current Đoàn, unchecked", () => {
    const r = activityPeople({
      candidates: [c(1, { troopId: 5 }), c(2)],
      saved: new Map([[2, 1]]),
    });
    expect(r.find((p) => p.id === 1)).toMatchObject({ troopId: 5, checked: false });
  });
});

describe("groupPeople", () => {
  const troops = [
    { id: 2, name: "Thiếu Nữ" },
    { id: 1, name: "Oanh Vũ" },
  ];
  const squads = [
    { id: 10, troopId: 1, label: "Đội Sen" },
    { id: 11, troopId: 1, label: "Đội Cúc" },
  ];
  it("orders Đoàn, Đội, Chưa xếp, Chưa xếp Đoàn; Huynh trưởng apart", () => {
    const people = activityPeople({
      candidates: [
        c(1, { squadId: 10, name: "B" }),
        c(2, { squadId: 11, name: "A" }),
        c(3, { name: "C" }),
        c(4, { troopId: 2, name: "D" }),
        c(5, { troopId: null, name: "E" }),
        c(6, { troopId: 99, name: "F" }),
        c(7, { kind: "huynh_truong", troopId: null, name: "G" }),
        c(8, { squadId: 10, troopId: 2, name: "H" }), // squad of another Đoàn
      ],
      saved: new Map(),
    });
    const g = groupPeople(people, troops, squads);
    expect(g.troops.map((t) => t.name)).toEqual(["Oanh Vũ", "Thiếu Nữ", "Chưa xếp Đoàn"]);
    expect(g.troops[0]?.squads.map((s) => s.label)).toEqual(["Đội Cúc", "Đội Sen", "Chưa xếp"]);
    expect(g.troops[1]?.squads.map((s) => [s.label, s.people.map((p) => p.name)])).toEqual([
      ["Chưa xếp", ["D", "H"]],
    ]);
    expect(g.troops[2]?.squads[0]?.people.map((p) => p.name)).toEqual(["E", "F"]);
    expect(g.leaders.map((p) => p.name)).toEqual(["G"]);
  });
});

describe("counts and dates", () => {
  it("counts by kind and words the line", () => {
    const r = countAttendance(
      [{ kind: "doan_sinh" }, { kind: "doan_sinh" }, { kind: "huynh_truong" }],
      4,
    );
    expect(r).toMatchObject({ total: 3, doanSinh: 2, huynhTruong: 1 });
    expect(r.line).toBe("Tham dự 3 người (Đoàn sinh 2, Huynh trưởng 1), khách 4");
  });
  it("writes a range or one day", () => {
    expect(dateRange("2026-07-10", "2026-07-13")).toBe("10/07/2026 – 13/07/2026");
    expect(dateRange("2026-07-10", null)).toBe("10/07/2026");
  });
});
