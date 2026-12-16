import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { withDb, withUnit } from "../src/db/client";
import { type HomeData, loadHome } from "../src/unit-home";
import { DEFAULT_INTRO } from "../src/unit-home-rules";
import { addDays, weekStart } from "../src/week";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 015 through the app: intro line, home numbers, chart, Sắp tới, tiles, Quản lý đơn vị.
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

const MGR = "mgr@example.com"; // Thư ký: a manager
const PLAIN = "plain@example.com"; // Huynh trưởng, no position
const OTHER = "other@example.com"; // Gia trưởng of unit B
let A: number;
let B: number;

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MGR, { name: "Nguyễn Văn An", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN, { name: "Lê Thị Bình" });
  await seedLeader(owner, B, OTHER, { positions: ["unit_head"] });
});

/** The Thông tin đơn vị form as a browser would send it, with `over` changed. */
async function infoForm(cookie: string, over: Form = {}): Promise<Form> {
  const html = await text(`/don-vi/${A}/thong-tin`, cookie);
  const val = (n: string) => html.match(new RegExp(`name="${n}"[^>]*value="([^"]*)"`))?.[1] ?? "";
  return {
    name: val("name"),
    templeName: val("templeName"),
    address: val("address"),
    meetingWeekday: "7",
    intro: "",
    ...over,
  };
}
const introOnDb = async (id = A) =>
  (await owner.query(`select intro from unit where id = $1`, [id])).rows[0]?.intro as string | null;
const introField = (html: string) =>
  html.match(/<textarea[^>]*name="intro"[^>]*>([\s\S]*?)<\/textarea>/)?.[1];

describe("T1: Giới thiệu đơn vị on Thông tin đơn vị", () => {
  it("a unit that never set it shows the default in the field; the database holds null", async () => {
    const cookie = await login(MGR);
    expect(introField(await text(`/don-vi/${A}/thong-tin`, cookie))).toBe(DEFAULT_INTRO);
    expect(await introOnDb()).toBeNull();
  });

  it("the field has its label, the helper line and a character counter", async () => {
    const html = await text(`/don-vi/${A}/thong-tin`, await login(MGR));
    expect(html).toContain("Giới thiệu đơn vị");
    expect(html).toContain("Hiện ở đầu trang chủ đơn vị.");
    expect(html).toContain("/120");
    expect(html).not.toContain("Xóa hết"); // PO: no explanation of the empty case
  });

  it("a manager saves it through the app role (column grant) and it comes back", async () => {
    const cookie = await login(MGR);
    const res = await post(
      `/don-vi/${A}/thong-tin`,
      cookie,
      await infoForm(cookie, { intro: "Tu học và vui chơi" }),
    );
    expect(res.status).toBe(303);
    expect(await introOnDb()).toBe("Tu học và vui chơi");
    expect(introField(await text(`/don-vi/${A}/thong-tin`, cookie))).toBe("Tu học và vui chơi");
  });

  it("markup is shown as text, never run", async () => {
    const cookie = await login(MGR);
    await post(`/don-vi/${A}/thong-tin`, cookie, await infoForm(cookie, { intro: "<b>đậm</b>" }));
    const html = await text(`/don-vi/${A}/thong-tin`, cookie);
    expect(introField(html)).toBe("&lt;b&gt;đậm&lt;/b&gt;");
    expect(html).not.toContain("<b>đậm</b>");
  });

  it("emptied and saved stores '' (not null) and stays empty", async () => {
    const cookie = await login(MGR);
    await post(`/don-vi/${A}/thong-tin`, cookie, await infoForm(cookie, { intro: "  \n " }));
    expect(await introOnDb()).toBe("");
    expect(introField(await text(`/don-vi/${A}/thong-tin`, cookie))).toBe("");
  });

  it("120 characters save, 121 are refused with the typed text kept", async () => {
    const cookie = await login(MGR);
    const ok = await post(
      `/don-vi/${A}/thong-tin`,
      cookie,
      await infoForm(cookie, { intro: "ễ".repeat(120) }),
    );
    expect(ok.status).toBe(303);
    const long = "ế".repeat(121);
    const bad = await post(
      `/don-vi/${A}/thong-tin`,
      cookie,
      await infoForm(cookie, { intro: long }),
    );
    expect(bad.status).toBe(400);
    const html = await bad.text();
    expect(html).toContain("Giới thiệu dài quá 120 ký tự");
    expect(introField(html)).toBe(long);
    expect(await introOnDb()).toBe("ễ".repeat(120)); // the refused one did not overwrite
  });

  it("the database itself refuses more than 120 characters", async () => {
    await expect(
      owner.query(`update unit set intro = $1 where id = $2`, ["a".repeat(121), A]),
    ).rejects.toThrow();
  });

  it("a Huynh trưởng who is not a manager cannot open or post it", async () => {
    const mgr = await login(MGR);
    const form = await infoForm(mgr, { intro: "Của người lạ" });
    const plain = await login(PLAIN);
    expect((await get(`/don-vi/${A}/thong-tin`, plain)).status).not.toBe(200);
    const res = await post(`/don-vi/${A}/thong-tin`, plain, form);
    expect(res.status).not.toBe(303);
    expect(await introOnDb()).toBeNull();
  });

  it("another unit's manager cannot write it", async () => {
    const other = await login(OTHER);
    const res = await post(`/don-vi/${A}/thong-tin`, other, {
      name: "x",
      templeName: "x",
      address: "x",
      meetingWeekday: "7",
      intro: "hack",
    });
    expect(res.status).not.toBe(200);
    expect(await introOnDb()).toBeNull();
  });
});

