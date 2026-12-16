import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  MISSING_ID,
  OWNER_URL,
  resetUnits,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 011: khí mãnh list, add, edit, quantity, delete, Đoàn delete, permissions, isolation.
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

const MGR = "mgr@example.com"; // Thư ký: manages unit structure, read-only on Khí mãnh
const TREAS = "treas@example.com"; // Thủ quỹ: manages Cả đơn vị Khí mãnh
const CHARGE = "charge@example.com"; // Đoàn trưởng of Oanh Vũ
const PLAIN = "plain@example.com"; // Huynh trưởng, no Đoàn
const TRAINEE = "tapsu@example.com";
const BOTH = "both@example.com"; // Thủ quỹ of B, plain Huynh trưởng of A
let A: number;
let B: number;
let oanh: number;
let thieu: number;
let troopB: number;
let mgrId: number;
let treasId: number;
const ids = (u: number) => `/don-vi/${u}/khi-manh`;

async function seedAsset(
  unitId: number,
  o: Partial<{ name: string; troop: number | null; kind: string; q: number; loc: string }> = {},
) {
  const { rows } = await owner.query(
    `insert into asset (unit_id, troop_id, name, kind, quantity, location, saved_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [
      unitId,
      o.troop ?? null,
      o.name ?? "Trống lớn",
      o.kind ?? "ritual",
      o.q ?? 1,
      o.loc ?? null,
      unitId === A ? treasId : null,
    ],
  );
  return rows[0].id as number;
}
const rowsOf = async (u: number) =>
  (await owner.query(`select * from asset where unit_id = $1 order by id`, [u])).rows;
const valid = {
  ten: "Loa kéo",
  thuoc_ve: "",
  loai: "activity",
  so_luong: "2",
  vi_tri: "Tủ chùa",
  ghi_chu: "",
};

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", gender: "nu" });
  troopB = await seedTroop(owner, B, { name: "Đoàn B" });
  mgrId = await seedLeader(owner, A, MGR, { name: "Nguyễn Văn An", positions: ["secretary"] });
  treasId = await seedLeader(owner, A, TREAS, {
    name: "Nguyễn Văn An",
    positions: ["treasurer"],
  });
  const charge = await seedLeader(owner, A, CHARGE, { name: "Lê Phụ Trách" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1,$2,'troop_leader',$3)`,
    [A, charge, oanh],
  );
  await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, A, TRAINEE, { positions: ["trainee_leader"] });
  await seedLeader(owner, A, BOTH);
  await seedLeader(owner, B, BOTH, { positions: ["treasurer"] });
  await seedLeader(owner, B, "bmgr@example.com", { positions: ["secretary"] });
});

