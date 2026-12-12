import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { KIND_LABEL } from "./activity-rules";
import { kindLabel } from "./asset-rules";
import { GENDER_LABEL } from "./create-unit";
import type { Tx } from "./db/client";
import {
  account,
  activity,
  activityAttendee,
  asset,
  commune,
  headcount,
  member,
  province,
  rollCall,
  squad,
  troop,
  unit,
} from "./db/schema";
import { managersOnly } from "./invite";
import { btnPrimary, btnSecondary, Layout, notice, PageTitle } from "./layout";
import { leaderRoles, roleData } from "./leaders";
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
  levelLabel,
  levelOnCol,
} from "./levels";
import { compareNames, STATUS_LABEL, todayVN } from "./member-rules";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";
import { introOf } from "./unit-home-rules";
import type { Cell } from "./xlsx";
import { type Sheet, textRow, writeWorkbook } from "./xlsx-write";

// "Xuất dữ liệu đơn vị" (spec 006, plan 006): the whole unit as one `.xlsx`, one sheet per table.
// Managers only. Every read goes through the request's transaction, so row-level security keeps
// it to this unit (ADR 0006). The file is personal data: built per request, never stored, logged
// or cached. Not exported: login sessions, the join link, allowed emails, join requests, the
// terms record (PO, 10/12/2026).

export const exportRoutes = new Hono<UnitEnv>();
exportRoutes.use("/don-vi/:unit/xuat-du-lieu", managersOnly);
exportRoutes.use("/don-vi/:unit/xuat-du-lieu/*", managersOnly);

type Row = (Cell | undefined)[];
const text = (v: string | null | undefined): Cell | undefined => (v ? { t: "text", v } : undefined);
const num = (v: number | null | undefined): Cell | undefined =>
  v === null || v === undefined ? undefined : { t: "number", v };
const day = (v: string | null | undefined): Cell | undefined => (v ? { t: "date", v } : undefined);
const yesNo = (v: boolean): Cell => ({ t: "text", v: v ? "Có" : "Không" });
/** A timestamp as its date in Việt Nam. */
const dayOf = (d: Date) => day(todayVN(d));
const list = (v: string[]) => text(v.join(", "));

const collator = new Intl.Collator("vi");

type Person = typeof member.$inferSelect;

// Spec 009: personal data of the đoàn phả page, the same columns for both kinds of member.
const PERSONAL_HEADER = [
  "Ngày phát nguyện",
  "Ngày Quy y",
  "Số danh bộ Gia đình",
  "Số danh bộ BHD",
  "Nơi sinh",
  "Địa chỉ",
  "Bổn sư truyền giới",
];
const personalCells = (m: Person): Row => [
  day(m.vowOn),
  day(m.refugeOn),
  text(m.familyRegisterNo),
  text(m.bhdRegisterNo),
  text(m.birthPlace),
  text(m.address),
  text(m.ordinationMaster),
];

// Bậc and trại of the Đoàn sinh years (a Huynh trưởng fills the same columns): date, exam date or
// result, decision number.
const HISTORY_HEADER = [
  ...LEVELS.flatMap((l) => [
    `Ngày lên ${l.label}`,
    `Ngày thi ${l.label}`,
    `Số quyết định ${l.label}`,
  ]),
  ...CAMPS.flatMap((k) => [`Ngày trúng cách trại ${k.label}`, `Số quyết định trại ${k.label}`]),
];
const historyCells = (m: Person): Row => [
  ...LEVELS.flatMap((l) => [
    day(m[levelOnCol(l.code)]),
    day(m[levelExamCol(l.code)]),
    text(m[levelDecisionCol(l.code)]),
  ]),
  ...CAMPS.flatMap((k) => [day(m[campOnCol(k.code)]), text(m[campDecisionCol(k.code)])]),
];

