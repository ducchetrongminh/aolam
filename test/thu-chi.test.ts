import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  formBody,
  OWNER_URL,
  resetUnits,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 023: Simple finance book for treasurer (Quỹ hiện còn + sổ theo hoạt động).
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };

let owner: pg.Client;
let A: number;
let B: number;
let t1: number;
let treasurerId: number;
let sess: {
  treasurer: string;
  admin: string;
  secretary: string;
  chief: string;
  plain: string;
  other: string;
};

const TREASURER = "treasurer@example.com";
const ADMIN = "admin@example.com";
const SECRETARY = "secretary@example.com";
const CHIEF = "chief@example.com";
const PLAIN = "plain@example.com";
const OTHER = "other@example.com";

const u = (p = "", unitId = A) => `/don-vi/${unitId}${p}`;
const get = (path: string, cookie = "") =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);
const post = (path: string, cookie: string, form: Record<string, string | number> = {}) =>
  app.request(
    `http://localhost${path}`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
      body: formBody(form),
      redirect: "manual",
    },
    env,
  );

async function login(email: string): Promise<string> {
  const res = await get(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});

afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "GĐPT Thu Chi");
  B = await seedUnit(owner, "GĐPT Đơn Vị B");
  t1 = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });

  treasurerId = await seedLeader(owner, A, TREASURER, {
    name: "Thủ Quỹ",
    positions: ["treasurer"],
  });
  await seedLeader(owner, A, ADMIN, { name: "Quản Trị", admin: true });
  await seedLeader(owner, A, SECRETARY, { name: "Thư Ký", positions: ["secretary"] });
  const chiefId = await seedLeader(owner, A, CHIEF, { name: "Đoàn Trưởng" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, chiefId, t1],
  );
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng Thường" });
  await seedLeader(owner, B, OTHER, { name: "Thủ Quỹ B", positions: ["treasurer"] });

  sess = {
    treasurer: await login(TREASURER),
    admin: await login(ADMIN),
    secretary: await login(SECRETARY),
    chief: await login(CHIEF),
    plain: await login(PLAIN),
    other: await login(OTHER),
  };
});

