import type { member } from "./db/schema";
import {
  CAMPS,
  campDecisionCol,
  campOnCol,
  LEADER_CAMPS,
  LEADER_LEVELS,
  LEVELS,
  leaderCampDecisionCol,
  leaderCampOnCol,
  leaderLevelDecisionCol,
  leaderLevelOnCol,
  levelDecisionCol,
  levelExamCol,
  levelOnCol,
} from "./levels";
import { formatDate } from "./member-rules";

// Read view of the đoàn phả data (spec 009), shared by both detail pages.
type Row = typeof member.$inferSelect;

export const InfoRow = (p: { label: string; children: unknown }) => (
  <div class="border-b border-stone-200 py-3 md:grid md:grid-cols-[14rem_1fr] md:items-center md:gap-4">
    <dt class="text-base text-stone-600">{p.label}</dt>
    <dd class="text-lg font-semibold">{p.children as never}</dd>
  </div>
);

/** Số danh bộ, place of birth, parents, address, Quy y: only what is filled. */
export const ProfileRows = (p: { m: Row; parents?: boolean }) => (
  <>
    {p.m.familyRegisterNo && <InfoRow label="Số danh bộ Gia đình">{p.m.familyRegisterNo}</InfoRow>}
    {p.m.bhdRegisterNo && <InfoRow label="Số danh bộ BHD">{p.m.bhdRegisterNo}</InfoRow>}
    {p.m.birthPlace && <InfoRow label="Nơi sinh">{p.m.birthPlace}</InfoRow>}
    {p.parents && p.m.fatherName && <InfoRow label="Tên cha">{p.m.fatherName}</InfoRow>}
    {p.parents && p.m.motherName && <InfoRow label="Tên mẹ">{p.m.motherName}</InfoRow>}
    {p.m.address && <InfoRow label="Địa chỉ">{p.m.address}</InfoRow>}
    {p.m.refugeOn && <InfoRow label="Ngày Quy y">{formatDate(p.m.refugeOn)}</InfoRow>}
    {p.m.ordinationMaster && <InfoRow label="Bổn sư truyền giới">{p.m.ordinationMaster}</InfoRow>}
  </>
);

type Entry = {
  key: string;
  title: string;
  on: string;
  exam?: string | null;
  decision?: string | null;
};

const sorted = (a: Entry[]) => a.sort((x, y) => x.on.localeCompare(y.on));

/** Bậc and camps of the Đoàn sinh years, oldest first. */
export function doanSinhEntries(m: Row): Entry[] {
  const out: Entry[] = [];
  for (const l of LEVELS) {
    const on = m[levelOnCol(l.code)];
    if (on)
      out.push({
        key: l.code,
        title: l.label,
        on,
        exam: m[levelExamCol(l.code)],
        decision: m[levelDecisionCol(l.code)],
      });
  }
  for (const k of CAMPS) {
    const on = m[campOnCol(k.code)];
    if (on)
      out.push({ key: k.code, title: `Trại ${k.label}`, on, decision: m[campDecisionCol(k.code)] });
  }
  return sorted(out);
}

/** A Huynh trưởng's own bậc and camps, oldest first. */
export function leaderEntries(m: Row): Entry[] {
  const out: Entry[] = [];
  for (const l of LEADER_LEVELS) {
    const on = m[leaderLevelOnCol(l.code)];
    if (on)
      out.push({
        key: l.code,
        title: `Bậc ${l.label}`,
        on,
        decision: m[leaderLevelDecisionCol(l.code)],
      });
  }
  for (const k of LEADER_CAMPS) {
    const on = m[leaderCampOnCol(k.code)];
    if (on)
      out.push({
        key: k.code,
        title: `Trại ${k.label}`,
        on,
        decision: m[leaderCampDecisionCol(k.code)],
      });
  }
  return sorted(out);
}

export const EntryList = (p: { entries: Entry[]; camp?: boolean }) => (
  <ul class="mt-2">
    {p.entries.map((r) => (
      <li class="border-b border-stone-200 py-3">
        <span class="font-semibold">{r.title}</span>
        {r.title.startsWith("Trại") ? " · trúng cách " : " · lên bậc "}
        {formatDate(r.on)}
        {r.exam && <span class="text-stone-600"> · trúng cách {formatDate(r.exam)}</span>}
        {r.decision && <span class="text-stone-600"> · QĐ số {r.decision}</span>}
      </li>
    ))}
  </ul>
);
