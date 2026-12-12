import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { type AppEnv, requireLogin } from "./auth";
import { withDb, withUnit } from "./db/client";
import {
  account,
  commune,
  member,
  position,
  province,
  registerSequence,
  THUONG_VU,
  TRAINEE,
  troop,
  unit,
} from "./db/schema";
import {
  btnPrimary,
  btnSecondary,
  card,
  Field,
  input,
  Layout,
  linkBtn,
  lozenge,
  PageTitle,
} from "./layout";
import { TERMS_VERSION } from "./terms-wording";

export const BRANCH_LABEL = { dong: "Đồng", thieu: "Thiếu", thanh: "Thanh" } as const;
export const GENDER_LABEL = { nam: "Nam", nu: "Nữ", chung: "Chung" } as const;
export const POSITION_LABEL: Record<(typeof THUONG_VU)[number], string> = {
  unit_head: "Gia trưởng",
  head_leader: "Liên Đoàn trưởng",
  deputy_head_leader: "Liên Đoàn phó",
  secretary: "Thư ký",
  treasurer: "Thủ quỹ",
};

// The six Đoàn the page starts with (spec 002); the page also offers empty rows to add more.
const DEFAULT_TROOPS = [
  ["Oanh Vũ Nam", "dong", "nam"],
  ["Oanh Vũ Nữ", "dong", "nu"],
  ["Thiếu Nam", "thieu", "nam"],
  ["Thiếu Nữ", "thieu", "nu"],
  ["Thanh Nam", "thanh", "nam"],
  ["Thanh Nữ", "thanh", "nu"],
] as const;
const ROWS = 10; // 6 defaults + 4 empty rows

const RANKS = ["troop_leader", "assistant_troop_leader", TRAINEE] as const;
type Rank = (typeof RANKS)[number];
export const RANK_LABEL: Record<Rank, string> = {
  troop_leader: "Đoàn trưởng",
  assistant_troop_leader: "Đoàn phó",
  trainee_leader: "Huynh trưởng Tập sự",
};

type Row = { name: string; branch: string; gender: string; remove: boolean };
type Form = {
  commune: string;
  name: string;
  templeName: string;
  address: string;
  fullName: string;
  dharmaName: string;
  positions: string[];
  rank: string; // "" or one of RANKS
  rankTroop: string; // index of the Đoàn row, when rank is Đoàn trưởng / Đoàn phó
  terms: boolean;
  rows: Row[];
};
type Errors = Record<string, string>;

// The pages of the create flow, one after another; place (tỉnh, phường/xã) comes first.
const STEPS = ["info", "doan", "ban", "xacnhan"] as const;
type Step = (typeof STEPS)[number];
const STEP_TITLE: Record<Step, string> = {
  info: "Thông tin đơn vị",
  doan: "Các Đoàn",
  ban: "Về bạn",
  xacnhan: "Xem lại và tạo đơn vị",
};
const stepOfError = (key: string): Step =>
  key === "name" || key === "templeName" || key === "address"
    ? "info"
    : key === "terms"
      ? "xacnhan"
      : key.startsWith("troop")
        ? "doan"
        : "ban";

const blankForm = (communeCode: string): Form => ({
  commune: communeCode,
  name: "",
  templeName: "",
  address: "",
  fullName: "",
  dharmaName: "",
  positions: [],
  rank: "",
  rankTroop: "",
  terms: false,
  rows: Array.from({ length: ROWS }, (_, i) => {
    const d = DEFAULT_TROOPS[i];
    return { name: d?.[0] ?? "", branch: d?.[1] ?? "", gender: d?.[2] ?? "", remove: false };
  }),
});

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** Trimmed, inner spaces collapsed; two names are the same when this plus lower case match. */
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

function readForm(body: Record<string, unknown>): Form {
  const pos = body.positions;
  return {
    commune: str(body.commune),
    name: str(body.name),
    templeName: str(body.templeName),
    address: str(body.address),
    fullName: str(body.fullName),
    dharmaName: str(body.dharmaName),
    positions: (Array.isArray(pos) ? pos : [pos]).filter((p): p is string => typeof p === "string"),
    rank: str(body.rank),
    rankTroop: str(body.rankTroop),
    terms: body.terms === "on",
    rows: Array.from({ length: ROWS }, (_, i) => ({
      name: str(body[`troop_name_${i}`]),
      branch: str(body[`troop_branch_${i}`]),
      gender: str(body[`troop_gender_${i}`]),
      remove: body[`troop_remove_${i}`] === "on",
    })),
  };
}