describe("Main fund book, balance math, and non-mutating GET (AC1, AC2)", () => {
  it("shows the Thu chi tile on unit home and does not insert rows on GET /thu-chi", async () => {
    const homeHtml = await (await get(u("/"), sess.plain)).text();
    expect(homeHtml).toContain(`href="${u("/thu-chi")}"`);
    expect(homeHtml).toContain("Thu chi");

    const res = await get(u("/thu-chi"), sess.plain);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Quỹ hiện còn");
    expect(html).not.toContain("Ghi thu / chi");

    // GET must never mutate the database
    const count = (
      await owner.query(`select count(*)::int as n from finance_book where unit_id = $1`, [A])
    ).rows[0].n;
    expect(count).toBe(0);
  });

  it("lazily creates the main book on POST, calculates balance accurately, filters, edits, and deletes entries", async () => {
    // Set opening balance = 1,000,000
    const openRes = await post(u("/thu-chi/quy-chinh/sua"), sess.treasurer, {
      opening_balance: "1.000.000",
      note: "Quỹ chuyển giao đầu năm 2026",
    });
    expect(openRes.status).toBe(303);

    const mainId = (
      await owner.query(`select id from finance_book where unit_id = $1 and kind = 'main'`, [A])
    ).rows[0].id as number;

    // Add income +500,000
    const incRes = await post(u(`/thu-chi/${mainId}/them`), sess.treasurer, {
      entry_on: "10/12/2026",
      kind: "income",
      amount: "500000",
      description: "Thu đoàn phí tháng 12",
      category: "dues",
      counterparty: "Các Đoàn",
      note: "Đủ 4 Đoàn",
    });
    expect(incRes.status).toBe(303);

    // Add expense -320,000
    const expRes = await post(u(`/thu-chi/${mainId}/them`), sess.treasurer, {
      entry_on: "12/12/2026",
      kind: "expense",
      amount: "320000",
      description: "Mua giấy màu và bút lông",
      category: "asset",
      counterparty: "Nhà sách",
      note: "",
    });
    expect(expRes.status).toBe(303);

    // Every leader sees accurate balance: 1,000,000 + 500,000 - 320,000 = 1,180,000 đ
    const viewHtml = await (await get(u("/thu-chi"), sess.plain)).text();
    expect(viewHtml).toContain("1.000.000 đ");
    expect(viewHtml).toContain("+500.000 đ");
    expect(viewHtml).toContain("−320.000 đ");
    expect(viewHtml).toContain("1.180.000 đ");

    // Accent-insensitive search & kind filter + desktop view cookie
    const filteredHtml = await (
      await get(u("/thu-chi?loai=expense&q=but+long"), sess.plain)
    ).text();
    expect(filteredHtml).toContain("Mua giấy màu và bút lông");
    expect(filteredHtml).not.toContain("Thu đoàn phí tháng 12");

    const toggleRes = await get(u("/thu-chi?dang=ds"), sess.plain);
    expect(toggleRes.headers.get("set-cookie")).toContain("tc-dang=ds");

    // Edit & 2-step delete entry
    const entryId = (
      await owner.query(`select id from finance_entry where book_id = $1 and kind = 'expense'`, [
        mainId,
      ])
    ).rows[0].id as number;
    const editRes = await post(u(`/thu-chi/${mainId}/khoan/${entryId}/sua`), sess.treasurer, {
      entry_on: "12/12/2026",
      kind: "expense",
      amount: "300000",
      description: "Mua giấy màu Oanh Vũ",
      category: "asset",
      counterparty: "Nhà sách",
      note: "",
    });
    expect(editRes.status).toBe(303);

    const confirmHtml = await (
      await get(u(`/thu-chi/${mainId}/khoan/${entryId}/xoa`), sess.treasurer)
    ).text();
    expect(confirmHtml).toContain("Xóa khoản thu chi này?");
    expect(confirmHtml).toContain("Mua giấy màu Oanh Vũ");

    const delRes = await post(u(`/thu-chi/${mainId}/khoan/${entryId}/xoa`), sess.treasurer);
    expect(delRes.status).toBe(303);
    expect(
      (
        await owner.query(`select count(*)::int as n from finance_entry where book_id = $1`, [
          mainId,
        ])
      ).rows[0].n,
    ).toBe(1);

    // Main book cannot be deleted (409)
    expect((await get(u(`/thu-chi/${mainId}/xoa`), sess.treasurer)).status).toBe(409);
    expect((await post(u(`/thu-chi/${mainId}/xoa`), sess.treasurer)).status).toBe(409);
  });

  it("supports creating, updating, and 2-step deleting an activity finance book", async () => {
    const createRes = await post(u("/thu-chi/so/moi"), sess.admin, {
      title: "Trại hè Lam Viên 2026",
      opening_balance: "2000000",
      note: "Ứng từ quỹ đơn vị",
    });
    expect(createRes.status).toBe(303);
    const bookId = (
      await owner.query(`select id from finance_book where unit_id = $1 and kind = 'activity'`, [A])
    ).rows[0].id as number;

    await post(u(`/thu-chi/${bookId}/them`), sess.treasurer, {
      entry_on: "15/12/2026",
      kind: "expense",
      amount: "750000",
      description: "Thuê xe chở lều trại",
      category: "activity",
      counterparty: "Nhà xe",
    });

    const pageHtml = await (await get(u(`/thu-chi/${bookId}`), sess.secretary)).text();
    expect(pageHtml).toContain("Trại hè Lam Viên 2026");
    expect(pageHtml).toContain("1.250.000 đ");

    const confirmHtml = await (await get(u(`/thu-chi/${bookId}/xoa`), sess.treasurer)).text();
    expect(confirmHtml).toContain("Xóa sổ này sẽ xóa luôn 1 khoản thu chi bên trong");

    const delRes = await post(u(`/thu-chi/${bookId}/xoa`), sess.treasurer);
    expect(delRes.status).toBe(303);
    expect(
      (await owner.query(`select count(*)::int as n from finance_book where id = $1`, [bookId]))
        .rows[0].n,
    ).toBe(0);
  });

  it("validates bad inputs with 422", async () => {
    const badBook = await post(u("/thu-chi/so/moi"), sess.treasurer, {
      title: "",
      opening_balance: "abc",
    });
    expect(badBook.status).toBe(422);

    const badEntry = await post(u("/thu-chi/quy-chinh/them"), sess.treasurer, {
      entry_on: "99/99/2026",
      kind: "income",
      amount: "0",
      description: "",
      category: "other",
    });
    expect(badEntry.status).toBe(422);
    const html = await badEntry.text();
    expect(html).toContain("Hãy nhập số tiền nguyên dương hợp lệ");
    expect(html).toContain("Hãy nhập nội dung khoản thu / chi.");
  });
});

