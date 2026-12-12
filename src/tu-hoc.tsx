import type { member } from "./db/schema";
import { DateField, inputCls } from "./doan-sinh-form";
import { Field } from "./layout";
import {
  BRANCH_CODES,
  type BranchCode,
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
  levelsOf,
} from "./levels";
import {
  formatDate,
  MIN_DATE,
  parseInputDate,
  type TuHoc,
  todayVN,
  tuHocErrors,
} from "./member-rules";

// Quá trình tu học of a Đoàn sinh or a Huynh trưởng (specs 001 and 009): the form fields, the
// posted values and the columns to save. A Huynh trưởng also has bậc Kiên … Lực and four camps of
// their own ("hl_" and "hc_" prefixes, because `kien` is also a Đoàn sinh bậc).

type Row = typeof member.$inferSelect;
export type Values = Record<string, string>;
const DECISION_MAX = 60;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

export function tuHocOf(m: Row): TuHoc {
  const t: TuHoc = { levels: {}, camps: {} };
  for (const l of LEVELS)
    t.levels[l.code] = {
      on: m[levelOnCol(l.code)] ?? undefined,
      exam: m[levelExamCol(l.code)] ?? undefined,
    };
  for (const k of CAMPS) t.camps[k.code] = { on: m[campOnCol(k.code)] ?? undefined };
  return t;
}

export function valuesOf(m: Row): Values {
  const v: Values = {};
  const d = (x: string | null) => (x ? formatDate(x) : "");
  for (const l of LEVELS) {
    v[`${l.code}_on`] = d(m[levelOnCol(l.code)]);
    v[`${l.code}_exam`] = d(m[levelExamCol(l.code)]);
    v[`${l.code}_dec`] = m[levelDecisionCol(l.code)] ?? "";
  }
  for (const k of CAMPS) {
    v[`${k.code}_on`] = d(m[campOnCol(k.code)]);
    v[`${k.code}_dec`] = m[campDecisionCol(k.code)] ?? "";
  }
  for (const l of LEADER_LEVELS) {
    v[`hl_${l.code}_on`] = d(m[leaderLevelOnCol(l.code)]);
    v[`hl_${l.code}_dec`] = m[leaderLevelDecisionCol(l.code)] ?? "";
  }
  for (const k of LEADER_CAMPS) {
    v[`hc_${k.code}_on`] = d(m[leaderCampOnCol(k.code)]);
    v[`hc_${k.code}_dec`] = m[leaderCampDecisionCol(k.code)] ?? "";
  }
  return v;
}

/** Reads the posted page: values, errors by field, the parsed `TuHoc` and the columns to save. */
export function parseTuHoc(body: Record<string, unknown>, leader: boolean, birthDate: string) {
  const v: Values = {};
  const e: Record<string, string> = {};
  const cols: Record<string, string | null> = {};
  const today = todayVN();
  const date = (key: string, label: string, col: string) => {
    v[key] = clean(body[key]).slice(0, 20);
    const d = v[key] ? parseInputDate(v[key]) : undefined;
    if (v[key] && !d) e[key] = `${label} chưa đúng. Hãy nhập dạng dd/mm/yyyy.`;
    cols[col] = d ?? null;
    return d;
  };
  const decision = (key: string, col: string, on: string | undefined) => {
    v[key] = clean(body[key]);
    if (v[key].length > DECISION_MAX) e[key] = `Dài tối đa ${DECISION_MAX} ký tự.`;
    else if (v[key] && !on) e[key] = "Hãy nhập ngày trước khi nhập số quyết định.";
    cols[col] = v[key] || null;
  };
  const t: TuHoc = { levels: {}, camps: {} };
  for (const l of LEVELS) {
    const on = date(`${l.code}_on`, "Ngày lên bậc", levelOnCol(l.code));
    const exam = date(`${l.code}_exam`, "Ngày trúng cách", levelExamCol(l.code));
    decision(`${l.code}_dec`, levelDecisionCol(l.code), on);
    t.levels[l.code] = { on, exam };
  }
  for (const k of CAMPS) {
    const on = date(`${k.code}_on`, "Ngày trúng cách", campOnCol(k.code));
    decision(`${k.code}_dec`, campDecisionCol(k.code), on);
    t.camps[k.code] = { on };
  }
  const ownDates: [string, string | undefined][] = [];
  if (leader) {
    for (const l of LEADER_LEVELS) {
      const on = date(`hl_${l.code}_on`, "Ngày lên bậc", leaderLevelOnCol(l.code));
      decision(`hl_${l.code}_dec`, leaderLevelDecisionCol(l.code), on);
      ownDates.push([`hl_${l.code}_on`, on]);
    }
    for (const k of LEADER_CAMPS) {
      const on = date(`hc_${k.code}_on`, "Ngày trúng cách", leaderCampOnCol(k.code));
      decision(`hc_${k.code}_dec`, leaderCampDecisionCol(k.code), on);
      ownDates.push([`hc_${k.code}_on`, on]);
    }
  }
  const errors = { ...tuHocErrors(t, birthDate, today), ...e };
  for (const [key, on] of ownDates) {
    if (!on || errors[key]) continue;
    if (on < MIN_DATE) errors[key] = `Ngày không thể trước ${formatDate(MIN_DATE)}.`;
    else if (on > today) errors[key] = "Ngày không thể ở tương lai.";
    else if (on < birthDate) errors[key] = "Ngày không thể trước ngày sinh.";
  }
  return { v, e: errors, t, cols };
}