describe("home and list", () => {
  it("home has the Khí mãnh row for every Huynh trưởng", async () => {
    for (const e of [MGR, CHARGE, PLAIN, TRAINEE]) {
      const html = await (await get(`/don-vi/${A}`, await login(e))).text();
      expect(html).toContain(`href="/don-vi/${A}/khi-manh`);
    }
  });

  it("empty unit says so; the add button only for who may write", async () => {
    const m = await (await get(ids(A), await login(TREAS))).text();
    expect(m).toContain("Chưa có khí mãnh nào.");
    expect(m).toContain("Thêm khí mãnh");
    const p = await (await get(ids(A), await login(PLAIN))).text();
    expect(p).toContain("Chưa có khí mãnh nào.");
    expect(p).not.toContain("Thêm khí mãnh");
    const sec = await (await get(ids(A), await login(MGR))).text();
    expect(sec).not.toContain("Thêm khí mãnh");
  });

  it("default tab shows Tổng hợp toàn đơn vị; scope tabs show one Thuộc về at a time, grouped by Loại, sorted by name", async () => {
    await seedAsset(A, { name: "Trống lớn" });
    await seedAsset(A, { name: "Chuông", kind: "ritual" });
    await seedAsset(A, { name: "Loa kéo", kind: "activity" });
    await seedAsset(A, { name: "Lều", kind: "camp", troop: oanh });
    const c = await login(PLAIN);
    const overview = await (await get(ids(A), c)).text();
    expect(overview).toContain("Tổng hợp toàn đơn vị (4)");
    expect(overview).toContain("Trống lớn");
    expect(overview).toContain("Lều");
    const unitOnly = await (await get(`${ids(A)}?doan=don-vi`, c)).text();
    expect(unitOnly).toContain("Trống lớn");
    expect(unitOnly).not.toContain("Lều");
    expect(unitOnly.indexOf("Chuông")).toBeLessThan(unitOnly.indexOf("Trống lớn"));
    expect(unitOnly.indexOf("Nghi lễ")).toBeLessThan(unitOnly.indexOf("Sinh hoạt"));
    expect(unitOnly).toContain("Cả đơn vị (3)");
    expect(unitOnly).toContain("Oanh Vũ Nam (1)");
    const t = await (await get(`${ids(A)}?doan=${oanh}`, c)).text();
    expect(t).toContain("Lều");
    expect(t).not.toContain("Trống lớn");
  });

  it("searches without case or accents", async () => {
    await seedAsset(A, { name: "Trống lớn" });
    await seedAsset(A, { name: "Chuông" });
    const html = await (await get(`${ids(A)}?q=TRONG`, await login(PLAIN))).text();
    expect(html).toContain("Trống lớn");
    expect(html).not.toContain("Chuông");
  });

  it("who saved last: on the edit page and as a row tooltip, not as a column; a deleted Huynh trưởng leaves a placeholder", async () => {
    const id = await seedAsset(A);
    const list = await (await get(ids(A), await login(PLAIN))).text();
    expect(list).toContain('title="Sửa lần cuối: Nguyễn Văn An');
    expect(list).not.toContain("Sửa lần cuối</th>");
    expect(await (await get(`${ids(A)}/${id}`, await login(TREAS))).text()).toContain(
      "Sửa lần cuối: Nguyễn Văn An",
    );
    await owner.query(`update asset set saved_by = null where unit_id = $1`, [A]);
    expect(await (await get(ids(A), await login(PLAIN))).text()).toContain("(người đã xóa)");
  });

  it("a Huynh trưởng without right sees no edit controls", async () => {
    await seedAsset(A);
    const html = await (await get(`${ids(A)}?doan=don-vi`, await login(PLAIN))).text();
    expect(html).not.toContain("/so-luong");
    expect(html).not.toContain('name="ten_');
    expect(html).not.toContain("/xoa");
    expect(html).toContain("Bạn chỉ xem được");
  });

  it("an unknown or foreign Đoàn tab falls back to Cả đơn vị", async () => {
    await seedAsset(A);
    const html = await (await get(`${ids(A)}?doan=${troopB}`, await login(MGR))).text();
    expect(html).toContain("Trống lớn");
  });
});

describe("add", () => {
  it("Thủ quỹ adds for Cả đơn vị (refused for Đoàn); Đoàn trưởng adds for own Đoàn; who saved is recorded", async () => {
    const c = await login(TREAS);
    expect((await post(`${ids(A)}/them`, c, valid)).status).toBe(303);
    expect((await post(`${ids(A)}/them`, c, { ...valid, ten: "Lều", thuoc_ve: oanh })).status).toBe(
      403,
    );
    expect(
      (await post(`${ids(A)}/them`, await login(CHARGE), { ...valid, ten: "Lều", thuoc_ve: oanh }))
        .status,
    ).toBe(303);
    const r = await rowsOf(A);
    expect(r).toMatchObject([
      {
        name: "Loa kéo",
        troop_id: null,
        kind: "activity",
        quantity: 2,
        location: "Tủ chùa",
        note: null,
        saved_by: treasId,
      },
      { name: "Lều", troop_id: oanh },
    ]);
  });

  it("the form opens on the tab it came from", async () => {
    const html = await (await get(`${ids(A)}/them?doan=${oanh}`, await login(CHARGE))).text();
    expect(html).toMatch(new RegExp(`<option value="${oanh}" selected`));
  });

  it("bad input: not saved, fields named, input kept", async () => {
    const res = await post(`${ids(A)}/them`, await login(TREAS), {
      ...valid,
      ten: " ",
      so_luong: "2,5",
      vi_tri: "Kho sau chùa",
    });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Nhập tên khí mãnh.");
    expect(html).toContain("Số lượng phải là số nguyên từ 0");
    expect(html).toContain("Kho sau chùa");
    expect(await rowsOf(A)).toHaveLength(0);
  });

  it("Thuộc về of another unit is refused, nothing saved", async () => {
    const res = await post(`${ids(A)}/them`, await login(TREAS), { ...valid, thuoc_ve: troopB });
    expect(res.status).toBe(400);
    expect(await rowsOf(A)).toHaveLength(0);
    expect(await rowsOf(B)).toHaveLength(0);
  });

  it("in charge of Oanh Vũ adds only there; the form offers only that Đoàn", async () => {
    const c = await login(CHARGE);
    const html = await (await get(`${ids(A)}/them`, c)).text();
    expect(html).not.toContain("Cả đơn vị");
    expect(html).not.toContain("Thiếu Nữ");
    expect(html).toContain("Oanh Vũ Nam");
    expect((await post(`${ids(A)}/them`, c, { ...valid, thuoc_ve: oanh })).status).toBe(303);
    expect((await post(`${ids(A)}/them`, c, { ...valid, thuoc_ve: thieu })).status).toBe(403);
    expect((await post(`${ids(A)}/them`, c, { ...valid, thuoc_ve: "" })).status).toBe(403);
    expect(await rowsOf(A)).toHaveLength(1);
  });

  it.each([PLAIN, TRAINEE])("%s cannot add, page or direct post", async (e) => {
    const c = await login(e);
    expect((await get(`${ids(A)}/them`, c)).status).toBe(403);
    expect((await post(`${ids(A)}/them`, c, valid)).status).toBe(403);
    expect(await rowsOf(A)).toHaveLength(0);
  });
});