describe("RBAC, RLS isolation, and leader deletion preservation (AC3, AC5)", () => {
  it("refuses write access for secretary, troop chief, and plain leader, and isolates other units", async () => {
    await post(u("/thu-chi/quy-chinh/them"), sess.treasurer, {
      entry_on: "10/12/2026",
      kind: "income",
      amount: "100000",
      description: "Khoản quỹ đơn vị A",
      category: "donation",
    });
    const bookId = (await owner.query(`select id from finance_book where unit_id = $1`, [A]))
      .rows[0].id as number;
    const entryId = (await owner.query(`select id from finance_entry where unit_id = $1`, [A]))
      .rows[0].id as number;

    for (const viewer of [sess.secretary, sess.chief, sess.plain]) {
      expect((await get(u("/thu-chi"), viewer)).status).toBe(200);
      expect((await get(u("/thu-chi/so/moi"), viewer)).status).toBe(403);
      expect((await post(u("/thu-chi/so/moi"), viewer, { title: "Hack" })).status).toBe(403);
      expect(
        (await post(u("/thu-chi/quy-chinh/sua"), viewer, { opening_balance: "999" })).status,
      ).toBe(403);
      expect((await post(u("/thu-chi/quy-chinh/them"), viewer, { amount: "100" })).status).toBe(
        403,
      );
      expect(
        (await post(u(`/thu-chi/${bookId}/sua`), viewer, { opening_balance: "999" })).status,
      ).toBe(403);
      expect((await post(u(`/thu-chi/${bookId}/xoa`), viewer)).status).toBe(403);
      expect((await post(u(`/thu-chi/${bookId}/them`), viewer, { amount: "100" })).status).toBe(
        403,
      );
      expect(
        (await post(u(`/thu-chi/${bookId}/khoan/${entryId}/sua`), viewer, { amount: "100" }))
          .status,
      ).toBe(403);
      expect((await post(u(`/thu-chi/${bookId}/khoan/${entryId}/xoa`), viewer)).status).toBe(403);
    }

    // Unit B cannot read Unit A's book or entry
    const bHtml = await (await get(u("/thu-chi", B), sess.other)).text();
    expect(bHtml).not.toContain("Khoản quỹ đơn vị A");
    expect((await get(u(`/thu-chi/${bookId}`, B), sess.other)).status).toBe(404);

    // Deleting the leader who recorded the entry preserves the entry with saved_by = null
    await owner.query(`delete from member where id = $1`, [treasurerId]);
    const kept = (
      await owner.query(`select description, saved_by from finance_entry where id = $1`, [entryId])
    ).rows[0];
    expect(kept).toEqual({ description: "Khoản quỹ đơn vị A", saved_by: null });
  });
});
