import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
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

// Spec 001 T3: Đoàn sinh list and detail (AC A1, A2, A8, V1–V6, E4 display).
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
const get = (path: string, cookie = "") => call(path, { headers: { cookie } });

const PLAIN = "plain@example.com";
let A: number;
let B: number;
let t1: number;
let t2: number;
let s1: number;
let cookie: string;
const ids: Record<string, number> = {};

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  t1 = await seedTroop(owner, A, { name: "Thiếu Nam", branch: "thieu", gender: "nam" });
  t2 = await seedTroop(owner, A, { name: "Oanh Vũ", branch: "dong", gender: "chung" });
  s1 = await seedSquad(owner, A, t1, "Sen");
  ids.binh = await seedDoanSinh(owner, A, t1, {
    name: "Lê Thị Bình",
    dharma: "Diệu Hoa",
    gender: "nu",
  });
  ids.an = await seedDoanSinh(owner, A, t1, {
    name: "Nguyễn Văn An",
    squadId: s1,
    level: "so_thien",
  });
  ids.duc = await seedDoanSinh(owner, A, t1, { name: "Trần Đức Minh", squadId: s1 });
  ids.nghi = await seedDoanSinh(owner, A, t2, {
    name: "Phạm Nghỉ",
    birth: "2018-01-01",
    status: "inactive",
  });
  ids.moi = await seedDoanSinh(owner, A, t2, {
    name: "Hoàng Mới",
    birth: "2018-01-01",
    level: "mo_mat",
  });
  const tb = await seedTroop(owner, B, { name: "Đoàn B" });
  ids.inB = await seedDoanSinh(owner, B, tb, { name: "Người Đơn Vị B" });
  await seedLeader(owner, A, PLAIN); // no position, no Đoàn: view only (A8)
  await seedLeader(owner, B, PLAIN);
  cookie = await login(PLAIN);
});

const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;

describe("access (A1, A2, A8)", () => {
  it("A1: logged out goes to login and sees nothing", async () => {
    for (const p of ["/doan-sinh", `/doan-sinh/${ids.an}`]) {
      const res = await get(u(p));
      expect(res.status).toBe(302);
      expect(await res.text()).not.toContain("Nguyễn Văn An");
    }
  });

  it("A2: a Đoàn sinh of unit B under A's URL is missing, like a made-up id; B's names never show in A", async () => {
    const gone = await get(u("/doan-sinh/00000000-0000-4000-8000-000000000000"), cookie);
    expect(gone.status).toBe(404);
    const res = await get(u(`/doan-sinh/${ids.inB}`), cookie);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe(await gone.text());
    expect(await (await get(u("/doan-sinh"), cookie)).text()).not.toContain("Người Đơn Vị B");
    expect(await (await get(u("/doan-sinh?q=Đơn+Vị+B"), cookie)).text()).not.toContain("Người Đơn");
    // A Huynh trưởng id is not a Đoàn sinh page either.
    const lead = (
      await owner.query(`select id from member where kind = 'huynh_truong' and unit_id = $1`, [A])
    ).rows[0].id;
    expect((await get(u(`/doan-sinh/${lead}`), cookie)).status).toBe(404);
  });

  it("A8: a leader with no position sees everyone and the phone, with no edit buttons", async () => {
    await owner.query(
      `update member set guardian_name = 'Phụ huynh An', guardian_phone = '0901 234 567' where id = $1`,
      [ids.an],
    );
    const html = await (await get(u(`/doan-sinh/${ids.an}`), cookie)).text();
    expect(html).toContain("0901 234 567");
    expect(html).not.toMatch(/\/sua|\/xoa|\/chuyen-doan|\/tu-hoc|trang-thai/);
    expect(await (await get(u("/doan-sinh"), cookie)).text()).not.toContain("/them");
  });
});