describe("edit, quantity, table save, delete", () => {
  it("edit saves unit asset by Thủ quỹ and stamps who and when", async () => {
    const id = await seedAsset(A, { q: 1 });
    await owner.query(`update asset set saved_at = '2020-01-01', saved_by = null`);
    const c = await login(TREAS);
    expect(await (await get(`${ids(A)}/${id}`, c)).text()).toContain('value="Trống lớn"');
    const res = await post(`${ids(A)}/${id}`, c, {
      ...valid,
      ten: "Trống to",
      thuoc_ve: "",
      so_luong: "3",
    });
    expect(res.status).toBe(303);
    const [r] = await rowsOf(A);
    expect(r).toMatchObject({ name: "Trống to", troop_id: null, quantity: 3, saved_by: treasId });
    expect(r.saved_at.getFullYear()).toBeGreaterThan(2020);
  });

  it("edit with bad input keeps the old row and re-shows what was typed", async () => {
    const id = await seedAsset(A);
    const res = await post(`${ids(A)}/${id}`, await login(TREAS), {
      ...valid,
      ten: "Mới",
      so_luong: "-1",
    });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain('value="Mới"');
    expect((await rowsOf(A))[0]).toMatchObject({ name: "Trống lớn", quantity: 1 });
  });

  it("+ and − change the quantity at once, never below 0; typing sets it", async () => {
    const id = await seedAsset(A, { q: 1 });
    const c = await login(TREAS);
    await post(`${ids(A)}/${id}/so-luong?buoc=1`, c, { so_luong: "1" });
    expect((await rowsOf(A))[0].quantity).toBe(2);
    await post(`${ids(A)}/${id}/so-luong?buoc=-1`, c, { so_luong: "2" });
    await post(`${ids(A)}/${id}/so-luong?buoc=-1`, c, { so_luong: "1" });
    await post(`${ids(A)}/${id}/so-luong?buoc=-1`, c, { so_luong: "0" });
    expect((await rowsOf(A))[0].quantity).toBe(0);
    await post(`${ids(A)}/${id}/so-luong`, c, { so_luong: "30" });
    expect((await rowsOf(A))[0]).toMatchObject({ quantity: 30, saved_by: treasId });
    await post(`${ids(A)}/${id}/so-luong`, c, { so_luong: "abc" });
    expect((await rowsOf(A))[0].quantity).toBe(30);
  });

  it("table save writes only changed rows and shows the count", async () => {
    const a = await seedAsset(A, { name: "Chuông", q: 1 });
    const b = await seedAsset(A, { name: "Trống", q: 2 });
    await owner.query(`update asset set saved_at = '2020-01-01', saved_by = null`);
    const row = (id: number, f: Form) => ({
      [`ten_${id}`]: f.ten ?? "",
      [`loai_${id}`]: "ritual",
      [`so_luong_${id}`]: f.q ?? "",
      [`vi_tri_${id}`]: "",
      [`ghi_chu_${id}`]: "",
    });
    const res = await post(`${ids(A)}/luu`, await login(TREAS), {
      q: "",
      ...row(a, { ten: "Chuông", q: "5" }),
      ...row(b, { ten: "Trống", q: "2" }),
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("da-luu=1");
    const r = await rowsOf(A);
    expect(r[0]).toMatchObject({ quantity: 5, saved_by: treasId });
    expect(r[1]).toMatchObject({ quantity: 2, saved_by: null });
  });

  it("table save with one bad cell saves nothing, marks the cell, keeps input", async () => {
    const a = await seedAsset(A, { name: "Chuông", q: 1 });
    const b = await seedAsset(A, { name: "Trống", q: 2 });
    const f = (id: number, q: string) => ({
      [`ten_${id}`]: "Đổi",
      [`loai_${id}`]: "ritual",
      [`so_luong_${id}`]: q,
      [`vi_tri_${id}`]: "",
      [`ghi_chu_${id}`]: "",
    });
    const res = await post(`${ids(A)}/luu`, await login(TREAS), { ...f(a, "9"), ...f(b, "x") });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Số lượng phải là số nguyên");
    expect(html).toContain('value="9"');
    expect((await rowsOf(A)).map((r) => r.quantity)).toEqual([1, 2]);
  });

  it("delete asks first, then removes", async () => {
    const id = await seedAsset(A);
    const c = await login(TREAS);
    expect(await (await get(`${ids(A)}/${id}/xoa`, c)).text()).toContain(
      "Xóa hẳn, không hoàn lại được",
    );
    expect(await rowsOf(A)).toHaveLength(1);
    expect((await post(`${ids(A)}/${id}/xoa`, c)).status).toBe(303);
    expect(await rowsOf(A)).toHaveLength(0);
  });

  it("no right: every write refused, also by direct post", async () => {
    const id = await seedAsset(A);
    for (const e of [PLAIN, TRAINEE]) {
      const c = await login(e);
      expect((await get(`${ids(A)}/${id}`, c)).status).toBe(403);
      expect((await post(`${ids(A)}/${id}`, c, valid)).status).toBe(403);
      expect((await post(`${ids(A)}/${id}/so-luong?buoc=1`, c)).status).toBe(403);
      expect((await get(`${ids(A)}/${id}/xoa`, c)).status).toBe(403);
      expect((await post(`${ids(A)}/${id}/xoa`, c)).status).toBe(403);
      expect((await post(`${ids(A)}/luu`, c, { [`ten_${id}`]: "x" })).status).toBe(403);
    }
    expect((await rowsOf(A))[0]).toMatchObject({ name: "Trống lớn", quantity: 1 });
  });

  it("in charge of Oanh Vũ: own Đoàn's yes; another Đoàn's and Cả đơn vị's no; cannot move there", async () => {
    const own = await seedAsset(A, { troop: oanh, name: "Lều" });
    const other = await seedAsset(A, { troop: thieu, name: "Bàn" });
    const whole = await seedAsset(A, { name: "Trống" });
    const c = await login(CHARGE);
    expect((await post(`${ids(A)}/${own}/so-luong?buoc=1`, c)).status).toBe(303);
    for (const id of [other, whole]) {
      expect((await post(`${ids(A)}/${id}`, c, { ...valid, thuoc_ve: oanh })).status).toBe(403);
      expect((await post(`${ids(A)}/${id}/so-luong?buoc=1`, c)).status).toBe(403);
      expect((await post(`${ids(A)}/${id}/xoa`, c)).status).toBe(403);
      expect(
        (
          await post(`${ids(A)}/luu`, c, {
            [`ten_${id}`]: "x",
            [`loai_${id}`]: "ritual",
            [`so_luong_${id}`]: "1",
          })
        ).status,
      ).toBe(403);
    }
    expect((await post(`${ids(A)}/${own}`, c, { ...valid, thuoc_ve: thieu })).status).toBe(403);
    expect((await post(`${ids(A)}/${own}`, c, { ...valid, thuoc_ve: "" })).status).toBe(403);
    expect((await rowsOf(A)).map((r) => [r.troop_id, r.quantity])).toEqual([
      [oanh, 2],
      [thieu, 1],
      [null, 1],
    ]);
  });
});

describe("isolation between units", () => {
  it("unit A user cannot see or touch unit B's assets, by path or id", async () => {
    const bid = await seedAsset(B, { name: "Của B" });
    const c = await login(TREAS);
    expect((await get(ids(B), c)).status).toBe(302); // not a member of B
    expect((await post(`${ids(B)}/them`, c, valid)).status).toBe(302);
    // an id of B through A's own URL: not found
    expect((await get(`${ids(A)}/${bid}`, c)).status).toBe(404);
    expect((await post(`${ids(A)}/${bid}`, c, valid)).status).toBe(404);
    expect((await post(`${ids(A)}/${bid}/so-luong?buoc=1`, c)).status).toBe(404);
    expect((await post(`${ids(A)}/${bid}/xoa`, c)).status).toBe(404);
    expect(
      (
        await post(`${ids(A)}/luu`, c, {
          [`ten_${bid}`]: "x",
          [`loai_${bid}`]: "ritual",
          [`so_luong_${bid}`]: "1",
        })
      ).status,
    ).toBe(404);
    expect((await rowsOf(B))[0]).toMatchObject({ name: "Của B", quantity: 1 });
    expect((await get(`${ids(A)}/${MISSING_ID}`, c)).status).toBe(404);
  });

  it("a member of both units: the open unit decides (ADR 0006)", async () => {
    const aid = await seedAsset(A, { name: "Của A" });
    const c = await login(BOTH); // plain in A, Thường vụ in B
    expect((await post(`${ids(A)}/${aid}/so-luong?buoc=1`, c)).status).toBe(403);
    expect((await post(`${ids(B)}/them`, c, valid)).status).toBe(303);
    expect((await rowsOf(A))[0].quantity).toBe(1);
  });

  it("the database refuses a Đoàn of another unit and bad values", async () => {
    await expect(
      owner.query(`insert into asset (unit_id, troop_id, name, kind) values ($1,$2,'x','other')`, [
        A,
        troopB,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      owner.query(`insert into asset (unit_id, name, kind, quantity) values ($1,'x','other',-1)`, [
        A,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      owner.query(`insert into asset (unit_id, name, kind) values ($1,'x','zzz')`, [A]),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      owner.query(`insert into asset (unit_id, name, kind) values ($1,'  ','other')`, [A]),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("Đoàn delete and unit delete", () => {
  it("asks where the assets go; default Cả đơn vị; none lost", async () => {
    await seedAsset(A, { troop: thieu, name: "Bàn" });
    await seedAsset(A, { troop: thieu, name: "Ghế" });
    const c = await login(MGR);
    const html = await (await get(`/don-vi/${A}/doan/${thieu}/xoa`, c)).text();
    expect(html).toContain("Chuyển 2 khí mãnh sang");
    expect(html).toContain("Oanh Vũ Nam");
    expect((await post(`/don-vi/${A}/doan/${thieu}/xoa`, c, { chuyen_den: "" })).status).toBe(303);
    expect((await rowsOf(A)).map((r) => r.troop_id)).toEqual([null, null]);
  });

  it("can move them to another Đoàn", async () => {
    await seedAsset(A, { troop: thieu });
    expect(
      (await post(`/don-vi/${A}/doan/${thieu}/xoa`, await login(MGR), { chuyen_den: oanh })).status,
    ).toBe(303);
    expect((await rowsOf(A))[0].troop_id).toBe(oanh);
  });

  it("a bad target (itself, another unit's Đoàn) is refused and nothing is deleted", async () => {
    await seedAsset(A, { troop: thieu });
    const c = await login(MGR);
    for (const to of [thieu, troopB, "abc"])
      expect((await post(`/don-vi/${A}/doan/${thieu}/xoa`, c, { chuyen_den: to })).status).toBe(
        400,
      );
    expect((await owner.query(`select 1 from troop where id = $1`, [thieu])).rowCount).toBe(1);
    expect((await rowsOf(A))[0].troop_id).toBe(thieu);
  });

  it("a Đoàn without assets deletes as before", async () => {
    const c = await login(MGR);
    expect(await (await get(`/don-vi/${A}/doan/${thieu}/xoa`, c)).text()).not.toContain("khí mãnh");
    expect((await post(`/don-vi/${A}/doan/${thieu}/xoa`, c)).status).toBe(303);
  });

  it("backstop: deleting a Đoàn straight in the database keeps its assets as Cả đơn vị", async () => {
    await seedAsset(A, { troop: thieu });
    await owner.query(`delete from troop where id = $1`, [thieu]);
    expect((await rowsOf(A))[0].troop_id).toBeNull();
  });

  it("deleting a Huynh trưởng keeps the asset and drops the name", async () => {
    const id = await seedAsset(A);
    await owner.query(`update asset set saved_by = $1 where id = $2`, [mgrId, id]);
    await owner.query(`delete from account where member_id = $1`, [mgrId]);
    await owner.query(`delete from "position" where member_id = $1`, [mgrId]);
    await owner.query(`delete from member where id = $1`, [mgrId]);
    expect((await rowsOf(A))[0].saved_by).toBeNull();
  });

  it("waiting unit: every asset page redirects to the delete page, no asset writes", async () => {
    const id = await seedAsset(A);
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [A]);
    const c = await login(MGR);
    for (const res of [
      await get(ids(A), c),
      await post(`${ids(A)}/them`, c, valid),
      await post(`${ids(A)}/${id}/so-luong?buoc=1`, c),
      await post(`${ids(A)}/${id}/xoa`, c),
    ])
      expect(res.headers.get("location")).toBe(`/don-vi/${A}/xoa`);
    const l = await get(ids(A), await login(PLAIN));
    expect(l.status).toBe(423);
    expect(await rowsOf(A)).toHaveLength(1);
    expect((await rowsOf(A))[0].quantity).toBe(1);
  });
});