// ---------------------------------------------------------------- T2: the numbers

const TODAY = "2026-12-10"; // a Thursday; its week starts Monday 2026-12-07
const MON = weekStart(TODAY);
const homeOf = (unitId: number, today = TODAY): Promise<HomeData> =>
  withDb(APP_URL, (db) => withUnit(db, unitId, (tx) => loadHome(tx, today)));

async function seedWeek(
  unitId: number,
  week: string,
  rows: { troop: number | null; enrolled: number; cu?: number; moi?: number; ht: number }[],
) {
  for (const r of rows)
    await owner.query(
      `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present)
       values ($1, $2, $3, $2::date + 6, $4, $5, $6, $7)`,
      [
        unitId,
        week,
        r.troop,
        r.enrolled,
        r.troop === null ? null : (r.cu ?? 0),
        r.troop === null ? null : (r.moi ?? 0),
        r.ht,
      ],
    );
}
async function seedActivity(
  unitId: number,
  name: string,
  startsOn: string,
  endsOn: string | null = null,
) {
  await owner.query(
    `insert into activity (unit_id, name, kind, starts_on, ends_on) values ($1, $2, 'ceremony', $3, $4)`,
    [unitId, name, startsOn, endsOn],
  );
}

describe("T2: home numbers", () => {
  it("tile 1 counts active Đoàn sinh and active Huynh trưởng; Đã nghỉ and transferred do not count", async () => {
    const t = await seedTroop(owner, A);
    for (const n of ["Một", "Hai", "Ba"]) await seedDoanSinh(owner, A, t, { name: `Em ${n}` });
    await seedDoanSinh(owner, A, t, { name: "Em Nghỉ", status: "inactive" });
    await seedDoanSinh(owner, A, t, { name: "Em Chuyển", status: "transferred" });
    await seedLeader(owner, A, "nghi@example.com", { status: "inactive" });
    const h = await homeOf(A);
    expect(h).toMatchObject({ doanSinh: 3, huynhTruong: 2, total: 5 }); // MGR and PLAIN
  });

  it("worked example: sĩ số 86 + 12 Huynh trưởng, hiện diện 74 → 98 / 74 / 76%", async () => {
    const t1 = await seedTroop(owner, A, { name: "Đoàn 1" });
    const t2 = await seedTroop(owner, A, { name: "Đoàn 2" });
    for (let i = 0; i < 10; i++) await seedLeader(owner, A, `ht${i}@example.com`); // 2 + 10 = 12
    await seedWeek(A, MON, [
      { troop: t1, enrolled: 50, cu: 35, moi: 3, ht: 3 },
      { troop: t2, enrolled: 36, cu: 25, moi: 3, ht: 2 },
      { troop: null, enrolled: 4, ht: 3 }, // Ban Thường vụ: enrolled is not added again
    ]);
    const h = await homeOf(A);
    expect(h.huynhTruong).toBe(12);
    expect(h.latest).toMatchObject({ week: MON, enrolled: 98, present: 74 });
    expect(Math.round((h.latest?.rate ?? 0) * 100)).toBe(76);
    expect(h.averageRate).toBe(76);
    expect(h.newCount).toBe(6);
  });

  it("only the 13 weeks of the window count; an older week is left out", async () => {
    const t = await seedTroop(owner, A);
    await seedWeek(A, addDays(MON, -7 * 13), [{ troop: t, enrolled: 10, cu: 1, moi: 5, ht: 0 }]); // 14 weeks back
    await seedWeek(A, addDays(MON, -7 * 12), [{ troop: t, enrolled: 10, cu: 6, moi: 1, ht: 1 }]); // the first slot
    const h = await homeOf(A);
    expect(h.series).toHaveLength(13);
    expect(h.series[0]?.recorded).toBe(true);
    expect(h.newCount).toBe(1);
  });

  it("the latest recorded week is last week when this week is not recorded yet", async () => {
    const t = await seedTroop(owner, A);
    await seedWeek(A, addDays(MON, -7), [{ troop: t, enrolled: 10, cu: 5, moi: 0, ht: 1 }]);
    const h = await homeOf(A);
    expect(h.latest?.week).toBe(addDays(MON, -7));
    expect(h.series.at(-1)?.recorded).toBe(false);
  });

  it("no recorded week: no latest, no average, no new", async () => {
    const h = await homeOf(A);
    expect(h).toMatchObject({ latest: undefined, averageRate: null, newCount: 0 });
  });

  it("adding or retiring a Huynh trưởng moves every week's sĩ số", async () => {
    const t = await seedTroop(owner, A);
    await seedWeek(A, MON, [{ troop: t, enrolled: 10, cu: 5, moi: 0, ht: 1 }]);
    await seedWeek(A, addDays(MON, -7), [{ troop: t, enrolled: 10, cu: 5, moi: 0, ht: 1 }]);
    const before = await homeOf(A);
    await seedLeader(owner, A, "moi@example.com");
    const after = await homeOf(A);
    expect(after.series.at(-1)?.enrolled).toBe((before.series.at(-1)?.enrolled ?? 0) + 1);
    expect(after.series.at(-2)?.enrolled).toBe((before.series.at(-2)?.enrolled ?? 0) + 1);
    await owner.query(
      `update member set status = 'inactive' where unit_id = $1 and id = (select max(id) from member where unit_id = $1)`,
      [A],
    );
    expect((await homeOf(A)).series.at(-1)?.enrolled).toBe(before.series.at(-1)?.enrolled);
  });

  it("tile 4 counts activities that start in this year only", async () => {
    for (const d of ["2026-01-01", "2026-06-15", "2026-12-31", "2026-03-03", "2026-05-05"])
      await seedActivity(A, "Lễ", d);
    for (const d of ["2025-12-31", "2027-01-01", "2024-05-05"]) await seedActivity(A, "Lễ", d);
    expect((await homeOf(A)).activitiesThisYear).toBe(5);
    expect((await homeOf(A, "2025-12-31")).activitiesThisYear).toBe(1); // the year follows "today"
  });

  it("Sắp tới: two nearest from today on; a camp still running shows; finished ones do not", async () => {
    await seedActivity(A, "Đã qua", "2026-12-01", "2026-12-09");
    await seedActivity(A, "Trại đang diễn ra", "2026-12-08", "2026-12-12");
    await seedActivity(A, "Hôm nay", TODAY);
    await seedActivity(A, "Tuần sau", "2026-12-17");
    await seedActivity(A, "Năm sau", "2027-01-04");
    const h = await homeOf(A);
    expect(h.upcoming.map((u) => u.name)).toEqual(["Trại đang diễn ra", "Hôm nay"]);
    expect((await homeOf(A, "2026-12-13")).upcoming.map((u) => u.name)).toEqual([
      "Tuần sau",
      "Năm sau",
    ]);
    expect((await homeOf(A, "2027-02-01")).upcoming).toEqual([]);
  });

  it("each unit sees only its own numbers", async () => {
    const tb = await seedTroop(owner, B);
    await seedDoanSinh(owner, B, tb, { name: "Em Của B" });
    await seedWeek(B, MON, [{ troop: tb, enrolled: 40, cu: 30, moi: 5, ht: 2 }]);
    await seedActivity(B, "Lễ của B", "2026-12-20");
    const a = await homeOf(A);
    expect(a).toMatchObject({
      doanSinh: 0,
      latest: undefined,
      activitiesThisYear: 0,
      upcoming: [],
    });
    const b = await homeOf(B);
    expect(b).toMatchObject({ doanSinh: 1, newCount: 5, activitiesThisYear: 1 });
    expect(b.upcoming.map((u) => u.name)).toEqual(["Lễ của B"]);
  });
});

