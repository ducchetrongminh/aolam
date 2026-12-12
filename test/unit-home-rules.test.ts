import { describe, expect, it } from "vitest";
import {
  averageRate,
  buildSeries,
  cleanIntro,
  DEFAULT_INTRO,
  dayMonth,
  type HeadcountRow,
  INTRO_MAX,
  introLength,
  introOf,
  latestWeek,
  newInWindow,
  WINDOW_WEEKS,
  windowWeeks,
} from "../src/unit-home-rules";
import { addDays } from "../src/week";

// Spec 015: the intro line and the numbers of the unit home, as pure functions.

describe("intro line (ADR 0027)", () => {
  it("null means never set: the default; '' means deliberately empty: nothing", () => {
    expect(introOf(null)).toBe(DEFAULT_INTRO);
    expect(introOf("")).toBe("");
    expect(introOf("Gia đình Chánh Niệm")).toBe("Gia đình Chánh Niệm");
  });

  it("trims and collapses whitespace, newlines included", () => {
    expect(cleanIntro("  Cùng\n\n nhau   tu  học \n")).toBe("Cùng nhau tu học");
    expect(cleanIntro(undefined)).toBe("");
    expect(cleanIntro(42)).toBe("");
  });

  it("counts characters, not bytes: 120 Vietnamese letters fit, 121 do not", () => {
    expect(introLength("ễ".repeat(INTRO_MAX))).toBe(120);
    expect(introLength("ễ".repeat(INTRO_MAX + 1))).toBe(121);
    // a decomposed letter (e + combining marks) counts as one after NFC
    expect(introLength("ễ")).toBe(1);
  });
});

describe("windowWeeks", () => {
  it("is 13 Mondays ending at the week of today, oldest first", () => {
    const w = windowWeeks("2026-12-10"); // a Thursday; its Monday is 2026-12-07
    expect(w).toHaveLength(WINDOW_WEEKS);
    expect(w.at(-1)).toBe("2026-12-07");
    expect(w[0]).toBe("2026-09-14");
    expect(w[1]).toBe("2026-09-21");
  });
});

const row = (
  weekStart: string,
  troopId: number | null,
  enrolled: number,
  cu: number | null,
  moi: number | null,
  ht: number,
): HeadcountRow => ({
  weekStart,
  meetingOn: addDays(weekStart, 6),
  troopId,
  enrolled,
  returningPresent: cu,
  newPresent: moi,
  huynhTruongPresent: ht,
});
const weeks = ["2026-11-23", "2026-11-30", "2026-12-07"];

describe("buildSeries", () => {
  it("worked example: 86 Đoàn sinh + 12 Huynh trưởng, 74 present → 98 / 74 / 76%", () => {
    // Đoàn rows enrol 86; present 60 cũ + 6 mới + 5 HT in the Đoàn, 3 Thường vụ present
    const rows = [
      row("2026-12-07", 1, 50, 35, 3, 3),
      row("2026-12-07", 2, 36, 25, 3, 2),
      row("2026-12-07", null, 4, null, null, 3), // Ban Thường vụ: its enrolled is not added
    ];
    const [, , last] = buildSeries(rows, weeks, 12);
    expect(last?.enrolled).toBe(98);
    expect(last?.present).toBe(74);
    expect(Math.round((last?.rate ?? 0) * 100)).toBe(76);
    expect(last?.newPresent).toBe(6);
    expect(last?.meetingOn).toBe("2026-12-13"); // the date the week was recorded for
  });

  it("a week without rows is not recorded; a Đoàn without a row adds nothing", () => {
    const rows = [row("2026-12-07", 1, 10, 5, 1, 1)];
    const [a, , c] = buildSeries(rows, weeks, 0);
    expect(a).toMatchObject({ recorded: false, enrolled: null, present: null, rate: null });
    expect(c).toMatchObject({ recorded: true, enrolled: 10, present: 7 });
  });

  it("enrolled 0 gives no rate (skipped by the average)", () => {
    const rows = [row("2026-12-07", null, 0, null, null, 2)];
    expect(buildSeries(rows, weeks, 0)[2]).toMatchObject({
      recorded: true,
      enrolled: 0,
      rate: null,
    });
  });
});

describe("summaries", () => {
  const rows = [
    row("2026-11-23", 1, 10, 5, 0, 0), // 50%
    row("2026-11-30", 1, 10, 8, 1, 1), // 100%
    row("2026-12-07", 1, 0, 0, 0, 0), // enrolled 0 + leaders 0 → no rate
  ];
  const series = buildSeries(rows, weeks, 0);

  it("latestWeek is the newest recorded week, even one without a rate", () => {
    expect(latestWeek(series)?.week).toBe("2026-12-07");
    expect(latestWeek(buildSeries([], weeks, 3))).toBeUndefined();
  });

  it("averageRate is the mean of weekly rates, rounded; null with no rate", () => {
    expect(averageRate(series)).toBe(75); // (50 + 100) / 2, the 0-enrolled week is skipped
    expect(averageRate(buildSeries([], weeks, 3))).toBeNull();
    const thirds = buildSeries(
      [
        row("2026-11-23", 1, 3, 1, 0, 0),
        row("2026-11-30", 1, 3, 1, 0, 0),
        row("2026-12-07", 1, 3, 2, 0, 0),
      ],
      weeks,
      0,
    );
    expect(averageRate(thirds)).toBe(44); // (33.3 + 33.3 + 66.7) / 3 = 44.4
  });

  it("newInWindow adds the Đoàn sinh mới of every recorded week", () => {
    expect(newInWindow(series)).toBe(1);
    expect(newInWindow(buildSeries([], weeks, 0))).toBe(0);
  });
});

describe("dayMonth", () => {
  it("drops the zero padding and the year", () => {
    expect(dayMonth("2026-12-07")).toBe("7/12");
    expect(dayMonth("2026-01-31")).toBe("31/1");
  });
});