/** The Đoàn the unit would get: rows not removed and named, with their row index. */
const keptTroops = (f: Form) =>
  f.rows.flatMap((r, i) => (!r.remove && clean(r.name) ? [{ i, name: clean(r.name) }] : []));

type Valid = {
  name: string;
  templeName: string;
  address: string;
  fullName: string;
  dharmaName: string;
  positions: ((typeof THUONG_VU)[number] | typeof TRAINEE)[];
  // `role` is the creator's position in that Đoàn, if any.
  troops: {
    name: string;
    branch: keyof typeof BRANCH_LABEL;
    gender: keyof typeof GENDER_LABEL;
    role: "troop_leader" | "assistant_troop_leader" | null;
  }[];
};

/** Field errors in Vietnamese, keyed by field (AC C2); `valid` only when there are none. */
export function validate(f: Form): { errors: Errors; valid?: Valid } {
  const e: Errors = {};
  const name = clean(f.name);
  const templeName = clean(f.templeName);
  const address = clean(f.address);
  const fullName = clean(f.fullName);
  const dharmaName = clean(f.dharmaName);
  if (!name) e.name = "Hãy nhập tên đơn vị.";
  if (!templeName) e.templeName = "Hãy nhập tên tự viện.";
  if (!address) e.address = "Hãy nhập địa chỉ tự viện.";
  if (!fullName) e.fullName = "Hãy nhập họ và tên của bạn.";
  if (!dharmaName) e.dharmaName = "Hãy nhập pháp danh của bạn.";
  if (!f.terms) e.terms = "Hãy đồng ý điều khoản dữ liệu để tạo đơn vị.";

  const rank = RANKS.find((r) => r === f.rank);
  const inTroop = rank === "troop_leader" || rank === "assistant_troop_leader";

  const troops: Valid["troops"] = [];
  const seen = new Map<string, string>(); // lower-cased name → the name as first written
  let roleUsed = false;
  f.rows.forEach((r, i) => {
    if (r.remove) return; // removed rows take their position with them
    const tn = clean(r.name);
    if (!tn && !r.branch && !r.gender) return; // an untouched empty row
    // Each message sits under its own field and names the Đoàn, as rows are collapsed.
    const first = seen.get(tn.toLowerCase());
    if (!tn) e[`troop_name_${i}`] = "Hãy nhập tên cho Đoàn này.";
    else if (first) e[`troop_name_${i}`] = `Tên này bị trùng với Đoàn “${first}” ở trên.`;
    if (!(r.branch in BRANCH_LABEL))
      e[`troop_branch_${i}`] = `Hãy chọn ngành cho ${tn ? `Đoàn “${tn}”` : "Đoàn này"}.`;
    if (!(r.gender in GENDER_LABEL))
      e[`troop_gender_${i}`] = `Hãy chọn giới tính cho ${tn ? `Đoàn “${tn}”` : "Đoàn này"}.`;
    if (tn && !first) seen.set(tn.toLowerCase(), tn);
    const role = inTroop && tn && f.rankTroop === String(i) ? rank : null;
    if (role) roleUsed = true;
    troops.push({ name: tn, branch: r.branch as never, gender: r.gender as never, role });
  });
  if (troops.length === 0) e.troops = "Đơn vị cần có ít nhất một Đoàn.";
  if (inTroop && !roleUsed)
    e.rankTroop = `Hãy chọn Đoàn mà bạn là ${rank === "troop_leader" ? "Đoàn trưởng" : "Đoàn phó"}.`;

  if (Object.keys(e).length > 0) return { errors: e };
  return {
    errors: e,
    valid: {
      name,
      templeName,
      address,
      fullName,
      dharmaName,
      positions: [
        ...THUONG_VU.filter((p) => f.positions.includes(p)),
        ...(rank === TRAINEE ? [TRAINEE] : []),
      ],
      troops,
    },
  };
}