async function unitSheet(tx: Tx): Promise<Sheet> {
  const rows = await tx
    .select({
      id: unit.id,
      name: unit.name,
      commune: commune.name,
      province: province.name,
      templeName: unit.templeName,
      templeAddress: unit.templeAddress,
      intro: unit.intro,
      createdAt: unit.createdAt,
    })
    .from(unit)
    .innerJoin(commune, eq(commune.code, unit.commune))
    .innerJoin(province, eq(province.code, commune.provinceCode));
  return {
    name: "Đơn vị",
    rows: [
      textRow([
        "Mã",
        "Tên đơn vị",
        "Phường/xã",
        "Tỉnh/thành",
        "Tên chùa",
        "Địa chỉ chùa",
        "Giới thiệu đơn vị",
        "Ngày tạo",
      ]),
      ...rows.map((u) => [
        num(u.id),
        text(u.name),
        text(u.commune),
        text(u.province),
        text(u.templeName),
        text(u.templeAddress),
        text(introOf(u.intro)),
        dayOf(u.createdAt),
      ]),
    ],
  };
}

async function doanSinhSheet(tx: Tx): Promise<Sheet> {
  const troops = await tx.select().from(troop);
  const troopName = new Map(troops.map((t) => [t.id, t.name]));
  const squads = new Map((await tx.select().from(squad)).map((s) => [s.id, s]));
  const people = await tx.select().from(member).where(eq(member.kind, "doan_sinh"));
  // Like the screens: by Đoàn, then by name.
  people.sort(
    (a, b) =>
      collator.compare(troopName.get(a.troopId ?? 0) ?? "", troopName.get(b.troopId ?? 0) ?? "") ||
      compareNames(a.fullName, b.fullName),
  );
  const header = [
    "Mã",
    "Họ tên",
    "Pháp danh",
    "Ngày sinh",
    "Giới tính",
    "Tình trạng",
    "Ngày vào GĐPT",
    ...PERSONAL_HEADER,
    "Tên cha",
    "Tên mẹ",
    "Đoàn",
    "Đội/Chúng/Đàn",
    "Vai trò trong Đội",
    "Bậc hiện tại",
    ...HISTORY_HEADER,
    "Tên phụ huynh",
    "Số điện thoại phụ huynh",
    "Ngày thêm",
  ];
  const rows = people.map((m): Row => {
    const g = m.squadId ? squads.get(m.squadId) : undefined;
    const role =
      g && m.squadRole
        ? `${SQUAD_LABEL[g.kind]} ${m.squadRole === "leader" ? "trưởng" : "phó"}`
        : undefined;
    return [
      num(m.id),
      text(m.fullName),
      text(m.dharmaName),
      day(m.birthDate),
      text(m.gender ? GENDER_LABEL[m.gender] : undefined),
      text(STATUS_LABEL[m.status]),
      day(m.joinedOn),
      ...personalCells(m),
      text(m.fatherName),
      text(m.motherName),
      text(m.troopId ? troopName.get(m.troopId) : undefined),
      text(g ? `${SQUAD_LABEL[g.kind]} ${g.name}` : undefined),
      text(role),
      text(m.currentLevel ? levelLabel(m.currentLevel) : undefined),
      ...historyCells(m),
      text(m.guardianName),
      text(m.guardianPhone), // text: keeps the leading 0
      dayOf(m.createdAt),
    ];
  });
  return { name: "Đoàn sinh", rows: [textRow(header), ...rows] };
}