// ---------------------------------------------------------------- T4: Quản lý đơn vị

const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

describe("T4: Quản lý đơn vị", () => {
  it("a manager sees every group and each row leads to the right page", async () => {
    const html = await text(`/don-vi/${A}/quan-ly`, await login(MGR));
    for (const g of ["Tổ chức", "Nhân sự", "Dữ liệu", "Cá nhân"]) expect(html).toContain(`>${g}<`);
    for (const t of [
      "Thông tin đơn vị",
      "Đoàn / Đội / Chúng / Đàn",
      "Mời Huynh trưởng",
      "Yêu cầu tham gia",
      "Nhập Đoàn sinh từ file",
      "Xuất dữ liệu đơn vị",
      "Xóa đơn vị",
      "Rời đơn vị",
    ])
      expect(html).toContain(t);
    const h = hrefs(html);
    for (const path of [
      "thong-tin",
      "doan",
      "moi",
      "yeu-cau",
      "nhap-doan-sinh",
      "xuat-du-lieu",
      "xoa",
      "roi",
    ])
      expect(h).toContain(`/don-vi/${A}/${path}`);
    expect(html).not.toContain("chỉ người quản lý dùng"); // no footnote for managers
  });

  it("every linked page opens for the manager (no dead links)", async () => {
    const cookie = await login(MGR);
    for (const path of [
      "thong-tin",
      "doan",
      "moi",
      "yeu-cau",
      "nhap-doan-sinh",
      "xuat-du-lieu",
      "xoa",
      "roi",
    ])
      expect((await get(`/don-vi/${A}/${path}`, cookie)).status, path).toBe(200);
  });

  it("a Huynh trưởng who is not a manager sees only Đoàn and Rời đơn vị, and why the rest is hidden", async () => {
    const html = await text(`/don-vi/${A}/quan-ly`, await login(PLAIN));
    expect(html).toContain("Đoàn / Đội / Chúng / Đàn");
    expect(html).toContain("Rời đơn vị");
    for (const t of [
      "Mời Huynh trưởng",
      "Yêu cầu tham gia",
      "Nhập Đoàn sinh từ file",
      "Xuất dữ liệu đơn vị",
      "Xóa đơn vị",
    ])
      expect(html).not.toContain(t);
    expect(html).not.toContain(`/don-vi/${A}/thong-tin`);
    expect(html).toContain("chỉ người quản lý dùng");
    expect(html).toContain("Hãy hỏi Thường vụ");
  });

  it("hiding is not the gate: a direct visit to a hidden page is still refused", async () => {
    const cookie = await login(PLAIN);
    for (const path of ["thong-tin", "moi", "yeu-cau", "nhap-doan-sinh", "xuat-du-lieu", "xoa"])
      expect((await get(`/don-vi/${A}/${path}`, cookie)).status, path).toBe(403);
  });

  it("another unit's Huynh trưởng cannot open it", async () => {
    const res = await get(`/don-vi/${A}/quan-ly`, await login(OTHER));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("/don-vi-cua-toi");
  });

  it("the home no longer carries the moved rows; it has the six tiles and the Quản lý row", async () => {
    const html = await text(`/don-vi/${A}/`, await login(MGR));
    const h = hrefs(html);
    for (const path of [
      "si-so",
      "diem-danh",
      "khi-manh",
      "hoat-dong",
      "huynh-truong",
      "doan-sinh",
      "quan-ly",
    ])
      expect(h, path).toContain(`/don-vi/${A}/${path}`);
    for (const path of ["doan", "nhap-doan-sinh", "moi", "thong-tin", "roi", "yeu-cau"])
      expect(h, path).not.toContain(`/don-vi/${A}/${path}`);
    expect(html).toContain("Sĩ số đơn vị");
    expect(html).toContain("Quản lý đơn vị");
  });

  it("a unit waiting to be deleted keeps spec 005's behaviour on Quản lý đơn vị", async () => {
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [A]);
    const plain = await get(`/don-vi/${A}/quan-ly`, await login(PLAIN));
    expect(plain.status).toBe(423);
    const mgr = await get(`/don-vi/${A}/quan-ly`, await login(MGR));
    expect(mgr.status).toBe(303);
    expect(mgr.headers.get("location")).toBe(`/don-vi/${A}/xoa`);
  });
});