describe("list (V1, V2, V3)", () => {
  it("V1: active only, Đoàn → group → Chưa xếp, counts, sorted by name then family name, with bậc (list view)", async () => {
    const html = await (await get(u("/doan-sinh?dang=ds"), cookie)).text();
    expect(html).not.toContain("Phạm Nghỉ");
    expect(html).toContain("Đội Sen · 2");
    expect(html).toContain("Chưa xếp · 1");
    expect(html).toContain("Sơ Thiện");
    expect(html).toContain("Diệu Hoa");
    expect(html.indexOf("Nguyễn Văn An")).toBeLessThan(html.indexOf("Trần Đức Minh"));
    // Đoàn sorted by name: "Oanh Vũ" before "Thiếu Nam"; within Thiếu Nam, the Đội before Chưa xếp.
    expect(html.indexOf("Oanh Vũ")).toBeLessThan(html.indexOf("Thiếu Nam"));
    expect(html.indexOf("Nguyễn Văn An")).toBeLessThan(html.indexOf("Lê Thị Bình"));
  });

  it("V2: search by part of name or dharma name, ignoring case and accents", async () => {
    const find = async (q: string) =>
      await (await get(u(`/doan-sinh?q=${encodeURIComponent(q)}`), cookie)).text();
    expect(await find("duc")).toContain("Trần Đức Minh");
    expect(await find("duc")).not.toContain("Nguyễn Văn An");
    expect(await find("DIEU hoa")).toContain("Lê Thị Bình");
    expect(await find("zzz")).toContain("Không có Đoàn sinh nào khớp");
  });

  it("V3: filter by Đoàn", async () => {
    const html = await (await get(u(`/doan-sinh?doan=${t2}`), cookie)).text();
    expect(html).toContain("Hoàng Mới");
    expect(html).not.toContain("Nguyễn Văn An");
    // An id of another unit is ignored, not an error.
    const other = await get(u(`/doan-sinh?doan=${"x".repeat(5)}`), cookie);
    expect(other.status).toBe(200);
  });

  it("S1 display: Đã nghỉ / chuyển đi lists the resting ones only", async () => {
    await owner.query(`update member set status = 'transferred' where id = $1`, [ids.an]);
    const html = await (await get(u("/doan-sinh?trang-thai=da-nghi"), cookie)).text();
    expect(html).toContain("Phạm Nghỉ");
    expect(html).toContain("Đã chuyển đi");
    expect(html).toContain("Nguyễn Văn An");
    expect(html).not.toContain("Lê Thị Bình");
  });

  it("an empty unit says so", async () => {
    await owner.query(`delete from member where kind = 'doan_sinh' and unit_id = $1`, [A]);
    expect(await (await get(u("/doan-sinh"), cookie)).text()).toContain("Chưa có Đoàn sinh nào");
  });

  it("the Đoàn list shows how many Đoàn sinh are active", async () => {
    const html = await (await get(u("/doan"), cookie)).text();
    expect(html).toContain("3 Đoàn sinh");
    expect(html).toContain("1 Đoàn sinh");
  });

  it("a 150-member unit lists in one request (CPU budget check)", async () => {
    for (let i = 0; i < 150; i++)
      await seedDoanSinh(owner, A, t1, { name: `Em Số ${i}`, squadId: i % 2 ? s1 : undefined });
    await get(u("/doan-sinh"), cookie); // warm up
    const start = performance.now();
    const res = await get(u("/doan-sinh"), cookie);
    const ms = performance.now() - start;
    expect(res.status).toBe(200);
    console.log(`150-member list: ${ms.toFixed(0)} ms (includes DB round trips)`);
    expect(ms).toBeLessThan(2000);
  });
});

describe("detail (V4, V5, V6, E4)", () => {
  it("V4: profile, age, ngành with gender, chính thức, bậc, history by date, dates dd/mm/yyyy", async () => {
    await owner.query(
      `update member set birth_date = '2012-05-01', joined_on = '2019-03-04', vow_on = '2019-07-01',
         squad_id = $2, squad_role = 'leader', lv_so_thien_on = '2020-08-15', lv_huong_thien_on = '2019-08-15',
         lv_huong_thien_exam_on = '2019-08-01', camp_anoma_ni_lien_on = '2023-01-01'
       where id = $1`,
      [ids.an, s1],
    );
    const html = await (await get(u(`/doan-sinh/${ids.an}`), cookie)).text();
    for (const text of [
      "Nguyễn Văn An",
      "01/05/2012",
      "Thiếu Nam",
      "Chính thức",
      "04/03/2019",
      "01/07/2019",
      "Sơ Thiện",
      "trưởng",
      "Trại Anoma – Ni Liên",
    ])
      expect(html, text).toContain(text);
    expect(html.indexOf("lên bậc 15/08/2019")).toBeLessThan(html.indexOf("lên bậc 15/08/2020"));
    expect(html).toContain("trúng cách 01/08/2019");
    const oanh = await (await get(u(`/doan-sinh/${ids.moi}`), cookie)).text();
    expect(oanh).toContain("Nam Oanh Vũ");
    expect(await (await get(u(`/doan-sinh/${ids.binh}`), cookie)).text()).toContain(
      "Chưa phát nguyện",
    );
  });

  it("E7, E8: age and gender warnings on the detail page; none for Chung", async () => {
    const warn = await (await get(u(`/doan-sinh/${ids.binh}`), cookie)).text();
    expect(warn).toContain("Là nữ nhưng ở Đoàn Nam");
    const age = await (await get(u(`/doan-sinh/${ids.moi}`), cookie)).text();
    expect(age).not.toContain("ngoài độ tuổi");
    await owner.query(`update member set birth_date = '2000-01-01' where id = $1`, [ids.moi]);
    expect(await (await get(u(`/doan-sinh/${ids.moi}`), cookie)).text()).toContain("ngoài độ tuổi");
  });

  it("V5: 'Đủ 3 tháng, chưa phát nguyện' on detail and list; not for resting ones or with a vow", async () => {
    await owner.query(`update member set joined_on = '2020-01-01' where id in ($1, $2)`, [
      ids.an,
      ids.nghi,
    ]);
    const detail = await (await get(u(`/doan-sinh/${ids.an}`), cookie)).text();
    expect(detail).toContain("Đủ 3 tháng, chưa phát nguyện");
    expect(await (await get(u("/doan-sinh"), cookie)).text()).toContain(
      "Đủ 3 tháng, chưa phát nguyện",
    );
    expect(await (await get(u(`/doan-sinh/${ids.nghi}`), cookie)).text()).not.toContain(
      "Đủ 3 tháng",
    );
    await owner.query(`update member set vow_on = '2020-06-01' where id = $1`, [ids.an]);
    expect(await (await get(u(`/doan-sinh/${ids.an}`), cookie)).text()).not.toContain("Đủ 3 tháng");
  });

  it("V6: the parent's phone is a tel: link", async () => {
    await owner.query(`update member set guardian_phone = '0901 234 567' where id = $1`, [ids.an]);
    expect(await (await get(u(`/doan-sinh/${ids.an}`), cookie)).text()).toContain(
      'href="tel:0901234567"',
    );
  });
});