async function leaderSheet(tx: Tx): Promise<Sheet> {
  const people = (
    await tx
      .select({ m: member, email: account.email, isAdmin: account.isAdmin })
      .from(member)
      .leftJoin(account, eq(account.memberId, member.id))
      .where(eq(member.kind, "huynh_truong"))
  ).map(({ m, email, isAdmin }) => ({ ...m, email, isAdmin }));
  people.sort((a, b) => compareNames(a.fullName, b.fullName));
  const roles = await roleData(tx);
  return {
    name: "Huynh trưởng",
    rows: [
      textRow([
        "Mã",
        "Họ tên",
        "Pháp danh",
        "Ngày sinh",
        "Ngày vào GĐPT",
        ...PERSONAL_HEADER,
        "Tình trạng",
        "Email đăng nhập",
        "Quản trị viên",
        "Chức vụ",
        "Phụ trách Đoàn",
        ...LEADER_LEVELS.flatMap((l) => [`Ngày ${l.label}`, `Số quyết định ${l.label}`]),
        ...LEADER_CAMPS.flatMap((k) => [`Ngày trại ${k.label}`, `Số quyết định trại ${k.label}`]),
        ...HISTORY_HEADER.map((h) => `Đoàn sinh: ${h}`),
        "Ngày thêm",
      ]),
      ...people.map((l): Row => {
        const r = leaderRoles(roles, l.id);
        return [
          num(l.id),
          text(l.fullName),
          text(l.dharmaName),
          day(l.birthDate),
          day(l.joinedOn),
          ...personalCells(l),
          text(STATUS_LABEL[l.status]),
          text(l.email),
          yesNo(!!l.isAdmin),
          list(r.positions),
          list(r.inCharge),
          ...LEADER_LEVELS.flatMap((v) => [
            day(l[leaderLevelOnCol(v.code)]),
            text(l[leaderLevelDecisionCol(v.code)]),
          ]),
          ...LEADER_CAMPS.flatMap((k) => [
            day(l[leaderCampOnCol(k.code)]),
            text(l[leaderCampDecisionCol(k.code)]),
          ]),
          ...historyCells(l),
          dayOf(l.createdAt),
        ];
      }),
    ],
  };
}

// Spec 007: sĩ số gia đình, one row per Đoàn per week plus the Ban Thường vụ row; oldest first.
// A row is known by its date and Đoàn ("Mã Đoàn"): a save rewrites the week's rows, so their own ids
// are not kept between saves and are not exported.
async function headcountSheet(tx: Tx): Promise<Sheet> {
  const rows = await tx
    .select({
      on: headcount.meetingOn,
      troopId: headcount.troopId,
      troop: troop.name,
      enrolled: headcount.enrolled,
      old: headcount.returningPresent,
      new: headcount.newPresent,
      leaders: headcount.huynhTruongPresent,
      by: member.fullName,
      at: headcount.savedAt,
    })
    .from(headcount)
    .leftJoin(troop, eq(troop.id, headcount.troopId))
    .leftJoin(member, eq(member.id, headcount.savedBy));
  rows.sort(
    (a, b) =>
      a.on.localeCompare(b.on) ||
      Number(a.troop === null) - Number(b.troop === null) ||
      collator.compare(a.troop ?? "", b.troop ?? ""),
  );
  return {
    name: "Sĩ số",
    rows: [
      textRow([
        "Ngày sinh hoạt",
        "Mã Đoàn",
        "Đoàn",
        "Sĩ số",
        "Đoàn sinh cũ",
        "Đoàn sinh mới",
        "Huynh trưởng hiện diện",
        "Hiện diện",
        "Người lưu",
        "Ngày lưu",
      ]),
      ...rows.map(
        (r): Row => [
          day(r.on),
          num(r.troopId),
          text(r.troop ?? "Ban Thường vụ"),
          num(r.enrolled),
          num(r.old),
          num(r.new),
          num(r.leaders),
          num((r.old ?? 0) + (r.new ?? 0) + r.leaders),
          text(r.by ?? "Huynh trưởng đã bị xóa"),
          dayOf(r.at),
        ],
      ),
    ],
  };
}