class DuplicateTroop extends Error {}

/**
 * Creates the unit, its first Đoàn, its first leader (admin) and the chosen positions in one
 * transaction. With `withUnit`, the only code that sets `app.unit_id` (ADR 0007).
 */
export async function createUnit(url: string, email: string, communeCode: string, v: Valid) {
  const joinToken = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  // The insert must pass row-level security, so app.unit_id is set first: the id is taken from the
  // table's sequence before the insert (ADR 0015). A rolled-back insert only leaves a gap.
  let id = 0;
  await withDb(url, async (db) => {
    const r = await db.execute(
      sql`select nextval(pg_get_serial_sequence('unit', 'id'))::int as id`,
    );
    id = Number(r.rows[0]?.id);
    return withUnit(db, id, async (tx) => {
      await tx.insert(unit).values({
        id,
        name: v.name,
        commune: communeCode,
        templeName: v.templeName,
        templeAddress: v.address,
        joinToken,
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: new Date(),
        termsAcceptedByEmail: email,
      });
      await tx.insert(registerSequence).values({ unitId: id });
      const me = (
        await tx
          .insert(member)
          .values({
            unitId: id,
            kind: "huynh_truong",
            fullName: v.fullName,
            dharmaName: v.dharmaName,
          })
          .returning({ id: member.id })
      )[0];
      if (!me) throw new Error("member not created");
      await tx.insert(account).values({ unitId: id, memberId: me.id, email, isAdmin: true });
      const made = await tx
        .insert(troop)
        .values(
          v.troops.map((t) => ({ unitId: id, name: t.name, branch: t.branch, gender: t.gender })),
        )
        .returning({ id: troop.id });
      const positions = [
        ...v.positions.map((kind) => ({ unitId: id, memberId: me.id, kind })),
        ...v.troops.flatMap((t, i) =>
          t.role && made[i]
            ? [{ unitId: id, memberId: me.id, kind: t.role, troopId: made[i].id }]
            : [],
        ),
      ];
      if (positions.length > 0) await tx.insert(position).values(positions);
    }).catch((err) => {
      if (err?.cause?.constraint === "troop_unit_name" || err?.constraint === "troop_unit_name")
        throw new DuplicateTroop();
      throw err;
    });
  });
  return id;
}

type Place = { province: { code: string; name: string }; commune: { code: string; name: string } };
type Existing = { unit_name: string; temple_name: string; temple_address: string };

const H = (name: string, value: string) => <input type="hidden" name={name} value={value} />;

/** Every field of the pages other than the one shown, so each page posts the whole form. */
function Carry(p: { f: Form; skip: Step }) {
  const { f, skip } = p;
  return (
    <>
      {H("commune", f.commune)}
      {skip !== "info" && (
        <>
          {H("name", f.name)}
          {H("templeName", f.templeName)}
          {H("address", f.address)}
        </>
      )}
      {skip !== "doan" &&
        f.rows.map((r, i) => (
          <>
            {H(`troop_name_${i}`, r.name)}
            {H(`troop_branch_${i}`, r.branch)}
            {H(`troop_gender_${i}`, r.gender)}
            {r.remove && H(`troop_remove_${i}`, "on")}
          </>
        ))}
      {skip !== "ban" && (
        <>
          {H("fullName", f.fullName)}
          {H("dharmaName", f.dharmaName)}
          {f.positions.map((k) => H("positions", k))}
          {H("rank", f.rank)}
          {H("rankTroop", f.rankTroop)}
        </>
      )}
      {skip !== "xacnhan" && f.terms && H("terms", "on")}
    </>
  );
}

const Err = (p: { children?: unknown }) =>
  p.children ? (
    <p role="alert" class="mt-1 text-base text-red-700">
      {p.children as never}
    </p>
  ) : null;

// A text button at the end of a row ("Sửa", "Hoàn lại"): 48px tall, no underline.
const rowBtn =
  "inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl px-3 text-base font-semibold text-brand-700 hover:bg-brand-50";

