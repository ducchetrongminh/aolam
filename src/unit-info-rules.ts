// Validation of the unit's own details, shared by the web form and the AI tool `update_unit`
// (spec 017 T9). Pure: no database, no request.
import { cleanIntro, INTRO_MAX, introLength } from "./unit-home-rules";
import { isWeekday } from "./week";

export type UnitInfoVals = {
  name: string;
  templeName: string;
  address: string;
  weekday: string;
  intro: string;
};
export type UnitInfoErrors = Partial<Record<keyof UnitInfoVals, string>>;

const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

/** Cleans the raw fields (as the form posts them) and returns the values, the weekday and the errors. */
export function checkUnitInfo(raw: {
  name?: unknown;
  templeName?: unknown;
  address?: unknown;
  meetingWeekday?: unknown;
  intro?: unknown;
}) {
  const v: UnitInfoVals = {
    name: clean(raw.name).slice(0, 200),
    templeName: clean(raw.templeName).slice(0, 200),
    address: clean(raw.address).slice(0, 300),
    weekday: clean(raw.meetingWeekday),
    intro: cleanIntro(raw.intro),
  };
  const errors: UnitInfoErrors = {};
  if (!v.name) errors.name = "Hãy nhập tên đơn vị.";
  if (!v.templeName) errors.templeName = "Hãy nhập tên tự viện.";
  if (!v.address) errors.address = "Hãy nhập địa chỉ tự viện.";
  const weekday = Number(v.weekday);
  if (!/^[1-7]$/.test(v.weekday) || !isWeekday(weekday))
    errors.weekday = "Hãy chọn ngày sinh hoạt hằng tuần.";
  if (introLength(v.intro) > INTRO_MAX)
    errors.intro = `Giới thiệu dài quá ${INTRO_MAX} ký tự. Hãy rút ngắn.`;
  return { v, weekday, errors };
}

/** The columns to write (intro '' when emptied: shows nothing, never the default again, ADR 0027). */
export const unitInfoSet = (v: UnitInfoVals, weekday: number) => ({
  name: v.name,
  templeName: v.templeName,
  templeAddress: v.address,
  meetingWeekday: weekday,
  intro: v.intro,
});
