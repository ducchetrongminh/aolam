import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { encryptToken } from "../src/drive-crypto";
import { FakeDrive } from "./fake-drive";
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

// Spec 022: Unit and troop documents + Google Drive scan integration.
const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
const env = {
  DATABASE_URL: APP_URL,
  TEST_LOGIN: "1",
  DRIVE_TOKEN_KEY: KEY,
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "sec",
};
const ORIGIN = "http://localhost";

let owner: pg.Client;
let drive: FakeDrive;
let A: number;
let B: number;
let t1: number;
let t2: number;
let sess: { mgr: string; chief1: string; plain: string; other: string };

const MGR = "mgr@example.com";
const CHIEF1 = "chief1@example.com";
const PLAIN = "plain@example.com";
const OTHER_UNIT = "other@example.com";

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
const postJson = (path: string, cookie: string, body: unknown) =>
  app.request(
    `http://localhost${path}`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify(body),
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

async function connectDrive(unitId: number) {
  const root = drive.ensureFolderRaw(`Aolam/${unitId}`);
  const enc = await encryptToken(KEY, unitId, 1, "refresh-vt");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'unit@gmail.com', $2, 1, 'ok', $3)`,
    [unitId, enc, root],
  );
}

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});

afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});

afterEach(() => vi.unstubAllGlobals());

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "GĐPT Thử Nghiệm");
  B = await seedUnit(owner, "GĐPT Đơn Vị Khác");
  t1 = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  t2 = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
  await seedLeader(owner, A, MGR, { name: "Thư Ký", positions: ["secretary"] });
  const c1 = await seedLeader(owner, A, CHIEF1, { name: "Đoàn Trưởng 1" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, c1, t1],
  );
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng Thường" });
  await seedLeader(owner, B, OTHER_UNIT, { name: "Quản Lý B", admin: true });

  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-vt"]);
  vi.stubGlobal("fetch", drive.fetch);

  sess = {
    mgr: await login(MGR),
    chief1: await login(CHIEF1),
    plain: await login(PLAIN),
    other: await login(OTHER_UNIT),
  };
});

describe("Văn thư CRUD, filtering, and view toggle (AC1, AC2)", () => {
  it("shows the Văn thư tile on unit home and supports add, filter, edit, status cycle, and 2-step delete", async () => {
    const homeHtml = await (await get(u("/"), sess.plain)).text();
    expect(homeHtml).toContain(`href="${u("/van-thu")}"`);
    expect(homeHtml).toContain("Văn thư");

    // Manager adds a unit-wide document
    const addRes = await post(u("/van-thu/them"), sess.mgr, {
      troop_id: "don-vi",
      kind: "decision",
      issued_on: "15/12/2026",
      code: "12/QĐ-GĐPT",
      title: "Quyết định thành lập ban trại tất niên",
      correspondent: "Ban Hướng dẫn tỉnh",
      status: "draft",
      note: "Cần ký trước Chủ nhật",
    });
    expect(addRes.status).toBe(303);
    expect(addRes.headers.get("location")).toContain("thong-bao=da-luu");

    // Plain leader views unit-wide tab, searches without diacritics, and toggles desktop view
    const listHtml = await (await get(u("/van-thu?q=ban+trai+tat+nien"), sess.plain)).text();
    expect(listHtml).toContain("Quyết định thành lập ban trại tất niên");
    expect(listHtml).toContain("12/QĐ-GĐPT");
    expect(listHtml).toContain("Đang soạn");
    expect(listHtml).not.toContain("Thêm văn thư");

    const toggleRes = await get(u("/van-thu?dang=ds"), sess.plain);
    expect(toggleRes.headers.get("set-cookie")).toContain("vt-dang=ds");

    // Manager cycles status draft -> active -> archived
    const docId = (await owner.query(`select id from troop_document where unit_id = $1`, [A]))
      .rows[0].id as number;
    const s1 = await post(u(`/van-thu/${docId}/trang-thai`), sess.mgr, { next: u("/van-thu") });
    expect(s1.status).toBe(303);
    expect(
      (await owner.query(`select status from troop_document where id = $1`, [docId])).rows[0]
        .status,
    ).toBe("active");

    // Manager edits the document
    const editRes = await post(u(`/van-thu/${docId}/sua`), sess.mgr, {
      troop_id: "don-vi",
      kind: "outgoing",
      issued_on: "16/12/2026",
      code: "12/CV-GĐPT",
      title: "Công văn mời dự trại tất niên",
      correspondent: "Phụ huynh đơn vị",
      status: "archived",
      note: "",
    });
    expect(editRes.status).toBe(303);
    const updated = (await owner.query(`select * from troop_document where id = $1`, [docId]))
      .rows[0];
    expect(updated.kind).toBe("outgoing");
    expect(updated.title).toBe("Công văn mời dự trại tất niên");
    expect(updated.status).toBe("archived");

    // Two-step delete: GET confirmation page then POST delete
    const confirmHtml = await (await get(u(`/van-thu/${docId}/xoa`), sess.mgr)).text();
    expect(confirmHtml).toContain("Xóa văn thư này?");
    expect(confirmHtml).toContain("Công văn mời dự trại tất niên");

    const delRes = await post(u(`/van-thu/${docId}/xoa`), sess.mgr);
    expect(delRes.status).toBe(303);
    expect(
      (await owner.query(`select count(*)::int as n from troop_document where unit_id = $1`, [A]))
        .rows[0].n,
    ).toBe(0);
  });

  it("returns 422 on invalid input", async () => {
    const res = await post(u("/van-thu/them"), sess.mgr, {
      troop_id: "don-vi",
      kind: "plan",
      issued_on: "99/99/2026",
      title: "",
      status: "active",
    });
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("Hãy nhập trích yếu nội dung.");
    expect(html).toContain("Ngày văn bản chưa đúng");
  });
});

describe("RBAC and RLS isolation (AC3, AC6)", () => {
  it("enforces troop-leader scope and refuses view-only leaders and other units", async () => {
    // Chief of t1 adds a document in t1
    const ok = await post(u("/van-thu/them"), sess.chief1, {
      troop_id: t1,
      kind: "report",
      issued_on: "10/12/2026",
      title: "Báo cáo tháng 12 Oanh Vũ Nam",
      status: "active",
    });
    expect(ok.status).toBe(303);
    const docId = (await owner.query(`select id from troop_document where unit_id = $1`, [A]))
      .rows[0].id as number;

    // Chief of t1 cannot add to Cả đơn vị or t2 (validation refuses invalid scope)
    const badScope = await post(u("/van-thu/them"), sess.chief1, {
      troop_id: "don-vi",
      kind: "notice",
      issued_on: "10/12/2026",
      title: "Thông báo lấn quyền",
      status: "active",
    });
    expect(badScope.status).toBe(422);

    // Manager adds a unit-wide doc; chief1 gets 403 trying to edit, toggle status, or delete it
    await post(u("/van-thu/them"), sess.mgr, {
      troop_id: "don-vi",
      kind: "notice",
      issued_on: "11/12/2026",
      title: "Thông báo chung",
      status: "active",
    });
    const unitDocId = (
      await owner.query(`select id from troop_document where unit_id = $1 and troop_id is null`, [
        A,
      ])
    ).rows[0].id as number;
    expect((await get(u(`/van-thu/${unitDocId}/sua`), sess.chief1)).status).toBe(403);
    expect((await post(u(`/van-thu/${unitDocId}/trang-thai`), sess.chief1)).status).toBe(403);
    expect((await post(u(`/van-thu/${unitDocId}/xoa`), sess.chief1)).status).toBe(403);
    expect(
      (await postJson(u(`/van-thu/${unitDocId}/tai-len/bat-dau`), sess.chief1, {})).status,
    ).toBe(403);

    // Plain leader gets 403 on all write routes
    expect((await get(u("/van-thu/them"), sess.plain)).status).toBe(403);
    expect((await post(u("/van-thu/them"), sess.plain, { title: "Hack" })).status).toBe(403);
    expect((await post(u(`/van-thu/${docId}/sua`), sess.plain, { title: "Hack" })).status).toBe(
      403,
    );
    expect((await post(u(`/van-thu/${docId}/trang-thai`), sess.plain)).status).toBe(403);
    expect((await post(u(`/van-thu/${docId}/xoa`), sess.plain)).status).toBe(403);
    expect((await postJson(u(`/van-thu/${docId}/tai-len/bat-dau`), sess.plain, {})).status).toBe(
      403,
    );
    expect((await postJson(u(`/van-thu/${docId}/tai-len/xong`), sess.plain, {})).status).toBe(403);

    // Unit B cannot see Unit A's documents via RLS
    const bList = await (await get(u("/van-thu", B), sess.other)).text();
    expect(bList).not.toContain("Báo cáo tháng 12 Oanh Vũ Nam");
    expect((await get(u(`/van-thu/${docId}/sua`, B), sess.other)).status).toBe(404);
  });
});

describe("Google Drive scan upload and link (AC4)", () => {
  it("uploads a scan into the matching spec 013 Drive folder, auto-links it, and keeps the doc if the file row is deleted", async () => {
    await connectDrive(A);
    await post(u("/van-thu/them"), sess.mgr, {
      troop_id: "don-vi",
      kind: "minutes",
      issued_on: "12/12/2026",
      title: "Biên bản họp Ban Huynh trưởng tháng 12",
      status: "active",
    });
    const docId = (await owner.query(`select id from troop_document where unit_id = $1`, [A]))
      .rows[0].id as number;

    const uploadPage = await get(u(`/van-thu/${docId}/tai-len`), sess.mgr);
    expect(uploadPage.status).toBe(200);
    const uploadHtml = await uploadPage.text();
    expect(uploadHtml).toContain("Hành chính › Biên bản họp");
    expect(uploadHtml).toContain(`/drive-upload.js`);

    // Start upload
    const startRes = await postJson(u(`/van-thu/${docId}/tai-len/bat-dau`), sess.mgr, {
      name: "bien-ban-t12.pdf",
      mime: "application/pdf",
      size: 2048,
    });
    expect(startRes.status).toBe(200);
    const { sessionUrl } = (await startRes.json()) as { sessionUrl: string };
    const uploadedDriveId = [...drive.items.values()].find(
      (x) => x.name === "bien-ban-t12.pdf",
    )?.id;
    expect(sessionUrl).toContain("upload");
    expect(uploadedDriveId).toBeTruthy();
    const item = drive.items.get(uploadedDriveId as string);
    if (item) item.size = 2048;

    // Finish upload -> auto-attaches to troop_document
    const doneRes = await postJson(u(`/van-thu/${docId}/tai-len/xong`), sess.mgr, {
      driveId: uploadedDriveId,
    });
    expect(doneRes.status).toBe(200);

    const linked = (
      await owner.query(`select drive_file_id from troop_document where id = $1`, [docId])
    ).rows[0].drive_file_id as number | null;
    expect(linked).toBeTruthy();

    // List now shows "Xem bản scan" linking straight to spec 013 file viewer
    const listHtml = await (await get(u("/van-thu"), sess.plain)).text();
    expect(listHtml).toContain(`href="${u(`/tep/file/${linked}`)}"`);
    expect(listHtml).toContain("Xem bản scan");

    // Deleting the drive_file row sets drive_file_id = null without deleting the document
    await owner.query(`delete from drive_file where id = $1`, [linked]);
    const afterFileDel = (
      await owner.query(`select title, drive_file_id from troop_document where id = $1`, [docId])
    ).rows[0];
    expect(afterFileDel.title).toBe("Biên bản họp Ban Huynh trưởng tháng 12");
    expect(afterFileDel.drive_file_id).toBeNull();
  });
});

describe("Đoàn deletion preserves documents (AC5)", () => {
  it("warns on /doan/:id/xoa and moves troop documents to Cả đơn vị when the Đoàn is deleted", async () => {
    await post(u("/van-thu/them"), sess.mgr, {
      troop_id: t2,
      kind: "plan",
      issued_on: "14/12/2026",
      title: "Kế hoạch sinh hoạt quý I Thiếu Nữ",
      status: "active",
    });
    const confirmHtml = await (await get(u(`/doan/${t2}/xoa`), sess.mgr)).text();
    expect(confirmHtml).toContain("Đoàn có 1 văn thư.");
    expect(confirmHtml).toContain("Cả đơn vị");

    const delRes = await post(u(`/doan/${t2}/xoa`), sess.mgr, { chuyen_den: "" });
    expect(delRes.status).toBe(303);

    const rows = (
      await owner.query(`select title, troop_id from troop_document where unit_id = $1`, [A])
    ).rows;
    expect(rows).toEqual([{ title: "Kế hoạch sinh hoạt quý I Thiếu Nữ", troop_id: null }]);
  });
});
