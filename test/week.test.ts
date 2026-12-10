import { describe, expect, it } from "vitest";
import { todayVN } from "../src/member-rules";
import {
  addDays,
  dayLabel,
  defaultWeek,
  meetingOn,
  pickWeek,
  WEEKDAY_LABEL,
  weekStart,
} from "../src/week";

// Week of Monday 30/11/2026 to Sunday 06/12/2026.
const DAYS = [
  "2026-11-30",
  "2026-12-01",
  "2026-12-02",
  "2026-12-03",
  "2026-12-04",
  "2026-12-05",
  "2026-12-06",
];

describe("week rules (spec 007)", () => {
  it("a week runs Monday to Sunday", () => {
    for (const d of DAYS) expect(weekStart(d)).toBe("2026-11-30");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2027-01-03")).toBe("2026-12-28"); // across a year
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("the meeting date is the unit's weekday in that week", () => {
    expect(meetingOn("2026-11-30", 7)).toBe("2026-12-06");
    expect(meetingOn("2026-11-30", 6)).toBe("2026-12-05");
    expect(meetingOn("2026-11-30", 1)).toBe("2026-11-30");
  });

  it("Chủ nhật unit: Sunday opens this week, Monday to Saturday the week before", () => {
    for (const [i, today] of DAYS.entries())
      expect(defaultWeek(today, 7)).toBe(i === 6 ? "2026-11-30" : "2026-11-23");
  });

  it("Thứ Bảy unit: Saturday and Sunday open this week, Monday to Friday the week before", () => {
    for (const [i, today] of DAYS.entries())
      expect(defaultWeek(today, 6)).toBe(i >= 5 ? "2026-11-30" : "2026-11-23");
  });

  it("every weekday setting: the default week's meeting date is never after today", () => {
    for (const w of [1, 2, 3, 4, 5, 6, 7] as const)
      for (const today of DAYS) {
        const on = meetingOn(defaultWeek(today, w), w);
        expect(on <= today).toBe(true);
        expect(addDays(on, 7) > today).toBe(true);
      }
  });

  it("picks the asked week, never one after the default week", () => {
    const today = "2026-12-03"; // Thursday; Sunday unit → default week 23/11
    expect(pickWeek("2026-11-16", today, 7)).toBe("2026-11-16");
    expect(pickWeek("2026-11-18", today, 7)).toBe("2026-11-16"); // any day → its Monday
    expect(pickWeek("2026-11-23", today, 7)).toBe("2026-11-23");
    expect(pickWeek("2026-11-30", today, 7)).toBe("2026-11-23"); // Sunday 06/12 is ahead
    expect(pickWeek("2027-01-04", today, 7)).toBe("2026-11-23");
    expect(pickWeek("2026-02-30", today, 7)).toBe("2026-11-23");
    expect(pickWeek("abc", today, 7)).toBe("2026-11-23");
    expect(pickWeek(undefined, today, 7)).toBe("2026-11-23");
    expect(pickWeek("1899-12-31", today, 7)).toBe("2026-11-23");
  });

  it("labels a date with its weekday", () => {
    expect(dayLabel("2026-12-06")).toBe("Chủ nhật 06/12/2026");
    expect(dayLabel("2026-12-05")).toBe("Thứ Bảy 05/12/2026");
    expect(dayLabel("2026-11-30")).toBe("Thứ Hai 30/11/2026");
    expect(WEEKDAY_LABEL[7]).toBe("Chủ nhật");
    expect(WEEKDAY_LABEL[1]).toBe("Thứ Hai");
  });

  it("23:30 Chủ nhật in Việt Nam is still Chủ nhật on a UTC server", () => {
    // 16:30 UTC Sunday = 23:30 Sunday in Việt Nam; 17:00 UTC = 00:00 Monday.
    process.env.TZ = "UTC";
    expect(new Date("2026-12-06T16:30:00Z").getDay()).toBe(0);
    const sunday = todayVN(new Date("2026-12-06T16:30:00Z"));
    expect(sunday).toBe("2026-12-06");
    expect(defaultWeek(sunday, 7)).toBe("2026-11-30");
    const monday = todayVN(new Date("2026-12-06T17:00:00Z"));
    expect(monday).toBe("2026-12-07");
    expect(defaultWeek(monday, 7)).toBe("2026-11-30");
  });
});