/** A labelled select (the label stays visible; it is not the placeholder). */
const Sel = (p: {
  id: string;
  label: string;
  name: string;
  value: string;
  options: Record<string, string>;
  blank: string;
  error?: string;
}) => (
  <div class="min-w-0 flex-1">
    <label for={p.id} class="mt-4 block font-semibold">
      {p.label}
    </label>
    <select
      id={p.id}
      name={p.name}
      class={`${input} ${p.error ? "border-2 border-red-600" : ""}`}
      aria-invalid={p.error ? "true" : undefined}
    >
      <option value="" selected={p.value === ""}>
        {p.blank}
      </option>
      {Object.entries(p.options).map(([k, label]) => (
        <option value={k} selected={p.value === k}>
          {label}
        </option>
      ))}
    </select>
    <Err>{p.error}</Err>
  </div>
);

/** The three fields of one Đoàn; each error sits under its own field. */
function TroopFields(p: { i: number; r: Row; e: Errors }) {
  const { i, r, e } = p;
  return (
    <>
      <div class="mt-2">
        <label for={`troop_name_${i}`} class="block font-semibold">
          Tên Đoàn
        </label>
        <input
          id={`troop_name_${i}`}
          name={`troop_name_${i}`}
          value={r.name}
          maxlength={100}
          class={`${input} ${e[`troop_name_${i}`] ? "border-2 border-red-600" : ""}`}
          aria-invalid={e[`troop_name_${i}`] ? "true" : undefined}
        />
        <Err>{e[`troop_name_${i}`]}</Err>
      </div>
      <div class="flex flex-col gap-x-3 sm:flex-row">
        <Sel
          id={`troop_branch_${i}`}
          label="Ngành"
          name={`troop_branch_${i}`}
          value={r.branch}
          options={BRANCH_LABEL}
          blank="Chọn ngành"
          error={e[`troop_branch_${i}`]}
        />
        <Sel
          id={`troop_gender_${i}`}
          label="Giới tính"
          name={`troop_gender_${i}`}
          value={r.gender}
          options={GENDER_LABEL}
          blank="Chọn giới tính"
          error={e[`troop_gender_${i}`]}
        />
      </div>
    </>
  );
}

const troopErr = (e: Errors, i: number) =>
  Boolean(e[`troop_name_${i}`] || e[`troop_branch_${i}`] || e[`troop_gender_${i}`]);

const UNITS_SHOWN = 3;

function ExistingUnits(p: { units: Existing[] }) {
  const row = (u: Existing) => (
    <li class="border-t border-brand-100 py-3 first:border-t-0">
      <span class="font-semibold">{u.unit_name}</span>
      <span class="block text-stone-600">
        {u.temple_name}, {u.temple_address}
      </span>
    </li>
  );
  const rest = p.units.slice(UNITS_SHOWN);
  return (
    <section class={`${card} mt-4 bg-brand-50`}>
      <p class="font-semibold">
        Đơn vị của bạn đã có? Xin link từ Huynh trưởng của đơn vị thay vì tạo mới.
      </p>
      <ul class="mt-2 text-base">{p.units.slice(0, UNITS_SHOWN).map(row)}</ul>
      {rest.length > 0 && (
        <details>
          <summary class={`${linkBtn} -ml-3 cursor-pointer list-none`}>
            Xem thêm {rest.length} đơn vị
          </summary>
          <ul class="text-base">{rest.map(row)}</ul>
        </details>
      )}
    </section>
  );
}

