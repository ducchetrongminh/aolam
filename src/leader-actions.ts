// Rules of the Huynh trưởng edits, shared by the web pages and the AI tools (spec 017 T5): one place,
// so a tool never has its own copy. Pure: no database, no request.
import { parseInputDate, profileDateErrors, todayVN } from "./member-rules";
import type { Roles } from "./unit";

/** A leader's own page is open to them; everyone else's is for managers (spec 002, R3). */
export const mayEditLeader = (roles: Roles, leaderId: number, selfId: number) =>
  roles.isManager || leaderId === selfId;

/** The name form: full name is required; both are cut at 200 characters. */
export function leaderNameChange(
  fullName: string,
  dharmaName: string,
): { error: string } | { set: { fullName: string; dharmaName: string | null } } {
  if (!fullName) return { error: "Hãy nhập họ và tên." };
  return {
    set: { fullName: fullName.slice(0, 200), dharmaName: dharmaName.slice(0, 200) || null },
  };
}

export type LeaderDates = { birth: string; joined: string; vow: string };

/** The lý lịch dates as typed (dd/mm/yyyy): parsed, then checked in order (AC E2, E3, E4). */
export function checkLeaderDates(d: LeaderDates) {
  const e: Record<string, string> = {};
  const dates = {
    birthDate: parseInputDate(d.birth),
    joinedOn: parseInputDate(d.joined),
    vowOn: parseInputDate(d.vow),
  };
  if (d.birth && !dates.birthDate) e.birth = "Ngày sinh chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  if (d.joined && !dates.joinedOn) e.joined = "Ngày gia nhập chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  if (d.vow && !dates.vowOn) e.vow = "Ngày phát nguyện chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  const order = profileDateErrors(dates, todayVN());
  for (const [k, key] of [
    ["birthDate", "birth"],
    ["joinedOn", "joined"],
    ["vowOn", "vow"],
  ] as const)
    if (order[k] && !e[key]) e[key] = order[k];
  return { e, dates };
}
