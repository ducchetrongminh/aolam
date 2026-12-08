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
  suggestLevel,
  todayVN,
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