describe("table view, columns, filters, sort (PO, 08/12/2026)", () => {
  const bang = (qs = "") => get(u(`/doan-sinh?dang=bang${qs}`), cookie);

  it("the table is the default view and shows one row per person with the default horizontal columns", async () => {
    const html = await (await get(u("/doan-sinh"), cookie)).text();
    expect(html).toContain("<table");
    for (const head of [
      "STT",
      "Họ và tên",
      "Pháp danh",
      "Ngày sinh",
      "Tuổi",
      "Giới tính",
      "Đoàn",
      "Đội/Chúng/Đàn",
      "Bậc đang học",
    ])
      expect(html, head).toContain(head);
    expect(html).not.toContain("Phạm Nghỉ"); // resting ones are not in the active table
    expect(html).toContain("4 Đoàn sinh");
    expect(html).toContain('aria-current="true"');
  });

  it("remembers the view and the chosen columns for the next visit", async () => {
    const first = await bang("&cot=gia-nhap&cot=gioi-tinh");
    const cookies = first.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(cookies).toContain("ds-dang=bang");
    const again = await (await get(u("/doan-sinh"), `${cookie}; ${cookies}`)).text();
    expect(again).toContain("<table");
    expect(again).toContain("Ngày gia nhập");
    expect(again).toContain("Giới tính");
    expect(again).not.toContain("Điện thoại phụ huynh</a>");
    // Back to the list, and the table is no longer chosen.
    const back = await get(u("/doan-sinh?dang=ds"), cookie);
    expect(await back.text()).not.toContain("<table");
  });

  it("columns show dates as dd/mm/yyyy and the phone as a tel: link", async () => {
    await owner.query(
      `update member set joined_on = '2019-03-04', guardian_phone = '0901 234 567' where id = $1`,
      [ids.an],
    );
    const html = await (await bang("&cot=gia-nhap&cot=dien-thoai")).text();
    expect(html).toContain("04/03/2019");
    expect(html).toContain('href="tel:0901234567"');
  });

  it("filters by giới tính and bậc apply to the table and to the list", async () => {
    const girls = await (await bang("&gt=nu")).text();
    expect(girls).toContain("Lê Thị Bình");
    expect(girls).not.toContain("Nguyễn Văn An");
    const level = await (await get(u("/doan-sinh?bac=so_thien"), cookie)).text();
    expect(level).toContain("Nguyễn Văn An");
    expect(level).not.toContain("Lê Thị Bình");
    expect(await (await bang("&bac=nonsense")).text()).toContain("Lê Thị Bình"); // unknown value ignored
  });

  it("sorts by a column, both ways, ties by name", async () => {
    const asc = await (await bang("&sx=tuoi")).text();
    // Older first (earlier birth date): the 2012-born before the 2018-born.
    expect(asc.indexOf("Nguyễn Văn An")).toBeLessThan(asc.indexOf("Hoàng Mới"));
    const desc = await (await bang("&sx=tuoi&h=giam")).text();
    expect(desc.indexOf("Hoàng Mới")).toBeLessThan(desc.indexOf("Nguyễn Văn An"));
    expect((await bang("&sx=__proto__")).status).toBe(200);
  });

  it("A2: the table never shows another unit's people", async () => {
    const html = await (await bang()).text();
    expect(html).not.toContain("Người Đơn Vị B");
  });
});
