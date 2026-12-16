import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import type { Row } from "../src/xlsx";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  MISSING_ID,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";
import { readSheet, sheetNames } from "./xlsx-helpers";

// Spec 012 T1 and T2: hoạt động (list, form, delete, isolation) and điểm danh hoạt động.
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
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
const get = (path: string, cookie: string) => call(path, { headers: { cookie } });
const post = (path: string, cookie: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });
const text = async (path: string, cookie: string) => (await get(path, cookie)).text();

const MGR = "mgr@example.com"; // Thường vụ: may create, edit, delete and take full attendance
const MGR2 = "mgr2@example.com"; // second Thường vụ (for concurrent-save tests)
const TRAINEE = "tapsu@example.com"; // plain Huynh trưởng: read-only on activities
const OTHER = "other@example.com"; // Huynh trưởng of unit B only
const BOTH = "both@example.com"; // Huynh trưởng of A and B
let A: number;
let B: number;
let oanh: number;
let thieu: number;
let sen: number;
let mgrId: number;
let ds: { khang: number; bao: number; ha: number; nghi: number; chuyen: number };

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", gender: "nu" });
  sen = await seedSquad(owner, A, oanh, "Sen", "dan");
  mgrId = await seedLeader(owner, A, MGR, { name: "Nguyễn Văn An", positions: ["secretary"] });
  await seedLeader(owner, A, MGR2, { name: "Lê Văn Bình", positions: ["unit_head"] });
  await seedLeader(owner, A, TRAINEE, { name: "Trần Tập Sự", positions: ["trainee_leader"] });
  await seedLeader(owner, A, BOTH, { name: "Cả Hai" });
  await seedLeader(owner, B, BOTH, { name: "Cả Hai B" });
  await seedLeader(owner, B, OTHER, { positions: ["unit_head"] });
  ds = {
    khang: await seedDoanSinh(owner, A, oanh, { name: "Em Khang", squadId: sen }),
    bao: await seedDoanSinh(owner, A, oanh, { name: "Em Bảo" }),
    ha: await seedDoanSinh(owner, A, thieu, { name: "Em Hà", gender: "nu" }),
    nghi: await seedDoanSinh(owner, A, oanh, { name: "Em Nghỉ", status: "inactive" }),
    chuyen: await seedDoanSinh(owner, A, oanh, { name: "Em Chuyển", status: "transferred" }),
  };
});

const newActivity = async (unit: number, o: Partial<Record<string, string | number>> = {}) =>
  (
    await owner.query(
      `insert into activity (unit_id, name, kind, starts_on, ends_on) values ($1, $2, $3, $4, $5) returning id`,
      [unit, o.name ?? "Trại hè", o.kind ?? "camp", o.starts ?? "2026-07-10", o.ends ?? null],
    )
  ).rows[0].id as number;
const rowsOf = async (id: number) =>
  (
    await owner.query(
      `select member_id, troop_id from activity_attendee where activity_id = $1 order by member_id`,
      [id],
    )
  ).rows as { member_id: number; troop_id: number | null }[];
const baseOf = (html: string) => html.match(/name="base" value="([^"]*)"/)?.[1] ?? "";
const A_ = () => `/don-vi/${A}/hoat-dong`;

