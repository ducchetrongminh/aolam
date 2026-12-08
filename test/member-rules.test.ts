import { describe, expect, it } from "vitest";
import { levelOnCol, nextLevel, smallestLevel } from "../src/levels";
import {
  addMonths,
  ageOf,
  ageWarning,
  compareNames,
  compareToYear,
  fold,
  formatDate,
  genderWarning,
  matchesQuery,
  needsVowReminder,
  parseDate,
  parseInputDate,
  profileDateErrors,
  proposeLevel,
  suggestLevel,
  todayVN,
  tuHocErrors,
} from "../src/member-rules";

describe("dates (E2, E3, E4)", () => {
  it("parses only real dates, shows dd/mm/yyyy", () => {
    expect(parseDate("2019-08-15")).toBe("2019-08-15");
    expect(parseDate("2019-02-30")).toBeUndefined();
    expect(parseDate("15/08/2019")).toBeUndefined();
    expect(parseDate(undefined)).toBeUndefined();
    expect(formatDate("2019-08-15")).toBe("15/08/2019");
  });
  it("typed dates: dd/mm/yyyy, d/m/yyyy, - or . as separators, or the import's ISO", () => {
    expect(parseInputDate("15/08/2019")).toBe("2019-08-15");
    expect(parseInputDate(" 5/8/2019 ")).toBe("2019-08-05");
    expect(parseInputDate("05-08-2019")).toBe("2019-08-05");
    expect(parseInputDate("05.08.2019")).toBe("2019-08-05");
    expect(parseInputDate("2019-08-15")).toBe("2019-08-15");
    for (const bad of ["31/02/2019", "2019", "15/08/19", "08/15/2019", "", "abc"])
      expect(parseInputDate(bad), bad).toBeUndefined();
  });
  it("today is the Vietnam date", () => {
    expect(todayVN(new Date("2026-12-07T18:30:00Z"))).toBe("2026-12-08");
  });
  it("a date against a camp year compares by year: the same year is the same day", () => {
    expect(compareToYear("2012-08-15", 2012)).toBe(0);
    expect(compareToYear("2012-08-15", 2013)).toBe(-1);
    expect(compareToYear("2012-08-15", 2011)).toBe(1);
  });
  it("age is this year minus the birth year", () => {
    expect(ageOf("2013-12-31", "2026-01-01")).toBe(13);
  });
  it("profile dates: not in the future, not before birth, vow not before joining", () => {
    const today = "2026-12-08";
    expect(profileDateErrors({ birthDate: "2027-01-01" }, today).birthDate).toMatch(/tương lai/);
    expect(profileDateErrors({ birthDate: "1899-12-31" }, today).birthDate).toBeDefined();
    expect(
      profileDateErrors({ birthDate: "2015-05-01", joinedOn: "2014-01-01" }, today).joinedOn,
    ).toMatch(/ngày sinh/);
    expect(profileDateErrors({ joinedOn: "2020-05-01", vowOn: "2020-04-30" }, today).vowOn).toMatch(
      /gia nhập/,
    );
    expect(
      profileDateErrors(
        { birthDate: "2015-05-01", joinedOn: "2020-05-01", vowOn: "2020-05-01" },
        today,
      ),
    ).toEqual({});
  });
});

describe("warnings (E7, E8, V5)", () => {
  it("age bands of the ngành", () => {
    expect(ageWarning("dong", 6)).toBeUndefined();
    expect(ageWarning("dong", 13)).toMatch(/6–12/);
    expect(ageWarning("thieu", 12)).toBeDefined();
    expect(ageWarning("thanh", 19)).toBeUndefined();
    expect(ageWarning("thanh", 51)).toBeDefined();
  });
  it("gender against the Đoàn; Chung never warns", () => {
    expect(genderWarning("nam", "nu")).toBeDefined();
    expect(genderWarning("nu", "nam")).toBeDefined();
    expect(genderWarning("nam", "nam")).toBeUndefined();
    expect(genderWarning("chung", "nu")).toBeUndefined();
  });
  it("3 months after joining, no vow, active only", () => {
    const m = { status: "active", joinedOn: "2026-09-08", vowOn: null };
    expect(needsVowReminder(m, "2026-12-07")).toBe(false);
    expect(needsVowReminder(m, "2026-12-08")).toBe(true);
    expect(needsVowReminder({ ...m, vowOn: "2026-12-01" }, "2026-12-08")).toBe(false);
    expect(needsVowReminder({ ...m, status: "inactive" }, "2026-12-08")).toBe(false);
    expect(needsVowReminder({ ...m, joinedOn: null }, "2026-12-08")).toBe(false);
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  });
});

describe("levels (E5, L4, L6)", () => {
  it("new Đoàn sinh starts at the smallest bậc of the ngành", () => {
    expect(smallestLevel("dong")).toBe("mo_mat");
    expect(smallestLevel("thieu")).toBe("huong_thien");
    expect(smallestLevel("thanh")).toBe("hoa");
  });
  it("latest ngày lên bậc wins; the same date → the later bậc", () => {
    const row = {
      [levelOnCol("huong_thien")]: "2019-08-15",
      [levelOnCol("so_thien")]: "2019-08-15",
    };
    expect(suggestLevel(row, { kind: "on" })).toBe("so_thien");
    expect(suggestLevel({ ...row, [levelOnCol("mo_mat")]: "2021-01-01" }, { kind: "on" })).toBe(
      "mo_mat",
    );
    expect(suggestLevel({}, { kind: "on" })).toBeUndefined();
  });
  it("a new exam date proposes the next bậc, none at the end of a ngành", () => {
    expect(suggestLevel({}, { kind: "exam", level: "huong_thien" })).toBe("so_thien");
    expect(suggestLevel({}, { kind: "exam", level: "tung_bay" })).toBeUndefined();
    expect(nextLevel("chanh_thien")).toBeUndefined();
    expect(nextLevel("truc")).toBeUndefined();
    expect(nextLevel("tung_bay")).toBeUndefined();
    expect(nextLevel("mo_mat")).toBe("canh_mem");
  });
});