const Decision = (p: { id: string; v: Values; e: Record<string, string> }) => (
  <Field id={p.id} label="Số quyết định" error={p.e[p.id]}>
    <input
      id={p.id}
      name={p.id}
      value={p.v[p.id] ?? ""}
      maxlength={DECISION_MAX}
      class={inputCls(p.e[p.id])}
      aria-invalid={p.e[p.id] ? "true" : undefined}
    />
  </Field>
);

const Item = (p: { title: string; children: unknown }) => (
  <fieldset class="mt-4 border-t border-stone-200 pt-3">
    <legend class="sr-only">{p.title}</legend>
    <p aria-hidden="true" class="text-lg font-bold">
      {p.title}
    </p>
    <div class="md:grid md:grid-cols-3 md:gap-4">{p.children as never}</div>
  </fieldset>
);

/** The fields of one ngành: its bậc (date, exam date, number) and its camp (date, number). */
export const BranchFields = (p: { b: BranchCode; v: Values; e: Record<string, string> }) => (
  <div class="pb-4">
    {levelsOf(p.b).map((l) => (
      <Item title={`Bậc ${l.label}`}>
        <DateField
          id={`${l.code}_on`}
          label="Ngày lên bậc"
          value={p.v[`${l.code}_on`] ?? ""}
          error={p.e[`${l.code}_on`]}
        />
        <DateField
          id={`${l.code}_exam`}
          label="Ngày trúng cách"
          value={p.v[`${l.code}_exam`] ?? ""}
          error={p.e[`${l.code}_exam`]}
        />
        <Decision id={`${l.code}_dec`} v={p.v} e={p.e} />
      </Item>
    ))}
    {CAMPS.filter((k) => k.branch === p.b).map((k) => (
      <Item title={`Trại ${k.label}`}>
        <DateField
          id={`${k.code}_on`}
          label="Ngày trúng cách"
          value={p.v[`${k.code}_on`] ?? ""}
          error={p.e[`${k.code}_on`]}
        />
        <Decision id={`${k.code}_dec`} v={p.v} e={p.e} />
      </Item>
    ))}
  </div>
);

/** Huynh trưởng's own bậc and camps. */
export const LeaderFields = (p: { v: Values; e: Record<string, string> }) => (
  <div class="pb-4">
    {LEADER_LEVELS.map((l) => (
      <Item title={`Bậc ${l.label}`}>
        <DateField
          id={`hl_${l.code}_on`}
          label="Ngày lên bậc"
          value={p.v[`hl_${l.code}_on`] ?? ""}
          error={p.e[`hl_${l.code}_on`]}
        />
        <Decision id={`hl_${l.code}_dec`} v={p.v} e={p.e} />
      </Item>
    ))}
    {LEADER_CAMPS.map((k) => (
      <Item title={`Trại ${k.label}`}>
        <DateField
          id={`hc_${k.code}_on`}
          label="Ngày trúng cách"
          value={p.v[`hc_${k.code}_on`] ?? ""}
          error={p.e[`hc_${k.code}_on`]}
        />
        <Decision id={`hc_${k.code}_dec`} v={p.v} e={p.e} />
      </Item>
    ))}
  </div>
);

export const hasBranchData = (b: BranchCode, v: Values) =>
  levelsOf(b).some((l) => v[`${l.code}_on`] || v[`${l.code}_exam`] || v[`${l.code}_dec`]) ||
  CAMPS.some((k) => k.branch === b && (v[`${k.code}_on`] || v[`${k.code}_dec`]));
export const hasBranchError = (b: BranchCode, e: Record<string, string>) =>
  Object.keys(e).some(
    (key) =>
      levelsOf(b).some((l) => key.startsWith(`${l.code}_`)) ||
      CAMPS.some((k) => k.branch === b && key.startsWith(`${k.code}_`)),
  );
export { BRANCH_CODES };