describe("T1: list, form, delete", () => {
  it("home has the Hoạt động row", async () => {
    const html = await text(`/don-vi/${A}/`, await login(TRAINEE));
    expect(html).toContain(`href="/don-vi/${A}/hoat-dong"`);
  });

  it("creates with name, kind, start; the rest blank; it is listed", async () => {
    const cookie = await login(MGR);
    const res = await post(`${A_()}/them`, cookie, {
      name: "Trại hè Lộc Uyển",
      kind: "camp",
      startsOn: "10/07/2026",
      endsOn: "",
      place: "",
      note: "",
    });
    expect(res.status).toBe(303);
    const r = (await owner.query(`select * from activity where unit_id = $1`, [A])).rows[0];
    expect(r).toMatchObject({
      name: "Trại hè Lộc Uyển",
      kind: "camp",
      ends_on: null,
      place: null,
      note: null,
      guests: 0,
    });
    expect(r.attendance_saved_at).toBeNull();
    const list = await text(A_(), cookie);
    expect(list).toContain("Trại hè Lộc Uyển");
    expect(list).toContain("Chưa điểm danh");
  });

  it("refuses missing or bad fields, names them and keeps the input", async () => {
    const cookie = await login(MGR);
    const res = await post(`${A_()}/them`, cookie, {
      name: "",
      kind: "camp",
      startsOn: "13/07/2026",
      endsOn: "10/07/2026",
      place: "Chùa A",
      note: "",
    });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Nhập tên hoạt động.");
    expect(html).toContain("Ngày kết thúc không được trước ngày bắt đầu.");
    expect(html).toContain('value="13/07/2026"');
    expect(html).toContain('value="Chùa A"');
    const bad = await post(`${A_()}/them`, cookie, {
      name: "X",
      kind: "camp",
      startsOn: "31/02/2026",
    });
    expect(await bad.text()).toContain("Ngày không hợp lệ");
    expect((await owner.query(`select 1 from activity`)).rowCount).toBe(0);
  });

  it("two activities on one day, or on the weekly meeting day, are both fine", async () => {
    const cookie = await login(MGR);
    for (const name of ["Lễ A", "Lễ B"])
      expect(
        (await post(`${A_()}/them`, cookie, { name, kind: "ceremony", startsOn: "05/07/2026" }))
          .status,
      ).toBe(303);
    expect((await owner.query(`select 1 from activity`)).rowCount).toBe(2);
  });

  it("edit changes the info at once and keeps the attendance", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    await owner.query(
      `insert into activity_attendee (unit_id, activity_id, member_id, troop_id) values ($1,$2,$3,$4)`,
      [A, id, ds.khang, oanh],
    );
    const page = await text(`${A_()}/${id}/sua`, cookie);
    expect(page).toContain('value="Trại hè"');
    const res = await post(`${A_()}/${id}/sua`, cookie, {
      name: "Trại mới",
      kind: "retreat",
      startsOn: "11/07/2026",
      endsOn: "12/07/2026",
      place: "Chùa B",
      note: "ghi chú",
    });
    expect(res.status).toBe(303);
    const detail = await text(`${A_()}/${id}`, cookie);
    expect(detail).toContain("Trại mới");
    expect(detail).toContain("11/07/2026 – 12/07/2026");
    expect(await rowsOf(id)).toHaveLength(1);
  });

  it("only a manager deletes, after a confirm page; attendance goes with it", async () => {
    const id = await newActivity(A);
    await owner.query(
      `insert into activity_attendee (unit_id, activity_id, member_id, troop_id) values ($1,$2,$3,$4)`,
      [A, id, ds.khang, oanh],
    );
    const trainee = await login(TRAINEE);
    expect((await get(`${A_()}/${id}/xoa`, trainee)).status).toBe(403);
    expect((await post(`${A_()}/${id}/xoa`, trainee)).status).toBe(403);
    expect(await text(`${A_()}/${id}`, trainee)).not.toContain("Xóa hoạt động");
    expect((await owner.query(`select 1 from activity`)).rowCount).toBe(1);
    const mgr = await login(MGR);
    const confirm = await text(`${A_()}/${id}/xoa`, mgr);
    expect(confirm).toContain("Xóa hoạt động này?");
    expect(confirm).toContain("1 người tham dự");
    expect((await post(`${A_()}/${id}/xoa`, mgr)).status).toBe(303);
    expect((await owner.query(`select 1 from activity`)).rowCount).toBe(0);
    expect((await owner.query(`select 1 from activity_attendee`)).rowCount).toBe(0);
  });

  it("lists newest first, filters by kind and year, 20 a page, empty states", async () => {
    const cookie = await login(TRAINEE);
    expect(await text(A_(), cookie)).toContain("Chưa có hoạt động nào");
    await newActivity(A, { name: "Cũ", starts: "2025-03-01", kind: "ceremony" });
    await newActivity(A, { name: "Mới", starts: "2026-07-10" });
    const html = await text(A_(), cookie);
    expect(html.indexOf("Mới")).toBeLessThan(html.indexOf("Cũ"));
    const lo = await text(`${A_()}?loai=ceremony`, cookie);
    expect(lo).toContain("Cũ");
    expect(lo).not.toContain(">Mới<");
    const yr = await text(`${A_()}?nam=2026`, cookie);
    expect(yr).toContain("Mới");
    expect(yr).not.toContain(">Cũ<");
    expect(await text(`${A_()}?nam=2024`, cookie)).toContain("Không có hoạt động nào khớp");
    for (let i = 0; i < 22; i++) await newActivity(A, { name: `HĐ ${i}`, starts: "2026-08-01" });
    const p1 = await text(A_(), cookie);
    expect((p1.match(/hoat-dong\/\d+"/g) ?? []).length).toBe(20);
    expect(p1).toContain("Xem thêm");
    const p2 = await text(`${A_()}?trang=2`, cookie);
    expect((p2.match(/hoat-dong\/\d+"/g) ?? []).length).toBe(24);
    expect(p2).not.toContain("Xem thêm");
  });

  it("shows the attendee count of a recorded activity", async () => {
    const cookie = await login(TRAINEE);
    const id = await newActivity(A);
    await owner.query(`update activity set attendance_saved_at = now() where id = $1`, [id]);
    await owner.query(
      `insert into activity_attendee (unit_id, activity_id, member_id) values ($1,$2,$3)`,
      [A, id, ds.khang],
    );
    expect(await text(A_(), cookie)).toContain("Tham dự 1");
  });
});

describe("isolation between units", () => {
  it("a Huynh trưởng of A cannot see, edit, delete or record B's activity, also when in both units", async () => {
    const idB = await newActivity(B, { name: "Của B" });
    for (const who of [TRAINEE, MGR, BOTH]) {
      const cookie = await login(who);
      for (const path of ["", "/sua", "/xoa", "/diem-danh"]) {
        const res = await get(`${A_()}/${idB}${path}`, cookie);
        // Edit and delete are refused to a non-manager before anything is looked up.
        expect((path === "/xoa" || path === "/sua") && who !== MGR ? 403 : 404, `${who} ${path}`).toBe(
          res.status,
        );
        expect(await res.text()).not.toContain("Của B");
      }
      for (const path of ["/sua", "/xoa", "/diem-danh"]) {
        const res = await post(`${A_()}/${idB}${path}`, cookie, {
          name: "Hack",
          kind: "camp",
          startsOn: "01/01/2026",
        });
        expect(
          (path === "/xoa" || path === "/sua") && who !== MGR ? 403 : 404,
          `${who} POST ${path}`,
        ).toBe(res.status);
      }
      expect(await text(A_(), cookie)).not.toContain("Của B");
    }
    const row = (
      await owner.query(`select name, attendance_saved_at from activity where id = $1`, [idB])
    ).rows[0];
    expect(row).toMatchObject({ name: "Của B", attendance_saved_at: null });
    expect((await owner.query(`select 1 from activity where unit_id = $1`, [B])).rowCount).toBe(1);
  });

  it("someone from B is turned away from A's pages", async () => {
    const cookie = await login(OTHER);
    const res = await get(A_(), cookie);
    expect(res.status).not.toBe(200);
  });

  it("an unknown id is not found", async () => {
    expect((await get(`${A_()}/${MISSING_ID}`, await login(TRAINEE))).status).toBe(404);
    expect((await get(`${A_()}/abc`, await login(TRAINEE))).status).toBe(404);
  });
});

describe("T2: attendance", () => {
  const open = (id: number, cookie: string) => text(`${A_()}/${id}/diem-danh`, cookie);
  const tick = (ids: number[]) => Object.fromEntries(ids.map((i) => [`p_${i}`, "1"]));

  it("first open lists active people grouped, nobody checked, nobody who left", async () => {
    const id = await newActivity(A);
    const html = await open(id, await login(MGR));
    for (const n of ["Em Khang", "Em Bảo", "Em Hà", "Trần Tập Sự", "Nguyễn Văn An"])
      expect(html).toContain(n);
    expect(html).not.toContain("Em Nghỉ");
    expect(html).not.toContain("Em Chuyển");
    expect(html).not.toMatch(/name="p_\d+"[^>]*checked/);
    expect(html.indexOf("Oanh Vũ Nam")).toBeLessThan(html.indexOf("Thiếu Nữ"));
    expect(html.indexOf("Đàn Sen")).toBeLessThan(html.indexOf("Chưa xếp"));
    expect(html.indexOf("Thiếu Nữ")).toBeLessThan(html.indexOf(">Huynh trưởng<"));
  });

  it("saves marks and guests; the detail page words the counts, who and when", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    const res = await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: "",
      guests: 3,
      ...tick([ds.khang, mgrId]),
    });
    expect(res.status).toBe(303);
    const detail = await text(`${A_()}/${id}`, cookie);
    expect(detail).toContain("Tham dự 2 người (Đoàn sinh 1, Huynh trưởng 1), khách 3");
    expect(detail).toContain("Lưu lần cuối: Nguyễn Văn An");
    expect(detail).toContain("Oanh Vũ Nam · 1 người");
    expect(await rowsOf(id)).toEqual(
      [
        { member_id: ds.khang, troop_id: oanh },
        { member_id: mgrId, troop_id: null },
      ].sort((a, b) => a.member_id - b.member_id),
    );
  });

  it("saving with nobody is a record; guests may be non-zero", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    expect((await post(`${A_()}/${id}/diem-danh`, cookie, { base: "", guests: 2 })).status).toBe(
      303,
    );
    const detail = await text(`${A_()}/${id}`, cookie);
    expect(detail).toContain("Tham dự 0 người (Đoàn sinh 0, Huynh trưởng 0), khách 2");
    expect(detail).not.toContain("Chưa điểm danh");
  });

  it("guests must be a whole number from 0; an error keeps the choices and saves nothing", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    for (const bad of ["-1", "1.5", "abc"]) {
      const res = await post(`${A_()}/${id}/diem-danh`, cookie, {
        base: "",
        guests: bad,
        ...tick([ds.bao]),
      });
      expect(res.status).toBe(400);
      const html = await res.text();
      expect(html).toContain("Nhập số nguyên từ 0");
      expect(html).toMatch(new RegExp(`name="p_${ds.bao}"[^>]*checked`));
    }
    expect(
      (await owner.query(`select attendance_saved_at from activity where id = $1`, [id])).rows[0]
        .attendance_saved_at,
    ).toBeNull();
  });

  it("reopening shows the marks; a second save replaces; one record per activity", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: "",
      guests: 0,
      ...tick([ds.khang, ds.bao]),
    });
    const html = await open(id, cookie);
    expect(html).toMatch(new RegExp(`name="p_${ds.khang}"[^>]*checked`));
    expect(html).not.toMatch(new RegExp(`name="p_${ds.ha}"[^>]*checked`));
    await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: baseOf(html),
      guests: 1,
      ...tick([ds.ha]),
    });
    expect((await rowsOf(id)).map((r) => r.member_id)).toEqual([ds.ha]);
  });

  it("a person who left stays on the old record, and cannot be added", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: "",
      guests: 0,
      ...tick([ds.khang, ds.bao]),
    });
    await owner.query(`update member set status = 'inactive' where id = $1`, [ds.bao]);
    await owner.query(`update member set status = 'transferred' where id = $1`, [ds.khang]);
    const html = await open(id, cookie);
    expect(html).toMatch(new RegExp(`name="p_${ds.bao}"[^>]*checked`));
    expect(html).toContain("Đã nghỉ");
    expect(html).toContain("Đã chuyển đi");
    expect(await text(`${A_()}/${id}`, cookie)).toContain("Em Bảo");
    // Someone who left and was not on the record: refused.
    const res = await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: baseOf(html),
      guests: 0,
      ...tick([ds.khang, ds.nghi]),
    });
    expect(res.status).toBe(400);
    // Someone who left but is on the record: accepted.
    expect(
      (
        await post(`${A_()}/${id}/diem-danh`, cookie, {
          base: baseOf(html),
          guests: 0,
          ...tick([ds.khang, ds.bao]),
        })
      ).status,
    ).toBe(303);
  });

  it("refuses a person of another unit or a bad id", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    const other = await seedDoanSinh(owner, B, await seedTroop(owner, B, { name: "Đoàn B" }), {
      name: "Em B",
    });
    for (const k of [`p_${other}`, "p_abc", `p_${MISSING_ID}`]) {
      const res = await post(`${A_()}/${id}/diem-danh`, cookie, { base: "", guests: 0, [k]: "1" });
      expect(res.status, k).toBe(400);
    }
    expect((await owner.query(`select 1 from activity_attendee`)).rowCount).toBe(0);
  });

  it("a save on a stale copy is refused: the first save stays, the second keeps its choices", async () => {
    const one = await login(MGR2);
    const two = await login(MGR);
    const id = await newActivity(A);
    const stale = baseOf(await open(id, two)); // both phones opened a never-recorded activity
    await post(`${A_()}/${id}/diem-danh`, one, { base: "", guests: 5, ...tick([ds.khang]) });
    const res = await post(`${A_()}/${id}/diem-danh`, two, {
      base: stale,
      guests: 9,
      ...tick([ds.ha]),
    });
    expect(res.status).toBe(409);
    const html = await res.text();
    expect(html).toContain("Lê Văn Bình");
    expect(html).toContain("vừa lưu hoạt động này trước bạn");
    expect(html).toMatch(new RegExp(`name="p_${ds.ha}"[^>]*checked`));
    expect((await rowsOf(id)).map((r) => r.member_id)).toEqual([ds.khang]);
    expect(
      (await owner.query(`select guests from activity where id = $1`, [id])).rows[0].guests,
    ).toBe(5);
    // Reopen and save again: works.
    const fresh = baseOf(await open(id, two));
    expect(
      (await post(`${A_()}/${id}/diem-danh`, two, { base: fresh, guests: 9, ...tick([ds.ha]) }))
        .status,
    ).toBe(303);
  });

  it("two first saves at once: one wins, the other is refused", async () => {
    const one = await login(MGR2);
    const two = await login(MGR);
    const id = await newActivity(A);
    const res = await Promise.all([
      post(`${A_()}/${id}/diem-danh`, one, { base: "", guests: 1, ...tick([ds.khang]) }),
      post(`${A_()}/${id}/diem-danh`, two, { base: "", guests: 2, ...tick([ds.ha]) }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([303, 409]);
    expect(await rowsOf(id)).toHaveLength(1);
  });

  it("keeps the Đoàn of the time of saving after a transfer and after the Đoàn is deleted", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    await post(`${A_()}/${id}/diem-danh`, cookie, { base: "", guests: 0, ...tick([ds.khang]) });
    await owner.query(`update member set troop_id = $1, squad_id = null where id = $2`, [
      thieu,
      ds.khang,
    ]);
    const detail = await text(`${A_()}/${id}`, cookie);
    expect(detail.indexOf("Oanh Vũ Nam")).toBeGreaterThan(-1);
    expect((await rowsOf(id))[0]?.troop_id).toBe(oanh);
    await owner.query(`update member set troop_id = $2, squad_id = null where troop_id = $1`, [
      oanh,
      thieu,
    ]);
    await owner.query(`delete from squad where troop_id = $1`, [oanh]);
    await owner.query(`delete from troop where id = $1`, [oanh]);
    expect((await rowsOf(id))[0]).toEqual({ member_id: ds.khang, troop_id: null });
    expect(await text(`${A_()}/${id}`, cookie)).toContain("Chưa xếp Đoàn");
  });

  it("a deleted person's mark goes with them; counts follow", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: "",
      guests: 0,
      ...tick([ds.khang, ds.bao]),
    });
    await owner.query(`delete from member where id = $1`, [ds.khang]);
    expect(await text(`${A_()}/${id}`, cookie)).toContain("Tham dự 1 người");
  });

  it("Đoàn leader takes attendance for own Đoàn only, preserving other Đoàn/leaders/guests; cannot create/edit activities", async () => {
    const oanhLead = "oanh-act@example.com";
    const oanhLeadId = await seedLeader(owner, A, oanhLead, { name: "Đoàn trưởng Oanh" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [A, oanhLeadId, oanh],
    );
    const id = await newActivity(A, { name: "Trại Hè Phú Lễ" });
    // Ban Thường vụ records Em Hà (Thiếu Nữ), mgrId (Huynh trưởng), and 7 guests.
    const mgrCookie = await login(MGR);
    await post(`${A_()}/${id}/diem-danh`, mgrCookie, {
      base: "",
      guests: 7,
      ...tick([ds.ha, mgrId]),
    });

    // Trainee (no troop) cannot create, edit, or take attendance.
    const traineeCookie = await login(TRAINEE);
    expect((await get(`${A_()}/them`, traineeCookie)).status).toBe(403);
    expect((await get(`${A_()}/${id}/sua`, traineeCookie)).status).toBe(403);
    expect((await get(`${A_()}/${id}/diem-danh`, traineeCookie)).status).toBe(403);

    // Oanh Vũ Nam leader cannot create/edit/delete activity, and on /diem-danh sees only Oanh Vũ Nam.
    const leadCookie = await login(oanhLead);
    expect((await get(`${A_()}/them`, leadCookie)).status).toBe(403);
    expect((await get(`${A_()}/${id}/sua`, leadCookie)).status).toBe(403);
    const attHtml = await open(id, leadCookie);
    expect(attHtml).toContain("Em Khang");
    expect(attHtml).toContain("Em Bảo");
    expect(attHtml).not.toContain("Em Hà");
    expect(attHtml).not.toContain(`name="guests"`);

    // Forging a Thiếu Nữ member id is refused with 403.
    const forged = await post(`${A_()}/${id}/diem-danh`, leadCookie, {
      base: baseOf(attHtml),
      ...tick([ds.khang, ds.ha]),
    });
    expect(forged.status).toBe(403);

    // Submitting Oanh Vũ Nam's Em Khang succeeds and preserves Em Hà, mgrId, and 7 guests.
    const ok = await post(`${A_()}/${id}/diem-danh`, leadCookie, {
      base: baseOf(attHtml),
      ...tick([ds.khang]),
    });
    expect(ok.status).toBe(303);
    expect((await rowsOf(id)).map((r) => r.member_id).sort((a, b) => a - b)).toEqual(
      [ds.khang, ds.ha, mgrId].sort((a, b) => a - b),
    );
    expect(
      (await owner.query(`select guests from activity where id = $1`, [id])).rows[0].guests,
    ).toBe(7);
  });

  it("150 people save in one request", async () => {
    const cookie = await login(MGR);
    const id = await newActivity(A);
    const ids: number[] = [];
    for (let i = 0; i < 150; i++)
      ids.push(await seedDoanSinh(owner, A, thieu, { name: `Em ${i}`, gender: "nu" }));
    const res = await post(`${A_()}/${id}/diem-danh`, cookie, {
      base: "",
      guests: 0,
      ...tick(ids),
    });
    expect(res.status).toBe(303);
    expect(await rowsOf(id)).toHaveLength(150);
  });
});