describe("T5: home page", () => {
  const WHO = "Trần Thị Đặc Biệt";

  it("hero: h1 is the unit name, default intro, watermark hidden from readers, no temple or movement name", async () => {
    const html = await text(`/don-vi/${A}/`, await login(MGR));
    expect(html).toMatch(/<h1[^>]*>\s*Đơn vị A\s*<\/h1>/);
    expect(html).toContain(DEFAULT_INTRO);
    expect(html).toMatch(/aria-hidden="true"[^>]*hoa-sen-chim|hoa-sen-chim[^>]*aria-hidden="true"/);
    expect(html).not.toContain("Gia Đình Phật Tử");
  });

  it("edited intro shows escaped; cleared intro shows no line", async () => {
    await owner.query(`update unit set intro = $1 where id = $2`, ["<b>Xin chào</b>", A]);
    let html = await text(`/don-vi/${A}/`, await login(MGR));
    expect(html).toContain("&lt;b&gt;Xin chào&lt;/b&gt;");
    expect(html).not.toContain("<b>Xin chào</b>");
    await owner.query(`update unit set intro = '' where id = $1`, [A]);
    html = await text(`/don-vi/${A}/`, await login(MGR));
    expect(html).not.toContain(DEFAULT_INTRO);
  });

  it("empty unit: four tiles in order, dashes, both empty states", async () => {
    const html = await text(`/don-vi/${A}/`, await login(MGR));
    const order = ["Sĩ số tổng", "Hiện diện", "Hiện diện 3 tháng", "Hoạt động"].map((s) =>
      html.indexOf(s),
    );
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("Chưa có sĩ số tuần nào");
    expect(html).toContain("Chưa có hoạt động sắp tới");
    expect(html).not.toContain("%");
  });

  it("pending requests show text and badge on the Quản lý row for managers only", async () => {
    await owner.query(
      `insert into join_request (unit_id, email, full_name, dharma_name) values ($1, 'x@example.com', 'X', null), ($1, 'y@example.com', 'Y', null)`,
      [A],
    );
    const mgr = await text(`/don-vi/${A}/`, await login(MGR));
    expect(mgr).toContain("2 người chờ duyệt");
    const plain = await text(`/don-vi/${A}/`, await login(PLAIN));
    expect(plain).not.toContain("chờ duyệt");
  });

  it("alone-manager warning shows only while one manager exists", async () => {
    const one = await text(`/don-vi/${A}/`, await login(MGR));
    expect(one).toContain("Gán thêm người quản lý");
    await seedLeader(owner, A, "second@example.com", { positions: ["unit_head"] });
    const two = await text(`/don-vi/${A}/`, await login(MGR));
    expect(two).not.toContain("Gán thêm người quản lý");
  });

  it("no Đoàn sinh or Huynh trưởng names on the page; other unit's data stays out", async () => {
    const t = await seedTroop(owner, A);
    await seedDoanSinh(owner, A, t, { name: WHO });
    const tb = await seedTroop(owner, B);
    await seedDoanSinh(owner, B, tb, { name: "Người Đơn Vị B" });
    const html = await text(`/don-vi/${A}/`, await login(MGR));
    expect(html).not.toContain(WHO);
    expect(html).not.toContain("Người Đơn Vị B");
    expect(html).not.toContain("Nguyễn Văn An");
    expect(html).toContain("1 em");
    expect(html).not.toContain("Đơn vị B");
  });

  it("Huynh trưởng Đoàn home shows only the 5 main sections in the bar and /tu-hoc manages per-Đoàn lesson schedules", async () => {
    const oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
    const thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
    await seedDoanSinh(owner, A, oanh, { name: "Em Oanh Vũ", level: "mo_mat" });
    const leadEmail = "doantruong@example.com";
    const leadId = await seedLeader(owner, A, leadEmail, { name: "Đoàn trưởng Oanh" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [A, leadId, oanh],
    );

    const cookie = await login(leadEmail);
    const home = await text(`/don-vi/${A}/`, cookie);
    expect(home).toContain('aria-label="Mục chính của Đoàn"');
    expect(home).toContain('aria-label="Thanh điều hướng dưới"');
    for (const label of ["Danh sách", "Điểm danh", "Tu học", "Khí mãnh", "Văn thư"])
      expect(home, label).toContain(label);
    const h = hrefs(home);
    expect(h).toContain(`/don-vi/${A}/doan-sinh?doan=${oanh}`);
    expect(h).toContain(`/don-vi/${A}/diem-danh/doan/${oanh}`);
    expect(h).toContain(`/don-vi/${A}/tu-hoc?doan=${oanh}`);
    expect(h).toContain(`/don-vi/${A}/khi-manh?doan=${oanh}`);
    expect(h).toContain(`/don-vi/${A}/van-thu?doan=${oanh}`);
    // Unit-wide manager sections are omitted from the Đoàn leader's home.
    for (const hidden of ["Sĩ số đơn vị", "Quản lý đơn vị", "Sĩ số tổng", "Hoạt động"])
      expect(home, hidden).not.toContain(hidden);

    // /tu-hoc shows curriculum levels for Ngành Đồng (Mở Mắt, Cánh Mềm, Chân Cứng, Tung Bay).
    const tuHocEmpty = await text(`/don-vi/${A}/tu-hoc`, cookie);
    expect(tuHocEmpty).toContain("Chương trình tu học");
    expect(tuHocEmpty).toContain("Bậc Mở Mắt");
    expect(tuHocEmpty).toContain("Bậc Tung Bay");
    expect(tuHocEmpty).toContain('aria-current="page"');

    // Đoàn leader cannot add a lesson for another Đoàn (Thiếu Nữ -> 403).
    const forbiddenAdd = await post(`/don-vi/${A}/tu-hoc/them`, cookie, {
      troopId: String(thieu),
      level: "huong_thien",
      subject: "phat_phap",
      title: "Bài lấn sân",
      scheduledOn: "15/12/2026",
      status: "planned",
    });
    expect(forbiddenAdd.status).toBe(403);

    // Đoàn leader adds a lesson for Oanh Vũ Nam and toggles it to Đã học.
    const addOk = await post(`/don-vi/${A}/tu-hoc/them`, cookie, {
      troopId: String(oanh),
      level: "mo_mat",
      subject: "phat_phap",
      title: "Bài 1: Lược sử Đức Phật",
      scheduledOn: "15/12/2026",
      instructor: "Đoàn trưởng Oanh",
      status: "planned",
      note: "Mang vở ghi chép",
    });
    expect(addOk.status).toBe(303);
    const tuHoc = await text(`/don-vi/${A}/tu-hoc?doan=${oanh}`, cookie);
    expect(tuHoc).toContain("<table");
    expect(tuHoc).toContain("Bài 1: Lược sử Đức Phật");
    expect(tuHoc).toContain("15/12/2026");
    expect(tuHoc).toContain("Phật pháp");
    expect(tuHoc).toContain("(0/1)");

    const lessonId = (
      await owner.query(`select id from study_lesson where unit_id = $1`, [A])
    ).rows[0].id as number;
    const toggle = await post(`/don-vi/${A}/tu-hoc/${lessonId}/trang-thai`, cookie, {
      status: "done",
      back: `/don-vi/${A}/tu-hoc?doan=${oanh}`,
    });
    expect(toggle.status).toBe(303);
    const afterDone = await text(`/don-vi/${A}/tu-hoc?doan=${oanh}`, cookie);
    expect(afterDone).toContain("✓ Đã học");
    expect(afterDone).toContain("(1/1)");

    // Ban Thường vụ sees all Đoàn on /tu-hoc and can view the lesson.
    const mgrTuHoc = await text(`/don-vi/${A}/tu-hoc?doan=${oanh}`, await login(MGR));
    expect(mgrTuHoc).toContain("Bài 1: Lược sử Đức Phật");
    expect(mgrTuHoc).toContain("Thiếu Nữ");
  });

  it("dual-role Ban Thường vụ + Đoàn leader and multi-Đoàn leader can switch workspaces cleanly", async () => {
    const oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
    const thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });

    // Give MGR (Thư ký) an additional Đoàn trưởng position on Oanh Vũ Nam.
    const mgrId = (
      await owner.query(
        `select member_id from account where unit_id = $1 and email = $2`,
        [A, MGR],
      )
    ).rows[0].member_id as number;
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [A, mgrId, oanh],
    );

    const mgrCookie = await login(MGR);
    const defaultView = await text(`/don-vi/${A}/`, mgrCookie);
    expect(defaultView).toContain("Vào trang Đoàn Oanh Vũ Nam");
    expect(defaultView).toContain("Quản lý đơn vị");

    // Switch to Oanh Vũ Nam workspace via POST /che-do.
    const sw = await post(`/don-vi/${A}/che-do`, mgrCookie, { scope: String(oanh) });
    expect(sw.status).toBe(303);
    const scopeCookie = sw.headers
      .getSetCookie()
      .find((c) => c.startsWith(`ui_scope_${A}=`))
      ?.split(";")[0];
    expect(scopeCookie).toBe(`ui_scope_${A}=${oanh}`);

    const troopView = await text(`/don-vi/${A}/`, `${mgrCookie}; ${scopeCookie}`);
    expect(troopView).toContain('aria-label="Mục chính của Đoàn"');
    expect(troopView).toContain("Đoàn Oanh Vũ Nam");
    expect(troopView).toContain("Về Ban Thường vụ");
    expect(hrefs(troopView)).toContain(`/don-vi/${A}/doan-sinh?doan=${oanh}`);

    // Switch back to Ban Thường vụ.
    const back = await post(`/don-vi/${A}/che-do`, `${mgrCookie}; ${scopeCookie}`, {
      scope: "btv",
    });
    expect(back.status).toBe(303);
    expect(back.headers.getSetCookie().join(";")).toMatch(
      new RegExp(`ui_scope_${A}=.*Max-Age=0`, "i"),
    );

    // Non-manager in charge of 2 Đoàn can switch between Oanh Vũ Nam and Thiếu Nữ.
    const multiEmail = "hai-doan@example.com";
    const multiId = await seedLeader(owner, A, multiEmail, { name: "Phụ Trách Hai Đoàn" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'assistant_troop_leader', $3), ($1, $2, 'troop_leader', $4)`,
      [A, multiId, oanh, thieu],
    );
    const multiCookie = await login(multiEmail);
    const m1 = await text(`/don-vi/${A}/`, multiCookie);
    expect(m1).toContain("Đoàn Oanh Vũ Nam");
    expect(m1).toContain("Đoàn Thiếu Nữ");
    const sw2 = await post(`/don-vi/${A}/che-do`, multiCookie, { scope: String(thieu) });
    const c2 = sw2.headers
      .getSetCookie()
      .find((c) => c.startsWith(`ui_scope_${A}=`))
      ?.split(";")[0];
    const m2 = await text(`/don-vi/${A}/`, `${multiCookie}; ${c2}`);
    expect(hrefs(m2)).toContain(`/don-vi/${A}/doan-sinh?doan=${thieu}`);
    expect(hrefs(m2)).toContain(`/don-vi/${A}/tu-hoc?doan=${thieu}`);
    expect(hrefs(m2)).toContain(`/don-vi/${A}/van-thu?doan=${thieu}`);

    // Ban Thường vụ can also enter ANY Đoàn workspace (e.g., Thiếu Nữ even when not its Đoàn trưởng).
    const swOther = await post(`/don-vi/${A}/che-do`, mgrCookie, { scope: String(thieu) });
    expect(swOther.status).toBe(303);
    const otherCookie = swOther.headers
      .getSetCookie()
      .find((c) => c.startsWith(`ui_scope_${A}=`))
      ?.split(";")[0];
    expect(otherCookie).toBe(`ui_scope_${A}=${thieu}`);
    const otherView = await text(`/don-vi/${A}/`, `${mgrCookie}; ${otherCookie}`);
    expect(otherView).toContain("Đoàn Thiếu Nữ");
    expect(hrefs(otherView)).toContain(`/don-vi/${A}/van-thu?doan=${thieu}`);

    // Văn thư per-Đoàn CRUD and strict permissions.
    const docCreate = await post(`/don-vi/${A}/van-thu/them`, `${multiCookie}; ${c2}`, {
      troop_id: String(thieu),
      code: "01/KH-TN",
      kind: "plan",
      title: "Kế hoạch trại hè Thiếu Nữ",
      issued_on: "15/12/2026",
      correspondent: "Ban Thường vụ",
      status: "active",
      note: "Chuẩn bị lều bạt",
    });
    expect(docCreate.status).toBe(303);
    const vanThuHtml = await text(`/don-vi/${A}/van-thu?doan=${thieu}`, `${multiCookie}; ${c2}`);
    expect(vanThuHtml).toContain("Kế hoạch trại hè Thiếu Nữ");
    expect(vanThuHtml).toContain("01/KH-TN");

    // Non-manager cannot create a document for Cả đơn vị (422 invalid scope).
    const badScope = await post(`/don-vi/${A}/van-thu/them`, multiCookie, {
      troop_id: "don-vi",
      kind: "incoming",
      title: "Công văn trái phép",
      issued_on: "15/12/2026",
      status: "active",
    });
    expect(badScope.status).toBe(422);
  });
});
