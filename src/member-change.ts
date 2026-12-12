import { and, eq, ne } from "drizzle-orm";
import type { Tx } from "./db/client";
import { member, squad, type troop } from "./db/schema";
import type { DoanSinh } from "./doan-sinh";
import { parseId } from "./ids";
import { isLevel } from "./levels";
import { formatDate, NAME_MAX, parseInputDate, profileDateErrors, todayVN } from "./member-rules";
import { type Profile, profileCheck, profileFromRow } from "./profile-fields";
import { SQUAD_LABEL } from "./squads";

// The rules of one Đoàn sinh's profile, shared by the web form (spec 001) and the AI edit tools
// (spec 016): `Values` are the form's strings, `validateMemberChange` checks them against the Đoàn
// and the stored data. No rule is written twice.
export type Troop = typeof troop.$inferSelect;
export type Squad = typeof squad.$inferSelect;

export type Values = Profile & {
  name: string;
  dharma: string;
  birth: string;
  gender: string;
  squad: string;
  role: string;
  joined: string;
  vow: string;
  guardian: string;
  phone: string;
  level: string;
};

export const fromRow = (m: DoanSinh): Values => ({
  ...profileFromRow(m),
  name: m.fullName,
  dharma: m.dharmaName ?? "",
  birth: m.birthDate ? formatDate(m.birthDate) : "",
  gender: m.gender ?? "",
  squad: m.squadId ? String(m.squadId) : "",
  role: m.squadRole ?? "",
  joined: m.joinedOn ? formatDate(m.joinedOn) : "",
  vow: m.vowOn ? formatDate(m.vowOn) : "",
  guardian: m.guardianName ?? "",
  phone: m.guardianPhone ?? "",
  level: m.currentLevel ?? "",
});

/** Validates a posted profile against its Đoàn; the parsed columns when there is no error. */
export async function validateMemberChange(tx: Tx, t: Troop, v: Values, selfId?: number) {
  const e: Record<string, string> = {};
  if (!v.name) e.name = "Hãy nhập họ và tên.";
  else if (v.name.length > NAME_MAX) e.name = `Họ và tên dài tối đa ${NAME_MAX} ký tự.`;
  if (v.dharma.length > NAME_MAX) e.dharma = `Pháp danh dài tối đa ${NAME_MAX} ký tự.`;
  if (v.guardian.length > NAME_MAX) e.guardian = `Họ tên dài tối đa ${NAME_MAX} ký tự.`;
  if (v.phone && !/^[0-9+().\s-]{6,20}$/.test(v.phone))
    e.phone = "Số điện thoại chỉ gồm chữ số, dấu cách, + hoặc -.";
  if (v.gender !== "nam" && v.gender !== "nu") e.gender = "Hãy chọn giới tính.";
  const dates = {
    birth: parseInputDate(v.birth),
    joined: parseInputDate(v.joined),
    vow: parseInputDate(v.vow),
  };
  if (!v.birth) e.birth = "Hãy chọn ngày sinh.";
  else if (!dates.birth) e.birth = "Ngày sinh chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  if (v.joined && !dates.joined) e.joined = "Ngày gia nhập chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  if (v.vow && !dates.vow) e.vow = "Ngày phát nguyện chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  const order = profileDateErrors(
    { birthDate: dates.birth, joinedOn: dates.joined, vowOn: dates.vow },
    todayVN(),
  );
  if (order.birthDate && !e.birth) e.birth = order.birthDate;
  if (order.joinedOn && !e.joined) e.joined = order.joinedOn;
  if (order.vowOn && !e.vow) e.vow = order.vowOn;

  let group: Squad | undefined;
  if (v.squad) {
    const squadId = parseId(v.squad);
    group = squadId
      ? (
          await tx
            .select()
            .from(squad)
            .where(and(eq(squad.id, squadId), eq(squad.troopId, t.id)))
        )[0]
      : undefined;
    if (!group) e.squad = "Hãy chọn Đội/Chúng/Đàn của Đoàn này.";
    else if (group.kind === "doi" && v.gender === "nu") e.squad = "Đội chỉ dành cho nam.";
    else if (group.kind === "chung" && v.gender === "nam") e.squad = "Chúng chỉ dành cho nữ.";
  }
  if (v.role && v.role !== "leader" && v.role !== "assistant") e.role = "Hãy chọn lại vai trò.";
  else if (v.role && !v.squad) e.role = "Hãy chọn Đội/Chúng/Đàn trước khi chọn vai trò.";
  else if (v.role === "leader" && group && !e.squad) {
    const holder = (
      await tx
        .select({ name: member.fullName })
        .from(member)
        .where(
          and(
            eq(member.squadId, group.id),
            eq(member.squadRole, "leader"),
            selfId ? ne(member.id, selfId) : undefined,
          ),
        )
    )[0];
    if (holder) e.role = `${SQUAD_LABEL[group.kind]} ${group.name} đã có trưởng: ${holder.name}.`;
  }
  if (v.level && !isLevel(v.level)) e.level = "Hãy chọn bậc.";
  const prof = await profileCheck(tx, v, selfId);
  Object.assign(e, prof.e);
  return { e, group, dates, columns: prof.columns };
}