// Spec 011: khí mãnh, one row per asset: name, Thuộc về, Loại, Số lượng, Vị trí, Ghi chú.
async function assetSheet(tx: Tx): Promise<Sheet> {
  const rows = await tx
    .select({
      name: asset.name,
      troop: troop.name,
      kind: asset.kind,
      quantity: asset.quantity,
      location: asset.location,
      note: asset.note,
    })
    .from(asset)
    .leftJoin(troop, eq(troop.id, asset.troopId));
  rows.sort(
    (a, b) =>
      Number(a.troop !== null) - Number(b.troop !== null) ||
      collator.compare(a.troop ?? "", b.troop ?? "") ||
      collator.compare(a.name, b.name),
  );
  return {
    name: "Khí mãnh",
    rows: [
      textRow(["Tên", "Thuộc về", "Loại", "Số lượng", "Vị trí", "Ghi chú"]),
      ...rows.map(
        (r): Row => [
          text(r.name),
          text(r.troop ?? "Cả đơn vị"),
          text(kindLabel(r.kind)),
          num(r.quantity),
          text(r.location ?? ""),
          text(r.note ?? ""),
        ],
      ),
    ],
  };
}

const ROLL_LABEL = { present: "Có mặt", excused: "Vắng có phép", unexcused: "Vắng không phép" };

// Spec 007 part 2: điểm danh, one row per person in each Đoàn's record; oldest first. "Mã" is the
// person's Mã in the Đoàn sinh and Huynh trưởng sheets.
async function rollCallSheet(tx: Tx): Promise<Sheet> {
  const rows = await tx
    .select({
      on: rollCall.meetingOn,
      troop: troop.name,
      id: member.id,
      name: member.fullName,
      kind: member.kind,
      status: rollCall.status,
    })
    .from(rollCall)
    .innerJoin(troop, eq(troop.id, rollCall.troopId))
    .innerJoin(member, eq(member.id, rollCall.memberId));
  rows.sort(
    (a, b) =>
      a.on.localeCompare(b.on) ||
      collator.compare(a.troop, b.troop) ||
      Number(a.kind === "doan_sinh") - Number(b.kind === "doan_sinh") ||
      collator.compare(a.name, b.name),
  );
  return {
    name: "Điểm danh",
    rows: [
      textRow(["Ngày sinh hoạt", "Đoàn", "Mã", "Họ tên", "Vai trò", "Trạng thái"]),
      ...rows.map(
        (r): Row => [
          day(r.on),
          text(r.troop),
          num(r.id),
          text(r.name),
          text(r.kind === "doan_sinh" ? "Đoàn sinh" : "Huynh trưởng"),
          text(ROLL_LABEL[r.status]),
        ],
      ),
    ],
  };
}

/** The unit's export workbook: sheets Đơn vị, Đoàn sinh, Huynh trưởng, Sĩ số, Điểm danh, Khí mãnh. */
// Spec 012: hoạt động, one row each, oldest first; and who attended, one row per person per
// activity. "Mã" is the person's Mã in the Đoàn sinh and Huynh trưởng sheets; "Đoàn" is the one at
// the time of saving (empty for Huynh trưởng and for a Đoàn since deleted).
async function activitySheets(tx: Tx): Promise<Sheet[]> {
  const acts = await tx.select().from(activity);
  acts.sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.id - b.id);
  const att = await tx
    .select({
      activityId: activityAttendee.activityId,
      id: member.id,
      name: member.fullName,
      kind: member.kind,
      troop: troop.name,
    })
    .from(activityAttendee)
    .innerJoin(member, eq(member.id, activityAttendee.memberId))
    .leftJoin(troop, eq(troop.id, activityAttendee.troopId));
  const byId = new Map(acts.map((a) => [a.id, a]));
  att.sort(
    (a, b) =>
      (byId.get(a.activityId)?.startsOn ?? "").localeCompare(
        byId.get(b.activityId)?.startsOn ?? "",
      ) ||
      a.activityId - b.activityId ||
      Number(a.kind === "doan_sinh") - Number(b.kind === "doan_sinh") ||
      collator.compare(a.troop ?? "", b.troop ?? "") ||
      collator.compare(a.name, b.name),
  );
  return [
    {
      name: "Hoạt động",
      rows: [
        textRow([
          "Tên",
          "Loại",
          "Ngày bắt đầu",
          "Ngày kết thúc",
          "Địa điểm",
          "Số khách",
          "Ghi chú",
        ]),
        ...acts.map(
          (a): Row => [
            text(a.name),
            text(KIND_LABEL[a.kind]),
            day(a.startsOn),
            day(a.endsOn),
            text(a.place),
            num(a.guests),
            text(a.note),
          ],
        ),
      ],
    },
    {
      name: "Tham dự hoạt động",
      rows: [
        textRow(["Hoạt động", "Ngày", "Mã", "Họ tên", "Vai trò", "Đoàn"]),
        ...att.map(
          (r): Row => [
            text(byId.get(r.activityId)?.name ?? ""),
            day(byId.get(r.activityId)?.startsOn),
            num(r.id),
            text(r.name),
            text(r.kind === "doan_sinh" ? "Đoàn sinh" : "Huynh trưởng"),
            text(r.troop),
          ],
        ),
      ],
    },
  ];
}