describe("search and sort (V1, V2)", () => {
  it("fold ignores case and accents; đ is d", () => {
    expect(fold("Đức")).toBe("duc");
    expect(matchesQuery("duc", "Trần Đức Minh", null)).toBe(true);
    expect(matchesQuery("MINH", "x", "Thiện Minh")).toBe(true);
    expect(matchesQuery("zzz", "Trần Đức Minh", null)).toBe(false);
    expect(matchesQuery("  ", "a")).toBe(true);
  });
  it("sorts by given name, then family name", () => {
    const names = ["Lê Thị Bình", "Nguyễn Văn An", "Trần Văn An"];
    expect([...names].sort(compareNames)).toEqual(["Nguyễn Văn An", "Trần Văn An", "Lê Thị Bình"]);
  });
});

describe("tu học page (T6: E2, E3, E5, L4)", () => {
  const today = "2026-12-08";
  const birth = "2012-08-15";
  it("refuses future dates, dates before birth, an exam without or before its ngày lên bậc", () => {
    expect(
      tuHocErrors(
        {
          levels: {
            mo_mat: { on: "2027-01-01" },
            canh_mem: { on: "2010-01-01" },
            chan_cung: { exam: "2020-01-01" },
            tung_bay: { on: "2021-05-01", exam: "2021-04-30" },
            huong_thien: { on: "2024-09-01", exam: "2025-01-01" },
          },
          camps: {},
        },
        birth,
        today,
      ),
    ).toEqual({
      mo_mat_on: "Ngày lên bậc không thể ở tương lai.",
      canh_mem_on: "Ngày lên bậc không thể trước ngày sinh.",
      chan_cung_on: "Hãy nhập ngày lên bậc trước khi nhập ngày trúng cách.",
      tung_bay_exam: "Ngày trúng cách không thể trước ngày lên bậc.",
    });
  });
  it("compares a camp year with the birth date by year (spec example), refuses later years", () => {
    const camp = (year?: number, passed = false) => ({
      levels: {},
      camps: { tuyet_son: { year, passed } },
    });
    expect(tuHocErrors(camp(2012), birth, today)).toEqual({});
    expect(tuHocErrors(camp(2011), birth, today)).toEqual({
      tuyet_son_year: "Năm dự trại không thể trước năm sinh.",
    });
    expect(tuHocErrors(camp(2027), birth, today).tuyet_son_year).toContain("2026");
    expect(tuHocErrors(camp(undefined, true), birth, today)).toEqual({
      tuyet_son_year: "Hãy nhập năm dự trại.",
    });
    expect(tuHocErrors(camp(undefined), birth, today)).toEqual({});
  });
  it("proposes after a changed or removed ngày lên bậc, a new exam date; nothing otherwise", () => {
    const before = {
      levels: { huong_thien: { on: "2019-08-15" }, so_thien: { on: "2021-08-15" } },
      camps: {},
    };
    // Same date: the later in the order (E5).
    expect(
      proposeLevel(
        before,
        { ...before, levels: { ...before.levels, so_thien: { on: "2019-08-15" } } },
        "huong_thien",
      ),
    ).toBe("so_thien");
    // Removing the latest proposes the one before; no change, no proposal.
    expect(
      proposeLevel(
        before,
        { levels: { huong_thien: { on: "2019-08-15" } }, camps: {} },
        "so_thien",
      ),
    ).toBe("huong_thien");
    expect(proposeLevel(before, before, "huong_thien")).toBeUndefined();
    // Already the current one.
    expect(
      proposeLevel(
        before,
        { levels: { huong_thien: { on: "2019-08-15" } }, camps: {} },
        "huong_thien",
      ),
    ).toBeUndefined();
    // A new exam date: the next bậc; none at the end of a ngành; an old exam date is not new.
    const exam = (level: "so_thien" | "chanh_thien") => ({
      levels: { ...before.levels, [level]: { on: "2021-08-15", exam: "2022-01-01" } },
      camps: {},
    });
    expect(proposeLevel(before, exam("so_thien"), "so_thien")).toBe("trung_thien");
    expect(proposeLevel(before, exam("chanh_thien"), "so_thien")).toBe("chanh_thien");
    expect(proposeLevel(exam("so_thien"), exam("so_thien"), "so_thien")).toBeUndefined();
  });
  it("both in one save: the later bậc in the NQ V.24 order (PO, 08/12/2026)", () => {
    const before = { levels: { huong_thien: { on: "2019-08-15" } }, camps: {} };
    const after = {
      levels: {
        huong_thien: { on: "2019-08-15", exam: "2020-06-01" },
        mo_mat: { on: "2018-01-01" },
      },
      camps: {},
    };
    expect(proposeLevel(before, after, "huong_thien")).toBe("so_thien");
  });
});