/** The Đoàn page: one compact row per Đoàn, "Sửa" opens it in place (no JavaScript). */
function Troops(p: { f: Form; e: Errors }) {
  const { f, e } = p;
  const slot = (i: number) => {
    const r = f.rows[i] as Row;
    return !r.name && !r.branch && !r.gender && !r.remove && !troopErr(e, i);
  };
  // The six defaults, then added Đoàn that have something in them, then the empty rows
  // behind "+ Thêm Đoàn" (one visible at a time).
  const shown = f.rows.flatMap((_, i) => (i < DEFAULT_TROOPS.length || !slot(i) ? [i] : []));
  const empty = f.rows.flatMap((_, i) => (i >= DEFAULT_TROOPS.length && slot(i) ? [i] : []));
  return (
    <>
      <p class="mt-2 text-base text-stone-600">
        Đơn vị bắt đầu với các Đoàn này. Sau này vẫn thêm, đổi tên, xóa được.
      </p>
      {shown.map((i) => {
        const r = f.rows[i] as Row;
        const label = clean(r.name) || "Đoàn mới";
        const at = `/tao-don-vi#troop-${i}`;
        if (r.remove)
          return (
            <div
              id={`troop-${i}`}
              class="mt-3 flex min-h-14 items-center gap-2 rounded-2xl border border-stone-200 bg-stone-50 py-1 pl-4 pr-2 text-stone-500"
            >
              {H(`troop_name_${i}`, r.name)}
              {H(`troop_branch_${i}`, r.branch)}
              {H(`troop_gender_${i}`, r.gender)}
              {H(`troop_remove_${i}`, "on")}
              <s class="min-w-0 flex-1 break-words">{label}</s>
              <button type="submit" name="go" value={`restore_${i}`} formaction={at} class={rowBtn}>
                Hoàn lại
              </button>
            </div>
          );
        const bad = troopErr(e, i);
        return (
          <details
            id={`troop-${i}`}
            open={bad}
            class={`group mt-3 rounded-2xl border bg-white px-4 py-1 ${bad ? "border-2 border-red-600" : "border-stone-200"}`}
          >
            <summary class="flex min-h-14 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
              <span class="min-w-0 flex-1 break-words font-semibold group-open:hidden">
                {label}
              </span>
              {r.branch in BRANCH_LABEL && r.gender in GENDER_LABEL && (
                <span class="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 text-base text-stone-700 group-open:hidden">
                  {BRANCH_LABEL[r.branch as keyof typeof BRANCH_LABEL]} ·{" "}
                  {GENDER_LABEL[r.gender as keyof typeof GENDER_LABEL]}
                </span>
              )}
              <span class="inline-flex min-h-12 shrink-0 items-center px-3 font-semibold text-brand-700 group-open:hidden">
                Sửa
              </span>
              <span class="hidden min-h-12 flex-1 items-center justify-end px-3 font-semibold text-brand-700 group-open:inline-flex">
                Xong
              </span>
            </summary>
            <div class="pb-2">
              <TroopFields i={i} r={r} e={e} />
              <button
                type="submit"
                name="go"
                value={`remove_${i}`}
                formaction={at}
                class="mt-2 inline-flex min-h-12 items-center rounded-xl px-3 -ml-3 text-base font-semibold text-red-700 hover:bg-red-50"
              >
                Bỏ Đoàn này
              </button>
            </div>
          </details>
        );
      })}
      <Err>{e.troops}</Err>
      {empty.map((i) => (
        <details class="add group mt-3 rounded-2xl border border-dashed border-stone-300 px-4 py-1">
          <summary class="flex min-h-12 cursor-pointer list-none items-center font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
            + Thêm Đoàn
          </summary>
          <div class="pb-2">
            <TroopFields i={i} r={f.rows[i] as Row} e={e} />
          </div>
        </details>
      ))}
    </>
  );
}

function Confirm(p: { place: Place; f: Form }) {
  const { f, place } = p;
  const kept = keptTroops(f);
  const rank = RANKS.find((r) => r === f.rank);
  const rankTroop = kept.find((t) => String(t.i) === f.rankTroop)?.name;
  const marks = [
    ...THUONG_VU.filter((k) => f.positions.includes(k)).map((k) => POSITION_LABEL[k]),
    ...(rank
      ? [rank === TRAINEE || !rankTroop ? RANK_LABEL[rank] : `${RANK_LABEL[rank]} ${rankTroop}`]
      : []),
  ];
  const group = (title: string, go: Step, body: unknown) => (
    <div class="flex items-start gap-2 border-t border-stone-100 py-3 pl-4 pr-2 first:border-t-0">
      <div class="min-w-0 flex-1">
        <dt class="text-sm text-stone-500">{title}</dt>
        {body as never}
      </div>
      <button type="submit" name="go" value={go} class={rowBtn}>
        Sửa
      </button>
    </div>
  );
  return (
    <dl class={`${card} mt-4 !p-0 text-base`}>
      {group(
        "Đơn vị",
        "info",
        <>
          <dd class="font-semibold">{clean(f.name)}</dd>
          <dd class="text-stone-600">{clean(f.templeName)}</dd>
          <dd class="text-stone-600">
            {clean(f.address)}, {place.commune.name}, {place.province.name}
          </dd>
        </>,
      )}
      {group("Các Đoàn", "doan", <dd>{kept.map((t) => t.name).join(", ")}</dd>)}
      {group(
        "Bạn",
        "ban",
        <>
          <dd>
            {clean(f.fullName)}, pháp danh {clean(f.dharmaName)}
          </dd>
          {marks.length > 0 && (
            <dd class="mt-1 flex flex-wrap gap-2">
              {marks.map((m) => (
                <span class={lozenge}>{m}</span>
              ))}
            </dd>
          )}
        </>,
      )}
    </dl>
  );
}

