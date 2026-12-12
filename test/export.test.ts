import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { exportFileName } from "../src/export";
import type { Cell, Row } from "../src/xlsx";
import {
  APP_URL,
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";
import { readSheet, sheetNames } from "./xlsx-helpers";

// Spec 006 T3: the export file. Fake data only.

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner); // later files delete units directly; Đoàn sinh left here would block them
  await owner.end();
});

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = (path: string, cookie = "") => call(path, { headers: { cookie } });

let A: number;
let B: number;
let troopA: number;
let an: number;
let mgr: number;
const MGR = "manager@example.com"; // admin of A and B
const PLAIN = "plain@example.com"; // leader of A without a manager role

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "GĐPT Thử / A");
  B = await seedUnit(owner, "Đơn vị B");
  mgr = await seedLeader(owner, A, MGR, {
    name: "Lê Quản Lý",
    admin: true,
    positions: ["head_leader"],
  });
  await seedLeader(owner, B, MGR, { name: "Quản Lý Ở B", admin: true });
  await seedLeader(owner, A, PLAIN, { name: "Phạm Thường" });
  await seedLeader(owner, A, "gone@example.com", { name: "Võ Đã Nghỉ", status: "inactive" });
  troopA = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  const thieu = await seedTroop(owner, A, { name: "Thiếu Nam", branch: "thieu", gender: "nam" });
  const thieuNu = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, mgr, troopA],
  );
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3), ($1, $2, $4)`,
    [A, mgr, thieu, thieuNu],
  );
  const dan = await seedSquad(owner, A, troopA, "Bạch Mai", "dan");
  an = await seedDoanSinh(owner, A, troopA, {
    name: "Nguyễn Văn An",
    dharma: "Tâm Thiện",
    birth: "2016-03-04",
    squadId: dan,
    squadRole: "leader",
    joinedOn: "2020-09-01",
    vowOn: "2021-05-15",
    level: "canh_mem",
    guardianName: "Nguyễn Văn Ba",
    guardianPhone: "0901234567",
  });
  await owner.query(
    `update member set lv_mo_mat_on = '2020-09-01', lv_mo_mat_exam_on = '2021-08-01',
       lv_mo_mat_decision_no = '12/QĐ-GĐPT', camp_tuyet_son_decision_no = '5/QĐ-GĐPT',
       camp_tuyet_son_on = '2024-03-02',
       refuge_on = '2019-04-08', family_register_no = 'ĐS-001', bhd_register_no = '77',
       birth_place = 'Huế', address = '1 Lê Lợi, Huế', ordination_master = 'Thầy Thích A',
       father_name = 'Nguyễn Văn Ba', mother_name = 'Trần Thị Mẹ' where id = $1`,
    [an],
  );
  await owner.query(
    `update member set birth_date = '1990-02-03', joined_on = '2005-01-01', vow_on = '2008-05-05',
       refuge_on = '2000-04-08', family_register_no = 'HT-001', address = '2 Trần Phú',
       leader_lv_kien_on = '2015-06-01', leader_lv_kien_decision_no = '3/QĐ',
       leader_camp_loc_uyen_on = '2014-07-01', leader_camp_loc_uyen_decision_no = '9/QĐ',
       lv_hoa_on = '2008-01-01' where id = $1`,
    [mgr],
  );
  await seedDoanSinh(owner, A, thieu, {
    name: "Trần Thị Bình",
    gender: "nu",
    status: "inactive",
    level: "so_thien",
  });
  const troopB = await seedTroop(owner, B, { name: "Đoàn Của B" });
  await seedDoanSinh(owner, B, troopB, { name: "Người Ở B", guardianPhone: "0999888777" });
  // Not exported (PO): allowed emails, join requests, the join link, the terms record.
  await owner.query(
    `insert into allowed_email (unit_id, email) values ($1, 'allowed@example.com')`,
    [A],
  );
  await owner.query(
    `insert into join_request (unit_id, email, full_name) values ($1, 'asks@example.com', 'Người Xin Vào')`,
    [A],
  );
});

const download = async (cookie: string, unit = A) => {
  const res = await get(`/don-vi/${unit}/xuat-du-lieu/tep`, cookie);
  return { res, file: new Uint8Array(await res.arrayBuffer()) };
};

/** Rows as plain values (dates as `YYYY-MM-DD`), keyed by header, from row 2. */
function records(rows: Row[]): Record<string, Cell["v"] | undefined>[] {
  const head = rows[0]?.cells.map((c) => String(c?.v)) ?? [];
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r.cells[i]?.v])));
}
const cellsOf = (rows: Row[]) => rows.flatMap((r) => r.cells.filter((c): c is Cell => !!c));

describe("export file (spec 006)", () => {
  it("is an .xlsx attachment, not cached, with exactly sheets Đơn vị, Đoàn sinh, Huynh trưởng, Sĩ số, Điểm danh, Khí mãnh, Hoạt động, Tham dự hoạt động", async () => {
    const { res, file } = await download(await login(MGR));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="GDPT-Thu-A-\d{2}-\d{2}-\d{4}\.xlsx"$/,
    );
    expect(sheetNames(file)).toEqual([
      "Đơn vị",
      "Đoàn sinh",
      "Huynh trưởng",
      "Sĩ số",
      "Điểm danh",
      "Khí mãnh",
      "Hoạt động",
      "Tham dự hoạt động",
    ]);
  });

  it("Đơn vị sheet: Mã, names of the commune and province, temple, date created", async () => {
    const { file } = await download(await login(MGR));
    const [u] = records(await readSheet(file, 0));
    expect(u).toMatchObject({
      Mã: A,
      "Tên đơn vị": "GĐPT Thử / A",
      "Tên chùa": "Chùa Test",
      "Địa chỉ chùa": "1 Test",
      "Giới thiệu đơn vị": "Cùng nhau tu học, sinh hoạt và lớn lên dưới mái nhà áo lam.", // spec 015: the default while never set
    });
    expect(typeof u?.["Phường/xã"]).toBe("string");
    expect(typeof u?.["Tỉnh/thành"]).toBe("string");
    expect(u?.["Phường/xã"]).not.toBe("00004"); // a name, not the code
    expect(String(u?.["Ngày tạo"])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("Đoàn sinh row: Đoàn and Đội by name, labels as on screen, dates as dates, phone as text", async () => {
    const { file } = await download(await login(MGR));
    const rows = await readSheet(file, 1);
    expect(rows[0]?.cells).toHaveLength(65);
    const anRow = rows.find((r) => r.cells[0]?.v === an);
    expect(anRow?.cells[3]).toEqual({ t: "date", v: "2016-03-04" });
    expect(anRow?.cells.at(-2)).toEqual({ t: "text", v: "0901234567" });
    const rec = records(rows).find((r) => r.Mã === an);
    expect(rec).toMatchObject({
      "Họ tên": "Nguyễn Văn An",
      "Pháp danh": "Tâm Thiện",
      "Giới tính": "Nam",
      "Tình trạng": "Đang sinh hoạt",
      "Ngày vào GĐPT": "2020-09-01",
      "Ngày phát nguyện": "2021-05-15",
      "Ngày Quy y": "2019-04-08",
      "Số danh bộ Gia đình": "ĐS-001",
      "Số danh bộ BHD": "77",
      "Nơi sinh": "Huế",
      "Địa chỉ": "1 Lê Lợi, Huế",
      "Bổn sư truyền giới": "Thầy Thích A",
      "Tên cha": "Nguyễn Văn Ba",
      "Tên mẹ": "Trần Thị Mẹ",
      "Số quyết định Mở Mắt": "12/QĐ-GĐPT",
      "Số quyết định trại Tuyết Sơn": "5/QĐ-GĐPT",
      Đoàn: "Oanh Vũ Nam",
      "Đội/Chúng/Đàn": "Đàn Bạch Mai",
      "Vai trò trong Đội": "Đàn trưởng",
      "Bậc hiện tại": "Cánh Mềm",
      "Ngày lên Mở Mắt": "2020-09-01",
      "Ngày thi Mở Mắt": "2021-08-01",
      "Ngày lên Cánh Mềm": undefined,
      "Ngày trúng cách trại Tuyết Sơn": "2024-03-02",
      "Ngày trúng cách trại Anoma – Ni Liên": undefined,
      "Tên phụ huynh": "Nguyễn Văn Ba",
      "Số điện thoại phụ huynh": "0901234567",
    });
  });

  it("includes Đoàn sinh đã nghỉ and Huynh trưởng ngừng sinh hoạt; sorted by Đoàn then name", async () => {
    const { file } = await download(await login(MGR));
    const ds = records(await readSheet(file, 1));
    expect(ds.map((r) => [r.Đoàn, r["Họ tên"], r["Tình trạng"]])).toEqual([
      ["Oanh Vũ Nam", "Nguyễn Văn An", "Đang sinh hoạt"],
      ["Thiếu Nam", "Trần Thị Bình", "Đã nghỉ"],
    ]);
    const ht = records(await readSheet(file, 2));
    expect(ht.find((r) => r["Họ tên"] === "Võ Đã Nghỉ")?.["Tình trạng"]).toBe("Đã nghỉ");
  });

  it("Huynh trưởng: several chức vụ and Đoàn joined with commas in one row", async () => {
    const { file } = await download(await login(MGR));
    const ht = records(await readSheet(file, 2));
    expect(ht.find((r) => r.Mã === mgr)).toMatchObject({
      "Họ tên": "Lê Quản Lý",
      "Email đăng nhập": MGR,
      "Quản trị viên": "Có",
      "Chức vụ": "Liên Đoàn trưởng, Đoàn trưởng Oanh Vũ Nam",
      "Phụ trách Đoàn": "Oanh Vũ Nam, Thiếu Nam, Thiếu Nữ",
      "Ngày sinh": "1990-02-03",
      "Ngày vào GĐPT": "2005-01-01",
      "Ngày phát nguyện": "2008-05-05",
      "Ngày Quy y": "2000-04-08",
      "Số danh bộ Gia đình": "HT-001",
      "Địa chỉ": "2 Trần Phú",
      "Ngày Kiên": "2015-06-01",
      "Số quyết định Kiên": "3/QĐ",
      "Ngày trại Lộc Uyển": "2014-07-01",
      "Số quyết định trại Lộc Uyển": "9/QĐ",
      "Đoàn sinh: Ngày lên Hòa": "2008-01-01",
    });
    expect(ht.find((r) => r["Họ tên"] === "Phạm Thường")).toMatchObject({
      "Quản trị viên": "Không",
      "Chức vụ": undefined,
      "Phụ trách Đoàn": undefined,
    });
    const keys = Object.keys(ht[0] ?? {});
    expect(keys.slice(0, 4)).toEqual(["Mã", "Họ tên", "Pháp danh", "Ngày sinh"]);
    expect(keys.at(-1)).toBe("Ngày thêm");
    expect(keys).not.toContain("Giới tính");
  });

  it("Sĩ số sheet (spec 007): one row per Đoàn per week plus Ban Thường vụ, oldest week first", async () => {
    await owner.query(
      `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present, saved_by)
       values ($1, '2026-11-30', $2, '2026-12-06', 12, 9, 1, 2, $3),
              ($1, '2026-11-30', null, '2026-12-06', 4, null, null, 3, $3),
              ($1, '2026-11-23', $2, '2026-11-29', 12, 8, 0, 1, null)`,
      [A, troopA, mgr],
    );
    const { file } = await download(await login(MGR));
    const rows = records(await readSheet(file, 3));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      "Ngày sinh hoạt": "2026-11-29",
      "Mã Đoàn": troopA,
      Đoàn: "Oanh Vũ Nam",
      "Sĩ số": 12,
      "Đoàn sinh cũ": 8,
      "Đoàn sinh mới": 0,
      "Huynh trưởng hiện diện": 1,
      "Hiện diện": 9,
      "Người lưu": "Huynh trưởng đã bị xóa",
    });
    expect(rows[1]).toMatchObject({
      "Ngày sinh hoạt": "2026-12-06",
      "Hiện diện": 12,
      "Người lưu": "Lê Quản Lý",
    });
    expect(rows[2]).toMatchObject({
      "Mã Đoàn": undefined,
      Đoàn: "Ban Thường vụ",
      "Sĩ số": 4,
      "Đoàn sinh cũ": undefined,
      "Huynh trưởng hiện diện": 3,
      "Hiện diện": 3,
    });
    expect(String(rows[2]?.["Ngày lưu"])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("Khí mãnh sheet (spec 011): one row per asset, Cả đơn vị first, no row of another unit", async () => {
    await owner.query(
      `insert into asset (unit_id, troop_id, name, kind, quantity, location, note)
       values ($1, null, 'Trống lớn', 'ritual', 1, 'Kho sau chùa', null),
              ($1, $2, 'Lều', 'camp', 6, null, 'hỏng 1'),
              ($1, null, 'Chuông', 'ritual', 2, null, null)`,
      [A, troopA],
    );
    const rows = records(await readSheet((await download(await login(MGR))).file, 5));
    expect(Object.keys(rows[0] ?? {})).toEqual([
      "Tên",
      "Thuộc về",
      "Loại",
      "Số lượng",
      "Vị trí",
      "Ghi chú",
    ]);
    expect(rows.map((r) => [r.Tên, r["Thuộc về"], r.Loại, r["Số lượng"]])).toEqual([
      ["Chuông", "Cả đơn vị", "Nghi lễ", 2],
      ["Trống lớn", "Cả đơn vị", "Nghi lễ", 1],
      ["Lều", "Oanh Vũ Nam", "Trại và ngoài trời", 6],
    ]);
    expect(rows[1]).toMatchObject({ "Vị trí": "Kho sau chùa" });
    expect(rows[2]).toMatchObject({ "Ghi chú": "hỏng 1" });
  });

  it("Điểm danh sheet (spec 007): one row per person per record, oldest first, Mã like the other sheets", async () => {
    await owner.query(
      `insert into roll_call (unit_id, week_start, troop_id, meeting_on, member_id, status, saved_by)
       values ($1, '2026-11-30', $2, '2026-12-06', $3, 'unexcused', $4),
              ($1, '2026-11-30', $2, '2026-12-06', $4, 'present', $4),
              ($1, '2026-11-23', $2, '2026-11-29', $3, 'excused', null)`,
      [A, troopA, an, mgr],
    );
    const { file } = await download(await login(MGR));
    const rows = records(await readSheet(file, 4));
    expect(rows.map((r) => [r["Ngày sinh hoạt"], r.Mã, r["Vai trò"], r["Trạng thái"]])).toEqual([
      ["2026-11-29", an, "Đoàn sinh", "Vắng có phép"],
      ["2026-12-06", mgr, "Huynh trưởng", "Có mặt"],
      ["2026-12-06", an, "Đoàn sinh", "Vắng không phép"],
    ]);
    expect(rows[2]).toMatchObject({ Đoàn: "Oanh Vũ Nam", "Họ tên": "Nguyễn Văn An" });
    expect(Object.keys(rows[0] ?? {})).toEqual([
      "Ngày sinh hoạt",
      "Đoàn",
      "Mã",
      "Họ tên",
      "Vai trò",
      "Trạng thái",
    ]);
  });

  it("Mã are integer number cells, no UUID anywhere, the same in two downloads", async () => {
    const cookie = await login(MGR);
    const one = (await download(cookie)).file;
    const two = (await download(cookie)).file;
    for (const i of [0, 1, 2]) {
      const rows = await readSheet(one, i);
      for (const r of rows.slice(1)) {
        expect(r.cells[0]?.t).toBe("number");
        expect(Number.isInteger(r.cells[0]?.v)).toBe(true);
      }
      expect(cellsOf(rows).some((c) => /[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(c.v)))).toBe(false);
      const ids = (rs: Row[]) => rs.slice(1).map((r) => [r.cells[0]?.v, r.cells[1]?.v]);
      expect(ids(await readSheet(two, i))).toEqual(ids(rows));
    }
  });

  it("no row of unit B in unit A's file, for a leader of both", async () => {
    const { file } = await download(await login(MGR));
    const all = [0, 1, 2].map((i) => readSheet(file, i));
    const values = cellsOf((await Promise.all(all)).flat()).map((c) => String(c.v));
    for (const v of ["Đơn vị B", "Quản Lý Ở B", "Người Ở B", "Đoàn Của B", "0999888777", String(B)])
      expect(values).not.toContain(v);
  });

  it("leaves out allowed emails, join requests, the join link and the terms record", async () => {
    const { file } = await download(await login(MGR));
    const token = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0]
      .join_token as string;
    const text = new TextDecoder().decode(file); // stored ZIP: the XML is readable as is
    for (const v of [
      "allowed@example.com",
      "asks@example.com",
      "Người Xin Vào",
      token,
      "x@example.com",
      "draft",
    ])
      expect(text).not.toContain(v);
  });

  it("refuses a leader who is not a manager", async () => {
    const { res } = await download(await login(PLAIN));
    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).not.toContain("spreadsheet");
  });
});

describe("exportFileName", () => {
  it("plain ASCII, dd-mm-yyyy date, a fallback name", () => {
    expect(exportFileName("GĐPT Chánh Pháp", "2026-12-10")).toBe("GDPT-Chanh-Phap-10-12-2026.xlsx");
    expect(exportFileName(' a/b\\c:"<>|\u0001  Đức ', "2026-01-02")).toBe(
      "a-b-c-Duc-02-01-2026.xlsx",
    );
    expect(exportFileName("///", "2026-01-02")).toBe("du-lieu-don-vi-02-01-2026.xlsx");
  });
});

describe("export screens and access (spec 006 T4)", () => {
  it("warning page: personal data of the children, download button, back to settings; no list of sheets", async () => {
    const res = await get(`/don-vi/${A}/xuat-du-lieu`, await login(MGR));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Xuất dữ liệu đơn vị");
    expect(html).toContain("Tệp có dữ liệu cá nhân của các em");
    expect(html).toContain("không đăng lên Zalo, Facebook");
    expect(html).toContain(`href="/don-vi/${A}/xuat-du-lieu/tep"`);
    expect(html).toContain(`href="/don-vi/${A}/thong-tin"`);
    expect(html).not.toContain("Huynh trưởng,"); // PO: no list of sheets
  });

  it("links on the settings page and on the delete page, with or without Đoàn sinh", async () => {
    const cookie = await login(MGR);
    const link = `href="/don-vi/${A}/xuat-du-lieu"`;
    expect(await (await get(`/don-vi/${A}/thong-tin`, cookie)).text()).toContain(link);
    expect(await (await get(`/don-vi/${A}/xoa`, cookie)).text()).toContain(link);
    await owner.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [A]);
    const empty = await (await get(`/don-vi/${A}/xoa`, cookie)).text();
    expect(empty).toContain("Nên xuất dữ liệu trước khi xóa.");
    expect(empty).toContain(link);
  });

  it("a non-manager sees no link and is refused the page and the file", async () => {
    const cookie = await login(PLAIN);
    expect(await (await get(`/don-vi/${A}/`, cookie)).text()).not.toContain("xuat-du-lieu");
    for (const path of ["xuat-du-lieu", "xuat-du-lieu/tep"])
      expect((await get(`/don-vi/${A}/${path}`, cookie)).status).toBe(403);
  });

  it("unit waiting for deletion: managers still export; others get the suspended answer", async () => {
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [A]);
    const cookie = await login(MGR);
    const waiting = await (await get(`/don-vi/${A}/xoa`, cookie)).text();
    expect(waiting).toContain("Từ giờ, mọi người trong đơn vị không dùng được");
    expect(waiting).toContain("Muốn xuất dữ liệu?");
    expect(waiting).toContain(`href="/don-vi/${A}/xuat-du-lieu"`);
    const page = await get(`/don-vi/${A}/xuat-du-lieu`, cookie);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain(`href="/don-vi/${A}/xoa"`); // back to the delete page
    const { res, file } = await download(cookie);
    expect(res.status).toBe(200);
    expect(sheetNames(file)).toEqual([
      "Đơn vị",
      "Đoàn sinh",
      "Huynh trưởng",
      "Sĩ số",
      "Điểm danh",
      "Khí mãnh",
      "Hoạt động",
      "Tham dự hoạt động",
    ]);
    // Other pages still go to the delete page.
    expect((await get(`/don-vi/${A}/huynh-truong`, cookie)).headers.get("location")).toBe(
      `/don-vi/${A}/xoa`,
    );
    const plain = await login(PLAIN);
    for (const path of ["xuat-du-lieu", "xuat-du-lieu/tep"])
      expect((await get(`/don-vi/${A}/${path}`, plain)).status).toBe(423);
  });
});
