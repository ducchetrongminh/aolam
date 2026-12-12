import type { Tx } from "./db/client";
import type { member } from "./db/schema";
import { DateField, inputCls } from "./doan-sinh-form";
import { Field } from "./layout";
import { formatDate, MIN_DATE, parseInputDate, todayVN } from "./member-rules";
import { registerNoHolder } from "./register-no";

// Spec 009: the lý lịch fields of the đoàn phả page, shared by the Đoàn sinh and Huynh trưởng
// forms. Every field is optional.

export const PROFILE_KEYS = [
  "familyNo",
  "bhdNo",
  "birthPlace",
  "address",
  "refuge",
  "master",
  "father",
  "mother",
] as const;
export type ProfileKey = (typeof PROFILE_KEYS)[number];
export type Profile = Record<ProfileKey, string>;
export const PROFILE_EMPTY: Profile = Object.fromEntries(
  PROFILE_KEYS.map((k) => [k, ""]),
) as Profile;

const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");
const TEXT_MAX = 200;
const NO_MAX = 40;

export const profileFromBody = (b: Record<string, unknown>): Profile =>
  Object.fromEntries(PROFILE_KEYS.map((k) => [k, clean(b[k])])) as Profile;

export const profileFromRow = (m: typeof member.$inferSelect): Profile => ({
  familyNo: m.familyRegisterNo ?? "",
  bhdNo: m.bhdRegisterNo ?? "",
  birthPlace: m.birthPlace ?? "",
  address: m.address ?? "",
  refuge: m.refugeOn ? formatDate(m.refugeOn) : "",
  master: m.ordinationMaster ?? "",
  father: m.fatherName ?? "",
  mother: m.motherName ?? "",
});

/** Errors by field, and the columns to save when there is none. */
export async function profileCheck(tx: Tx, p: Profile, selfId?: number) {
  const e: Partial<Record<ProfileKey, string>> = {};
  for (const k of ["birthPlace", "address", "master", "father", "mother"] as const)
    if (p[k].length > TEXT_MAX) e[k] = `Dài tối đa ${TEXT_MAX} ký tự.`;
  for (const k of ["familyNo", "bhdNo"] as const)
    if (p[k].length > NO_MAX) e[k] = `Dài tối đa ${NO_MAX} ký tự.`;
  if (p.familyNo && !e.familyNo) {
    const holder = await registerNoHolder(tx, p.familyNo, selfId);
    if (holder) e.familyNo = `Số này đã có người giữ: ${holder}.`;
  }
  const refuge = parseInputDate(p.refuge);
  if (p.refuge && !refuge) e.refuge = "Ngày Quy y chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  else if (refuge && refuge < MIN_DATE)
    e.refuge = `Ngày Quy y không thể trước ${formatDate(MIN_DATE)}.`;
  else if (refuge && refuge > todayVN()) e.refuge = "Ngày Quy y không thể ở tương lai.";
  return {
    e,
    columns: {
      familyRegisterNo: p.familyNo || null,
      bhdRegisterNo: p.bhdNo || null,
      birthPlace: p.birthPlace || null,
      address: p.address || null,
      refugeOn: refuge ?? null,
      ordinationMaster: p.master || null,
      fatherName: p.father || null,
      motherName: p.mother || null,
    },
  };
}

const Text = (p: {
  k: ProfileKey;
  label: string;
  v: Profile;
  e: Record<string, string>;
  hint?: string;
  max?: number;
}) => (
  <Field id={p.k} label={p.label} error={p.e[p.k]} hint={p.hint}>
    <input
      id={p.k}
      name={p.k}
      value={p.v[p.k]}
      maxlength={p.max ?? TEXT_MAX}
      class={inputCls(p.e[p.k])}
      aria-invalid={p.e[p.k] ? "true" : undefined}
    />
  </Field>
);

/** The fields: số danh bộ, place of birth, parents (Đoàn sinh), address, Quy y and Bổn sư. */
export const ProfileFields = (p: { v: Profile; e: Record<string, string>; parents?: boolean }) => (
  <>
    <Text
      k="familyNo"
      label="Số danh bộ Gia đình"
      v={p.v}
      e={p.e}
      max={NO_MAX}
      hint="Tự điền khi lưu nếu đã có ngày phát nguyện. Sửa tay được."
    />
    <Text
      k="bhdNo"
      label="Số danh bộ BHD"
      v={p.v}
      e={p.e}
      max={NO_MAX}
      hint="Do Ban Hướng Dẫn cấp trên cấp."
    />
    <Text k="birthPlace" label="Nơi sinh" v={p.v} e={p.e} />
    {p.parents && (
      <div class="md:grid md:grid-cols-2 md:gap-4">
        <Text k="father" label="Tên cha" v={p.v} e={p.e} />
        <Text k="mother" label="Tên mẹ" v={p.v} e={p.e} />
      </div>
    )}
    <Text k="address" label="Địa chỉ" v={p.v} e={p.e} />
    <div class="md:grid md:grid-cols-2 md:gap-4">
      <DateField id="refuge" label="Ngày Quy y" value={p.v.refuge} error={p.e.refuge} />
      <Text k="master" label="Bổn sư truyền giới" v={p.v} e={p.e} />
    </div>
  </>
);