/** The unit's export workbook: sheets Đơn vị, Đoàn sinh, Huynh trưởng, Sĩ số, Điểm danh, Hoạt động, Tham dự hoạt động. */
export async function unitWorkbook(tx: Tx): Promise<Uint8Array> {
  return writeWorkbook([
    await unitSheet(tx),
    await doanSinhSheet(tx),
    await leaderSheet(tx),
    await headcountSheet(tx),
    await rollCallSheet(tx),
    await assetSheet(tx),
    ...(await activitySheets(tx)),
  ]);
}

/**
 * `<unit name>-<dd-mm-yyyy>.xlsx` in plain ASCII: "GĐPT Chánh Pháp" → "GDPT-Chanh-Phap". Chromium
 * names a file "download" when `filename*` holds non-ASCII letters (checked in e2e), and then does
 * not fall back to `filename`; an ASCII name works in every browser.
 */
export function exportFileName(unitName: string, today: string): string {
  const name = unitName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/Đ/g, "D")
    .replace(/đ/g, "d")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const date = today.split("-").reverse().join("-");
  return `${name || "du-lieu-don-vi"}-${date}.xlsx`;
}

// The warning before the download (PO, 10/12/2026: no list of sheets on the screen).
exportRoutes.get("/don-vi/:unit/xuat-du-lieu", (c) => {
  const u = c.var.unit;
  const home = `/don-vi/${u.unitId}`;
  // While the unit waits for deletion the managers' only other page is /xoa.
  const back = u.deleteRequestedAt ? `${home}/xoa` : `${home}/thong-tin`;
  return c.html(
    <Layout title="Xuất dữ liệu đơn vị" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xuất dữ liệu đơn vị</PageTitle>
      <p class="mt-3 text-lg text-stone-700 md:max-w-xl">
        Một tệp Excel, mở được bằng Excel hoặc Google Sheets.
      </p>
      <div class={`${notice} mt-5 md:max-w-xl`}>
        <p class="font-semibold">Tệp có dữ liệu cá nhân của các em</p>
        <p class="mt-1">
          Họ tên, ngày sinh, số điện thoại phụ huynh. Hãy giữ cẩn thận: chỉ gửi cho người cần, không
          đăng lên Zalo, Facebook hay chỗ đông người xem.
        </p>
      </div>
      <div class="mt-6 flex flex-col gap-3 md:flex-row">
        <a href={`${home}/xuat-du-lieu/tep`} class={`${btnPrimary} w-full md:w-auto`}>
          Tải tệp Excel
        </a>
        <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
          Quay lại
        </a>
      </div>
    </Layout>,
  );
});

exportRoutes.get("/don-vi/:unit/xuat-du-lieu/tep", async (c) => {
  const u = c.var.unit;
  const body = await unitWorkbook(u.tx);
  const file = exportFileName(u.unitName, todayVN());
  return c.body(body as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${file}"`,
    "Cache-Control": "no-store",
  });
});
