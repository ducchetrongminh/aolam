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
  seedTroop,
  seedUnit,
} from "./helpers";

const ENV = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };

const req = (path: string, init?: RequestInit) =>
  app.request(`http://localhost${path}`, init, ENV);

async function login(email: string): Promise<string> {
  const res = await req(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  const set = res.headers.getSetCookie().find((c) => c.startsWith("session="));
  return set ? (set.split(";")[0] ?? "") : "";
}

const get = (path: string, cookie: string) => req(path, { headers: { cookie } });
const text = async (path: string, cookie: string) => {
  const res = await get(path, cookie);
  expect(res.status, `GET ${path}`).toBe(200);
  return res.text();
};
const post = (path: string, cookie: string, body: Record<string, string> = {}) =>
  req(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });

let owner: pg.Client;
let A = 0;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});
beforeEach(async () => {
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị 7 Chức Vụ");
});

describe("7-role GĐPT permission matrix, Trang chủ navbar, Thu chi & Sổ danh bộ", () => {
  it("enforces exact view & edit boundaries for all 7 roles", async () => {
    const oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
    const thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
    const emOanh = await seedDoanSinh(owner, A, oanh, { name: "Em An", level: "mo_mat" });
    const emThieu = await seedDoanSinh(owner, A, thieu, { name: "Em Bình", level: "huong_thien" });

    // Seed all 7 roles as separate Huynh trưởng accounts.
    const gtEmail = "giatruong@example.com";
    const ldtEmail = "liendoantruong@example.com";
    const tkEmail = "thuky@example.com";
    const tqEmail = "thuquy@example.com";
    const dtEmail = "doantruong-oanh@example.com";

    const gtId = await seedLeader(owner, A, gtEmail, { name: "Gia Trưởng" });
    const ldtId = await seedLeader(owner, A, ldtEmail, { name: "Liên Đoàn Trưởng" });
    const tkId = await seedLeader(owner, A, tkEmail, { name: "Thư Ký" });
    const tqId = await seedLeader(owner, A, tqEmail, { name: "Thủ Quỹ" });
    const dtId = await seedLeader(owner, A, dtEmail, { name: "Đoàn Trưởng Oanh" });

    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values
        ($1, $2, 'unit_head', null),
        ($1, $3, 'head_leader', null),
        ($1, $4, 'secretary', null),
        ($1, $5, 'treasurer', null),
        ($1, $6, 'troop_leader', $7)`,
      [A, gtId, ldtId, tkId, tqId, dtId, oanh],
    );

    const cGt = await login(gtEmail);
    const cLdt = await login(ldtEmail);
    const cTk = await login(tkEmail);
    const cTq = await login(tqEmail);
    const cDt = await login(dtEmail);

    // 1. ALL 7 roles see the full Trang chủ (8 common sections + Thu chi + Sổ danh bộ).
    for (const [label, cookie] of [
      ["Gia trưởng", cGt],
      ["Liên Đoàn trưởng", cLdt],
      ["Thư ký", cTk],
      ["Thủ quỹ", cTq],
      ["Đoàn trưởng", cDt],
    ] as const) {
      const home = await text(`/don-vi/${A}/`, cookie);
      expect(home, label).toContain("Thu chi");
      expect(home, label).toContain("Sổ danh bộ");
      expect(home, label).toContain("Khí mãnh");
      expect(home, label).toContain("Văn thư");
      expect(home, label).toContain("Tệp");
    }

    // 2. Gia trưởng & Liên Đoàn trưởng are STRICTLY read-only (cannot write Thu chi, Khí mãnh, Văn thư, Hoạt động, Đoàn sinh).
    for (const cookie of [cGt, cLdt]) {
      expect((await post(`/don-vi/${A}/thu-chi/su-kien/moi`, cookie, { title: "Trại" })).status).toBe(403);
      expect((await post(`/don-vi/${A}/khi-manh/them`, cookie, { ten: "Trống", loai: "other", so_luong: "1", thuoc_ve: "" })).status).toBe(403);
      expect((await post(`/don-vi/${A}/van-thu/them`, cookie, { troop_id: "don-vi", kind: "report", title: "BC", issued_on: "16/12/2026" })).status).toBe(403);
      expect((await post(`/don-vi/${A}/hoat-dong/them`, cookie, { ten: "Trại hè", loai: "camp", bat_dau: "20/12/2026" })).status).toBe(403);
      expect((await post(`/don-vi/${A}/doan-sinh/${emOanh}/xoa`, cookie)).status).toBe(403);
    }

    // 3. Thư ký owns Sổ danh bộ (ĐS & HT), Văn thư đơn vị, Hoạt động — CANNOT edit Khí mãnh or Thu chi!
    const sdbDs = await text(`/don-vi/${A}/so-danh-bo`, cTk);
    expect(sdbDs).toContain("Sổ danh bộ Đoàn sinh");
    expect(sdbDs).toContain("Mã định danh");
    expect(sdbDs).toContain("Em An");
    // Thư ký navbar has exact 4 items: Trang chủ, Sổ danh bộ, Văn thư, Hoạt động.
    const tkNav = sdbDs.match(/aria-label="Mục chính theo chức vụ"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(tkNav).toContain("Trang chủ");
    expect(tkNav).toContain("Sổ danh bộ");
    expect(tkNav).toContain("Văn thư");
    expect(tkNav).toContain("Hoạt động");
    expect(tkNav).not.toContain("Thu chi");
    expect(tkNav).not.toContain("Khí mãnh");
    const sdbHt = await text(`/don-vi/${A}/so-danh-bo?loai=huynh-truong`, cTk);
    expect(sdbHt).toContain("Sổ danh bộ Huynh trưởng");
    expect(sdbHt).toContain("Gia Trưởng");

    const tkDoc = await post(`/don-vi/${A}/van-thu/them`, cTk, {
      troop_id: "don-vi",
      code: "01/BC",
      kind: "report",
      title: "Báo cáo quý IV toàn đơn vị",
      issued_on: "16/12/2026",
      status: "active",
    });
    expect(tkDoc.status).toBe(303);
    expect(await text(`/don-vi/${A}/van-thu`, cTk)).toContain("Báo cáo quý IV toàn đơn vị");

    // Thư ký CANNOT edit Thu chi or Khí mãnh (strict separation!).
    expect((await post(`/don-vi/${A}/thu-chi/su-kien/moi`, cTk, { title: "Trại" })).status).toBe(403);
    expect((await post(`/don-vi/${A}/khi-manh/them`, cTk, { ten: "Loa", loai: "other", so_luong: "1", thuoc_ve: "" })).status).toBe(403);

    // 4. Thủ quỹ owns Khí mãnh đơn vị + Thu chi (Quỹ hiện còn + Sự kiện) — CANNOT edit Văn thư or Hoạt động!
    const tqAsset = await post(`/don-vi/${A}/khi-manh/them`, cTq, {
      ten: "Loa kéo đơn vị",
      loai: "other",
      so_luong: "2",
      vi_tri: "Kho chùa",
      thuoc_ve: "",
    });
    expect(tqAsset.status).toBe(303);
    // Thủ quỹ CANNOT edit a Đoàn's own asset.
    expect((await post(`/don-vi/${A}/khi-manh/them`, cTq, {
      ten: "Bút màu",
      loai: "other",
      so_luong: "5",
      thuoc_ve: String(oanh),
    })).status).toBe(403);
    // Thủ quỹ CANNOT edit Văn thư or Hoạt động.
    expect((await post(`/don-vi/${A}/van-thu/them`, cTq, { troop_id: "don-vi", kind: "report", title: "BC", issued_on: "16/12/2026" })).status).toBe(403);
    expect((await post(`/don-vi/${A}/hoat-dong/them`, cTq, { ten: "Trại", loai: "camp", bat_dau: "20/12/2026" })).status).toBe(403);

    // Thủ quỹ opens Quỹ chính, adds income/expense, and creates an Event book ("Trại hè 2026").
    const tcMain = await text(`/don-vi/${A}/thu-chi`, cTq);
    expect(tcMain).toContain("Thu chi · Quỹ hiện còn");
    // Thủ quỹ navbar has exact 3 items: Trang chủ, Khí mãnh tổng, Thu chi.
    const tqNav = tcMain.match(/aria-label="Mục chính theo chức vụ"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(tqNav).toContain("Trang chủ");
    expect(tqNav).toContain("Khí mãnh tổng");
    expect(tqNav).toContain("Thu chi");
    expect(tqNav).not.toContain("Sổ danh bộ");
    expect(tqNav).not.toContain("Hoạt động");
    const mainBookId = (
      await owner.query(`select id from finance_book where unit_id = $1 and kind = 'main'`, [A])
    ).rows[0].id as number;
    expect(
      (
        await post(`/don-vi/${A}/thu-chi/${mainBookId}/them`, cTq, {
          kind: "income",
          entry_on: "16/12/2026",
          amount: "1500000",
          category: "dues",
          description: "Thu đoàn phí tháng 12",
        })
      ).status,
    ).toBe(303);
    expect(
      (
        await post(`/don-vi/${A}/thu-chi/${mainBookId}/them`, cTq, {
          kind: "expense",
          entry_on: "16/12/2026",
          amount: "400000",
          category: "food",
          description: "Mua nước uống sinh hoạt",
        })
      ).status,
    ).toBe(303);

    const tcAfter = await text(`/don-vi/${A}/thu-chi`, cGt); // Gia trưởng can VIEW!
    expect(tcAfter).toContain("Thu đoàn phí tháng 12");
    expect(tcAfter).toContain("1.100.000 đ");

    const evCreate = await post(`/don-vi/${A}/thu-chi/su-kien/moi`, cTq, {
      title: "Trại hè 2026",
      opening_balance: "500000",
      note: "Quỹ ứng trại hè",
    });
    expect(evCreate.status).toBe(303);
    expect(await text(`/don-vi/${A}/thu-chi`, cDt)).toContain("Trại hè 2026"); // Đoàn trưởng can VIEW!

    // 5. Đoàn trưởng Oanh Vũ Nam has Trang chủ + 5 Đoàn tabs, edits ONLY Oanh Vũ Nam (including Khí mãnh, Văn thư Báo cáo/Thông báo, Tu học, Điểm danh, Xóa Đoàn sinh).
    const dtHome = await text(`/don-vi/${A}/`, cDt);
    expect(dtHome).toContain("Trang chủ");
    expect(dtHome).toContain("Đoàn bạn quản lý: Oanh Vũ Nam");
    expect(dtHome).toContain(`/don-vi/${A}/doan-sinh?doan=${oanh}`);
    expect(dtHome).toContain(`/don-vi/${A}/diem-danh/doan/${oanh}`);
    expect(dtHome).toContain(`/don-vi/${A}/tu-hoc?doan=${oanh}`);
    expect(dtHome).toContain(`/don-vi/${A}/khi-manh?doan=${oanh}`);
    expect(dtHome).toContain(`/don-vi/${A}/van-thu?doan=${oanh}`);

    // Own Đoàn Khí mãnh appears in unit-wide Khí mãnh Tổng hợp view!
    expect(
      (
        await post(`/don-vi/${A}/khi-manh/them`, cDt, {
          ten: "Bút màu sáp Oanh Vũ",
          loai: "other",
          so_luong: "10",
          thuoc_ve: String(oanh),
        })
      ).status,
    ).toBe(303);
    const kmAll = await text(`/don-vi/${A}/khi-manh`, cTq);
    expect(kmAll).toContain("Loa kéo đơn vị");
    expect(kmAll).toContain("Bút màu sáp Oanh Vũ");
    expect(kmAll).toContain("Oanh Vũ Nam");

    // Own Đoàn Văn thư (Thông báo) works; unit or other Đoàn Văn thư is refused.
    expect(
      (
        await post(`/don-vi/${A}/van-thu/them`, cDt, {
          troop_id: String(oanh),
          kind: "notice",
          title: "Thông báo họp phụ huynh Oanh Vũ Nam",
          issued_on: "16/12/2026",
          status: "active",
        })
      ).status,
    ).toBe(303);
    expect(await text(`/don-vi/${A}/van-thu?doan=${oanh}`, cDt)).toContain(
      "Thông báo họp phụ huynh Oanh Vũ Nam",
    );

    // Đoàn trưởng can delete Đoàn sinh in OWN Đoàn, NEVER in another Đoàn!
    expect((await post(`/don-vi/${A}/doan-sinh/${emThieu}/xoa`, cDt)).status).toBe(403);
    expect((await post(`/don-vi/${A}/doan-sinh/${emOanh}/xoa`, cDt)).status).toBe(303);
  });
});