describe("T3: profile, cascades, export", () => {
  const attend = async (id: number, who: number[], troop: number | null = oanh) => {
    await owner.query(`update activity set attendance_saved_at = now() where id = $1`, [id]);
    for (const m of who)
      await owner.query(
        `insert into activity_attendee (unit_id, activity_id, member_id, troop_id) values ($1,$2,$3,$4)`,
        [A, id, m, troop],
      );
  };

  it("a Đoàn sinh's page: latest 10, counts per kind, Xem thêm, other people's activities absent", async () => {
    const cookie = await login(TRAINEE);
    const page = () => text(`/don-vi/${A}/doan-sinh/${ds.khang}`, cookie);
    expect(await page()).toContain("Chưa tham dự hoạt động nào");
    for (let i = 0; i < 11; i++) {
      const id = await newActivity(A, {
        name: `Trại số ${i}`,
        starts: `2026-0${(i % 9) + 1}-15`,
        kind: i < 8 ? "camp" : "ceremony",
      });
      await attend(id, [ds.khang]);
    }
    const other = await newActivity(A, { name: "Không có em" });
    await attend(other, [ds.bao]);
    const html = await page();
    expect(html).toContain("Hoạt động đã tham dự");
    expect(html).toContain("Trại 8 · Lễ 3 · Khóa tu 0 · Khác 0");
    expect((html.match(/hoat-dong\/\d+"/g) ?? []).length).toBe(10);
    expect(html).not.toContain("Không có em");
    expect(html).toContain("Xem thêm");
    const all = await text(`/don-vi/${A}/doan-sinh/${ds.khang}?hoat-dong=20`, cookie);
    expect((all.match(/hoat-dong\/\d+"/g) ?? []).length).toBe(11);
    expect(all).not.toContain("Xem thêm");
    // Newest first.
    expect(html.indexOf("Trại số 8")).toBeLessThan(html.indexOf("Trại số 7"));
  });

  it("a Huynh trưởng's record page shows theirs", async () => {
    const id = await newActivity(A, { name: "Lễ Phật đản", kind: "ceremony" });
    await attend(id, [mgrId], null);
    const html = await text(`/don-vi/${A}/huynh-truong/${mgrId}`, await login(MGR));
    expect(html).toContain("Hoạt động đã tham dự");
    expect(html).toContain("Lễ Phật đản");
    expect(html).toContain("Trại 0 · Lễ 1");
    expect(await text(`/don-vi/${A}/huynh-truong/${mgrId}`, await login(MGR))).not.toContain(
      "Chưa tham dự",
    );
  });

  it("a unit waiting for deletion is closed to every activity route", async () => {
    const id = await newActivity(A);
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [A]);
    const cookie = await login(MGR);
    for (const path of ["", "/them", `/${id}`, `/${id}/sua`, `/${id}/diem-danh`])
      expect((await get(`${A_()}${path}`, cookie)).status, path).not.toBe(200);
    for (const path of ["/them", `/${id}/sua`, `/${id}/xoa`, `/${id}/diem-danh`])
      expect(
        (await post(`${A_()}${path}`, cookie, { name: "X", kind: "camp", startsOn: "01/01/2026" }))
          .status,
        path,
      ).not.toBe(200);
    expect((await owner.query(`select name from activity`)).rows).toEqual([{ name: "Trại hè" }]);
  });

  it("export has the sheets Hoạt động and Tham dự hoạt động, Mã like the other sheets", async () => {
    const id = await newActivity(A, { name: "Trại hè", ends: "2026-07-13" });
    await owner.query(
      `update activity set place = 'Chùa A', guests = 4, note = 'ghi' where id = $1`,
      [id],
    );
    await attend(id, [ds.khang]);
    await owner.query(
      `insert into activity_attendee (unit_id, activity_id, member_id, troop_id) values ($1,$2,$3,null)`,
      [A, id, mgrId],
    );
    const other = await newActivity(B, { name: "Của B" });
    await seedDoanSinh(owner, B, await seedTroop(owner, B, { name: "Đoàn B" }), { name: "Em B" });
    const res = await get(`/don-vi/${A}/xuat-du-lieu/tep`, await login(MGR));
    expect(res.status).toBe(200);
    const file = new Uint8Array(await res.arrayBuffer());
    const names = sheetNames(file);
    expect(names.slice(-2)).toEqual(["Hoạt động", "Tham dự hoạt động"]);
    const rec = (rows: Row[]) => {
      const [head, ...rest] = rows;
      return rest.map((r) =>
        Object.fromEntries((head?.cells ?? []).map((h, k) => [String(h?.v), r.cells[k]?.v])),
      );
    };
    const acts = rec(await readSheet(file, names.length - 2));
    expect(acts).toEqual([
      {
        Tên: "Trại hè",
        Loại: "Trại",
        "Ngày bắt đầu": "2026-07-10",
        "Ngày kết thúc": "2026-07-13",
        "Địa điểm": "Chùa A",
        "Số khách": 4,
        "Ghi chú": "ghi",
      },
    ]);
    const att = rec(await readSheet(file, names.length - 1));
    expect(att).toHaveLength(2);
    expect(att).toContainEqual({
      "Hoạt động": "Trại hè",
      Ngày: "2026-07-10",
      Mã: ds.khang,
      "Họ tên": "Em Khang",
      "Vai trò": "Đoàn sinh",
      Đoàn: "Oanh Vũ Nam",
    });
    expect(att).toContainEqual({
      "Hoạt động": "Trại hè",
      Ngày: "2026-07-10",
      Mã: mgrId,
      "Họ tên": "Nguyễn Văn An",
      "Vai trò": "Huynh trưởng",
      Đoàn: undefined,
    });
    expect(JSON.stringify([acts, att])).not.toContain("Của B");
    expect(other).toBeGreaterThan(0);
  });
});