function Wizard(p: { place: Place; step: Step; form: Form; errors: Errors }) {
  const { form: f, errors: e, step } = p;
  const kept = keptTroops(f);
  const showTroopPick = f.rank === "troop_leader" || f.rank === "assistant_troop_leader";
  return (
    <Layout title="Tạo đơn vị mới" loggedIn>
      <PageTitle>{STEP_TITLE[step]}</PageTitle>
      {step === "info" && (
        <p class="mt-2 text-stone-600">
          {p.place.commune.name}, {p.place.province.name}
        </p>
      )}
      {/* The primary button comes first in the markup (laid out last) so Enter submits "next",
          not "Sửa", "Bỏ Đoàn này" or "back". */}
      <form method="post" action="/tao-don-vi" class="flex flex-col" novalidate>
        <input type="hidden" name="step" value={step} />
        <Carry f={f} skip={step} />

        <div class="order-last mt-8 flex flex-col gap-3 md:flex-row-reverse md:justify-between">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            {step === "xacnhan" ? "Tạo đơn vị" : "Tiếp tục"}
          </button>
          {step === "info" ? (
            <a
              class={`${btnSecondary} w-full md:w-auto`}
              href={`/tao-don-vi?tinh=${p.place.province.code}&xa=${p.place.commune.code}`}
            >
              Quay lại
            </a>
          ) : (
            <button type="submit" name="go" value="back" class={`${btnSecondary} w-full md:w-auto`}>
              Quay lại
            </button>
          )}
        </div>

        {step === "info" && (
          <>
            <Field id="name" label="Tên đơn vị" hint="Ví dụ: GĐPT Chánh Pháp" error={e.name}>
              <input class={input} name="name" id="name" value={f.name} maxlength={200} />
            </Field>
            <Field
              id="templeName"
              label="Tên tự viện"
              hint="Ví dụ: Chùa Quán Sứ"
              error={e.templeName}
            >
              <input
                class={input}
                name="templeName"
                id="templeName"
                value={f.templeName}
                maxlength={200}
              />
            </Field>
            <Field id="address" label="Địa chỉ tự viện" hint="Số nhà, tên đường" error={e.address}>
              <input class={input} name="address" id="address" value={f.address} maxlength={300} />
            </Field>
          </>
        )}

        {step === "doan" && <Troops f={f} e={e} />}

        {step === "ban" && (
          <>
            <p class="mt-2 text-base text-stone-600">
              Bạn là Huynh trưởng đầu tiên và là Quản trị viên của đơn vị.
            </p>
            <Field id="fullName" label="Họ và tên" error={e.fullName}>
              <input
                class={input}
                name="fullName"
                id="fullName"
                value={f.fullName}
                maxlength={200}
              />
            </Field>
            <Field id="dharmaName" label="Pháp danh" error={e.dharmaName}>
              <input
                class={input}
                name="dharmaName"
                id="dharmaName"
                value={f.dharmaName}
                maxlength={200}
              />
            </Field>
            <fieldset class="mt-6">
              <legend class="font-semibold">
                Thường vụ <span class="font-normal text-stone-500">(chọn nếu có)</span>
              </legend>
              {THUONG_VU.map((k) => (
                <label class="flex min-h-12 items-center gap-3 text-base">
                  <input
                    type="checkbox"
                    name="positions"
                    value={k}
                    checked={f.positions.includes(k)}
                    class="size-6"
                  />
                  {POSITION_LABEL[k]}
                </label>
              ))}
            </fieldset>
            <div class="rank-group">
              <div class="mt-6">
                <label for="rank" class="block font-semibold">
                  Chức vụ ở Đoàn
                </label>
                <select name="rank" id="rank" class={input}>
                  <option value="" selected={f.rank === ""}>
                    Không có
                  </option>
                  {RANKS.map((k) => (
                    <option value={k} selected={f.rank === k}>
                      {RANK_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div class={showTroopPick ? "" : "rank-troop"}>
                <Field id="rankTroop" label="Đoàn nào?" error={e.rankTroop}>
                  <select name="rankTroop" id="rankTroop" class={input}>
                    <option value="" selected={f.rankTroop === ""}>
                      Chọn Đoàn
                    </option>
                    {kept.map((t) => (
                      <option value={String(t.i)} selected={f.rankTroop === String(t.i)}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
          </>
        )}

        {step === "xacnhan" && (
          <>
            <Confirm place={p.place} f={f} />
            <label class="mt-6 flex min-h-12 items-start gap-3 text-base">
              <input type="checkbox" name="terms" checked={f.terms} class="mt-1 size-6 shrink-0" />
              <span>
                Tôi đồng ý{" "}
                <a
                  class="-my-3.5 inline-block py-3.5 font-semibold text-brand-700 underline"
                  href="/dieu-khoan"
                  target="_blank"
                  rel="noopener"
                >
                  điều khoản dữ liệu
                </a>{" "}
                và thay mặt đơn vị chịu trách nhiệm về dữ liệu nhập vào.
              </span>
            </label>
            <Err>{e.terms}</Err>
          </>
        )}
      </form>
    </Layout>
  );
}

function PickPlace(p: {
  provinces: { code: string; name: string }[];
  province?: { code: string; name: string };
  communes?: { code: string; name: string }[];
  commune?: { code: string; name: string };
  existing?: Existing[];
}) {
  // One page (gh #112): choosing a tỉnh reloads this page with the phường/xã list below it;
  // choosing a phường/xã goes on. The button is the fallback when scripts are off.
  return (
    <Layout title="Tạo đơn vị mới" loggedIn>
      <PageTitle>Đơn vị ở đâu?</PageTitle>
      <form method="get" action="/tao-don-vi" class="mt-2">
        <label class="mt-4 block font-semibold">
          Tỉnh / thành phố
          <select
            name="tinh"
            class={input}
            onchange="if(this.form.xa)this.form.xa.value='';this.form.submit()"
          >
            <option value="">Chọn tỉnh/thành phố</option>
            {p.provinces.map((x) => (
              <option value={x.code} selected={x.code === p.province?.code}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {p.province && (
          <label class="mt-4 block font-semibold">
            Phường / xã
            <select name="xa" class={input} onchange="if(this.value)this.form.submit()">
              <option value="">Chọn phường/xã</option>
              {p.communes?.map((c) => (
                <option value={c.code} selected={c.code === p.commune?.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {/* Choosing moves on by itself; the button is only for browsers without scripts. */}
        {!p.commune && (
          <noscript>
            <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
              Tiếp tục
            </button>
          </noscript>
        )}
      </form>
      {p.commune && (
        <>
          {p.existing && p.existing.length > 0 && <ExistingUnits units={p.existing} />}
          {p.existing?.length === 0 && (
            <p class="mt-6 text-stone-600">Chưa có đơn vị nào ở {p.commune.name}.</p>
          )}
          <a
            href={`/tao-don-vi?tinh=${p.province?.code}&xa=${p.commune.code}&moi=1`}
            class={`${btnPrimary} mt-6 w-full md:mr-3 md:w-auto`}
          >
            Tạo đơn vị mới
          </a>
        </>
      )}
      <a href="/don-vi-cua-toi" class={`${btnSecondary} mt-3 w-full md:mt-6 md:w-auto`}>
        Quay lại
      </a>
    </Layout>
  );
}

export const createUnitRoutes = new Hono<AppEnv>();
createUnitRoutes.use("/tao-don-vi", requireLogin);

async function placeOf(url: string, code: string): Promise<Place | undefined> {
  return withDb(url, async (db) => {
    const row = (
      await db
        .select({ cc: commune.code, cn: commune.name, pc: province.code, pn: province.name })
        .from(commune)
        .innerJoin(province, eq(province.code, commune.provinceCode))
        .where(eq(commune.code, code))
    )[0];
    return (
      row && { province: { code: row.pc, name: row.pn }, commune: { code: row.cc, name: row.cn } }
    );
  });
}

async function existingIn(url: string, code: string): Promise<Existing[]> {
  return withDb(
    url,
    async (db) =>
      (
        await db.execute(
          sql`select unit_name, temple_name, temple_address from units_in_commune(${code})`,
        )
      ).rows as Existing[],
  );
}

createUnitRoutes.get("/tao-don-vi", async (c) => {
  const url = c.var.env.DATABASE_URL;
  const q = c.req.query();
  const code = q.xa ?? "";
  const place = code ? await placeOf(url, code) : undefined;
  const valid = place && place.province.code === q.tinh ? place : undefined;
  // Step 2: the unit's details, after "Tạo đơn vị mới".
  if (valid && q.moi)
    return c.html(<Wizard place={valid} step="info" form={blankForm(code)} errors={{}} />);
  return withDb(url, async (db) => {
    const provinces = await db.select().from(province).orderBy(province.name);
    const chosen = provinces.find((p) => p.code === q.tinh);
    const communes = chosen
      ? await db
          .select({ code: commune.code, name: commune.name })
          .from(commune)
          .where(eq(commune.provinceCode, chosen.code))
          .orderBy(commune.name)
      : undefined;
    return c.html(
      <PickPlace
        provinces={provinces}
        province={chosen}
        communes={communes}
        commune={valid?.commune}
        existing={valid ? await existingIn(url, code) : undefined}
      />,
    );
  });
});

// Every page of the flow posts the whole form (see `Carry`); nothing is kept on the server
// until the last page creates the unit.
createUnitRoutes.post("/tao-don-vi", async (c) => {
  const url = c.var.env.DATABASE_URL;
  const email = c.var.email as string;
  const body = await c.req.parseBody({ all: true });
  const form = readForm(body);
  const place = await placeOf(url, form.commune);
  if (!place) return c.redirect("/tao-don-vi"); // forged or stale commune: start over
  const step = STEPS.find((s) => s === str(body.step)) ?? "info";
  const show = async (s: Step, errors: Errors = {}) =>
    c.html(
      <Wizard place={place} step={s} form={form} errors={errors} />,
      Object.keys(errors).length > 0 ? 400 : 200,
    );
  const at = STEPS.indexOf(step);
  const go = str(body.go);
  if (go === "back") return show(STEPS[Math.max(0, at - 1)] ?? "info");
  const jump = STEPS.find((s) => s === go); // "Sửa" on the confirm page
  if (jump) return show(jump);
  const toggle = /^(remove|restore)_(\d+)$/.exec(go); // "Bỏ Đoàn này" / "Hoàn lại"
  const row = toggle ? form.rows[Number(toggle[2])] : undefined;
  if (toggle && row) {
    row.remove = toggle[1] === "remove";
    return show("doan");
  }

  const { errors, valid } = validate(form);
  const onStep = (s: Step) =>
    Object.fromEntries(Object.entries(errors).filter(([k]) => stepOfError(k) === s));
  if (Object.keys(onStep(step)).length > 0) return show(step, onStep(step));
  if (step !== "xacnhan") return show(STEPS[at + 1] ?? "xacnhan");
  if (!valid) {
    // Only with a forged post: an earlier page is wrong.
    const first = STEPS.find((s) => Object.keys(onStep(s)).length > 0) ?? "info";
    return show(first, onStep(first));
  }
  try {
    const id = await createUnit(url, email, form.commune, valid);
    return c.redirect(`/don-vi/${id}/`, 303);
  } catch (err) {
    if (err instanceof DuplicateTroop)
      return show("doan", { troops: "Có hai Đoàn trùng tên. Hãy đổi tên một Đoàn." });
    throw err;
  }
});
