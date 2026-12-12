import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/google", () => ({
  DRIVE_SCOPE: "https://www.googleapis.com/auth/drive.file",
  newFlow: () => ({ state: "S", nonce: "N", verifier: "V" }),
  authorizationUrl: async () => "https://google.test/login",
  exchange: async () => ({ email: "x@example.com", emailVerified: true }),
  driveAuthorizationUrl: async () => "https://google.test/drive",
  exchangeDrive: async () => ({}),
}));

import { app } from "../src/app";
import { forgetAccessToken } from "../src/drive";
import { encryptToken } from "../src/drive-crypto";
import { FakeDrive } from "./fake-drive";
import {
  APP_URL,
  connect,
  MISSING_ID,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(5)));
const env = {
  DATABASE_URL: APP_URL,
  TEST_LOGIN: "1",
  DRIVE_TOKEN_KEY: KEY,
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "sec",
};
const call = (path: string, cookie: string) =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);

let owner: pg.Client;
let drive: FakeDrive;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});
afterEach(() => vi.unstubAllGlobals());

async function login(email: string): Promise<string> {
  const res = await app.request(
    `http://localhost/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`,
    {},
    env,
  );
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}

const MGR = "mgr@example.com";
const PLAIN = "plain@example.com";
let A: number;
let B: number;
let T: number;
let S: number;
let sess: { mgr: string; plain: string };
const tep = (p = "", u = A) => `/don-vi/${u}/tep${p}`;

async function connected(unit: number, status: "ok" | "lost" = "ok") {
  const root = drive.ensureFolderRaw(`Aolam/${unit}`);
  const enc = await encryptToken(KEY, unit, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, $3, $4)`,
    [unit, enc, status, root],
  );
}
const folderRows = async (u = A) =>
  (await owner.query(`select * from drive_folder where unit_id = $1 order by id`, [u])).rows;
/** Follow the redirect of a `di/` path and return the folder page. */
async function open(path: string, cookie: string) {
  const r = await call(tep(path), cookie);
  expect(r.status).toBe(303);
  const to = r.headers.get("location") as string;
  return { to, res: await call(to, cookie) };
}

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MGR, { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng" });
  T = await seedTroop(owner, A, { name: "Đoàn Thiếu 1" });
  S = await seedDoanSinh(owner, A, T, { name: "Trần Văn Bình" });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  sess = { mgr: await login(MGR), plain: await login(PLAIN) };
});

describe("root", () => {
  it("not connected: managers get a link to connect, others are told to ask", async () => {
    const m = await (await call(tep(), sess.mgr)).text();
    expect(m).toContain("Chưa kết nối Drive");
    expect(m).toContain(`/don-vi/${A}/drive`);
    const p = await (await call(tep(), sess.plain)).text();
    expect(p).toContain("Nhờ người quản lý");
    expect(p).not.toContain(`href="/don-vi/${A}/drive"`);
  });

  it("connected: the top folders, none made on Drive yet (AC 6)", async () => {
    await connected(A);
    const before = drive.calls.length;
    const html = await (await call(tep(), sess.plain)).text();
    for (const n of ["Hành chính", "Đoàn", "Huynh trưởng", "Hoạt động", "Khác"])
      expect(html).toContain(n);
    expect(html).not.toContain("Sao lưu");
    expect(drive.calls.length).toBe(before);
    expect(await folderRows()).toHaveLength(0);
  });

  it("lost: warning, no way to open", async () => {
    await connected(A, "lost");
    const html = await (await call(tep(), sess.mgr)).text();
    expect(html).toContain("Mất kết nối Drive");
    expect((await call(tep("/di/unit/khac"), sess.mgr)).headers.get("location")).toBe(tep());
  });

  it("home has the Tệp row", async () => {
    const html = await (await call(`/don-vi/${A}`, sess.plain)).text();
    expect(html).toContain(`href="${tep()}"`);
  });
});

describe("opening makes folders on demand", () => {
  beforeEach(() => connected(A));

  it("one folder and its parent, once; opening again makes no more (AC 6)", async () => {
    const first = await open("/di/unit/tai_chinh", sess.plain);
    const html = await first.res.text();
    expect(html).toContain("Tài chính");
    expect(html).toContain("Thư mục trống");
    expect((await folderRows()).map((r) => r.slot)).toEqual(["hanh_chinh", "tai_chinh"]);
    const made = drive.items.size;
    await open("/di/unit/tai_chinh", sess.mgr);
    expect(drive.items.size).toBe(made);
    expect(await folderRows()).toHaveLength(2);
  });

  it("two people at once make one folder", async () => {
    await Promise.all([
      call(tep("/di/unit/khac"), sess.mgr),
      call(tep("/di/unit/khac"), sess.plain),
    ]);
    expect(await folderRows()).toHaveLength(1);
    expect([...drive.items.values()].filter((i) => i.name === "Khác")).toHaveLength(1);
  });

  it("Đoàn → Đoàn → Đoàn sinh → Đoàn sinh's folder, with breadcrumb and lists", async () => {
    const { res } = await open(`/di/member/${S}`, sess.plain);
    const html = await res.text();
    expect(html).toContain("Trần Văn Bình");
    expect(html).toContain("Giấy tờ");
    expect(html).toContain("Ảnh");
    expect(html).toContain("Đoàn Thiếu 1");
    expect((await folderRows()).map((r) => r.slot)).toEqual([
      "doan",
      "troop",
      "doan_sinh",
      "member",
    ]);
    const { res: r2 } = await open(`/di/member/${S}/giay_to`, sess.plain);
    expect(await r2.text()).toContain("Giấy tờ");
    const { res: r3 } = await open(`/di/troop/${T}/doan-sinh`, sess.plain);
    expect(await r3.text()).toContain("Trần Văn Bình");
  });

  it("Đoàn list shows every Đoàn; Huynh trưởng list shows the leaders", async () => {
    const d = await (await open("/di/unit/doan", sess.plain).then((x) => x.res)).text();
    expect(d).toContain("Đoàn Thiếu 1");
    expect(d).toContain(`/di/troop/${T}`);
    const h = await (await open("/di/unit/huynh_truong", sess.plain).then((x) => x.res)).text();
    expect(h).toContain("Quản Lý");
  });

  it("missing or foreign subjects: 404", async () => {
    const other = await seedTroop(owner, B, { name: "Của B" });
    for (const p of [
      `/di/troop/${MISSING_ID}`,
      `/di/troop/${other}`,
      `/di/member/${MISSING_ID}`,
      `/di/leader/${S}`,
      `/di/member/${S}/la`,
      "/di/unit/nope",
      "/di/troop/abc",
    ])
      expect((await call(tep(p), sess.plain)).status, p).toBe(404);
  });

  it("Drive down: 502 page, nothing half made", async () => {
    drive.fail = [{ status: 503 }];
    const r = await call(tep("/di/unit/khac"), sess.plain);
    expect(r.status).toBe(502);
    expect(await folderRows()).toHaveLength(0);
  });

  it("grant revoked: connection becomes lost", async () => {
    drive.refreshTokens = new Set();
    const r = await call(tep("/di/unit/khac"), sess.mgr);
    expect(r.status).toBe(303);
    const { rows } = await owner.query(`select status from drive_connection where unit_id = $1`, [
      A,
    ]);
    expect(rows[0].status).toBe("lost");
  });
});

describe("Sao lưu is for managers (AC 5)", () => {
  beforeEach(() => connected(A));

  it("hidden in the list, 404 by path and by id for others", async () => {
    const m = await open("/di/unit/sao_luu", sess.mgr);
    expect(await m.res.text()).toContain("Sao lưu");
    const hc = await (await open("/di/unit/hanh_chinh", sess.mgr).then((x) => x.res)).text();
    expect(hc).toContain("Sao lưu");
    const hp = await (await open("/di/unit/hanh_chinh", sess.plain).then((x) => x.res)).text();
    expect(hp).not.toContain("Sao lưu");
    expect((await call(tep("/di/unit/sao_luu"), sess.plain)).status).toBe(404);
    expect((await call(m.to, sess.plain)).status).toBe(404);
  });

  it("a user folder inside it is hidden too", async () => {
    const sl = (await folderRows()).length;
    await open("/di/unit/sao_luu", sess.mgr);
    const rows = await folderRows();
    expect(rows.length).toBeGreaterThan(sl);
    const parent = rows.find((r) => r.slot === "sao_luu");
    await owner.query(
      `insert into drive_folder (unit_id, parent_id, subject, name, drive_id, drive_parent_id, manager_only)
       values ($1, $2, 'unit', 'Tự tạo', 'x1', $3, true)`,
      [A, parent.id, parent.drive_id],
    );
    const user = (await folderRows()).find((r) => r.name === "Tự tạo");
    expect((await call(tep(`/${user.id}`), sess.plain)).status).toBe(404);
    const list = await (await call(tep(`/${parent.id}`), sess.mgr)).text();
    expect(list).toContain("Tự tạo");
  });
});

describe("isolation", () => {
  it("another unit's folder id is 404", async () => {
    await connected(B);
    await owner.query(
      `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id)
       values ($1, 'unit', 'khac', 'Khác', 'zz', 'r')`,
      [B],
    );
    const id = (await folderRows(B))[0].id;
    expect((await call(tep(`/${id}`), sess.mgr)).status).toBe(404);
  });

  it("files are listed with name, size and uploader; gone files marked", async () => {
    await connected(A);
    const { to } = await open("/di/unit/khac", sess.plain);
    const fid = Number(to.split("/").pop());
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size, uploaded_by)
       values ($1, $2, 'd1', 'bien-ban.pdf', 'application/pdf', 2097152, (select id from member where full_name = 'Quản Lý'))`,
      [A, fid],
    );
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size, gone_at)
       values ($1, $2, 'd2', 'mat.pdf', 'application/pdf', 10, now())`,
      [A, fid],
    );
    const html = await (await call(to, sess.plain)).text();
    expect(html).toContain("bien-ban.pdf");
    expect(html).toContain("2,0 MB");
    expect(html).toContain("Quản Lý");
    expect(html).toContain("Không còn trên Drive");
    expect(html).not.toContain("Thư mục trống");
  });

  it("Đoàn sinh page links to the folder", async () => {
    await connected(A);
    const html = await (await call(`/don-vi/${A}/doan-sinh/${S}`, sess.plain)).text();
    expect(html).toContain(tep(`/di/member/${S}`));
  });
});

describe("new folder (AC 10)", () => {
  const form = (name: string) => ({
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ten: name }).toString(),
  });
  const send = (path: string, cookie: string, name: string) =>
    app.request(
      `http://localhost${path}`,
      { ...form(name), headers: { ...form(name).headers, cookie } },
      env,
    );
  let khac: number;
  beforeEach(async () => {
    await connected(A);
    const { to } = await open("/di/unit/khac", sess.plain);
    khac = Number(to.split("/").pop());
  });

  it("the open folder shows the button; the form page asks for a name", async () => {
    const html = await (await call(tep(`/${khac}`), sess.plain)).text();
    expect(html).toContain(`href="${tep(`/${khac}/thu-muc`)}"`);
    const f = await (await call(tep(`/${khac}/thu-muc`), sess.plain)).text();
    expect(f).toContain("Tên thư mục");
    expect(f).not.toContain("là bắt buộc");
    expect(f).toContain('maxlength="200"');
  });

  it("any Huynh trưởng makes a folder: on Drive under the parent and in the list", async () => {
    const r = await send(tep(`/${khac}/thu-muc`), sess.plain, "  Họp   năm 2026 ");
    expect(r.status).toBe(303);
    const row = (await folderRows()).find((x) => x.name === "Họp năm 2026");
    expect(row.slot).toBeNull();
    expect(row.subject).toBe("unit");
    expect(row.parent_id).toBe(khac);
    expect(row.manager_only).toBe(false);
    const made = drive.items.get(row.drive_id);
    expect(made?.name).toBe("Họp năm 2026");
    expect(made?.parents).toEqual([row.drive_parent_id]);
    expect(r.headers.get("location")).toBe(tep(`/${khac}`));
    expect(await (await call(tep(`/${khac}`), sess.mgr)).text()).toContain("Họp năm 2026");
    expect(row.created_by).not.toBeNull();
  });

  it("inside a Đoàn sinh folder it copies the subject", async () => {
    const { to } = await open(`/di/member/${S}/giay_to`, sess.plain);
    await send(`${to}/thu-muc`, sess.plain, "Năm 2026");
    const row = (await folderRows()).find((x) => x.name === "Năm 2026");
    expect(row.subject).toBe("member");
    expect(row.member_id).toBe(S);
    expect(row.troop_id).toBeNull();
  });

  it("empty, too long and duplicate names are refused with the form again", async () => {
    for (const n of ["", "   ", "x".repeat(201)]) {
      const r = await send(tep(`/${khac}/thu-muc`), sess.plain, n);
      expect(r.status, n).toBe(400);
    }
    expect(await (await send(tep(`/${khac}/thu-muc`), sess.plain, "")).text()).toContain(
      "Nhập tên thư mục",
    );
    await send(tep(`/${khac}/thu-muc`), sess.plain, "Trùng");
    const dup = await send(tep(`/${khac}/thu-muc`), sess.mgr, " trùng ");
    expect(dup.status).toBe(400);
    expect(await dup.text()).toContain("Đã có thư mục tên này");
    expect((await folderRows()).filter((x) => x.name === "Trùng")).toHaveLength(1);
  });

  it("a name equal to a fixed sub-folder is refused", async () => {
    const { to } = await open(`/di/member/${S}`, sess.plain);
    const r = await send(`${to}/thu-muc`, sess.plain, "giấy tờ");
    expect(r.status).toBe(400);
  });

  it("not in the lists the app fills, not in Sao lưu, not in another unit", async () => {
    const doan = (await open("/di/unit/doan", sess.plain)).to;
    expect((await send(`${doan}/thu-muc`, sess.plain, "X")).status).toBe(403);
    expect((await call(`${doan}/thu-muc`, sess.plain)).status).toBe(403);
    const sl = (await open("/di/unit/sao_luu", sess.mgr)).to;
    expect((await send(`${sl}/thu-muc`, sess.mgr, "X")).status).toBe(403);
    expect((await send(`${sl}/thu-muc`, sess.plain, "X")).status).toBe(404);
    const html = await (await call(doan, sess.plain)).text();
    expect(html).not.toContain("/thu-muc");
    expect((await send(tep(`/${MISSING_ID}/thu-muc`), sess.plain, "X")).status).toBe(404);
  });

  it("Drive down: 502 and no row; lost: connection marked", async () => {
    drive.fail = [{ status: 503 }];
    expect((await send(tep(`/${khac}/thu-muc`), sess.plain, "Mới")).status).toBe(502);
    expect((await folderRows()).some((x) => x.name === "Mới")).toBe(false);
    drive.refreshTokens = new Set();
    forgetAccessToken(A);
    await send(tep(`/${khac}/thu-muc`), sess.mgr, "Mới");
    const { rows } = await owner.query(`select status from drive_connection where unit_id = $1`, [
      A,
    ]);
    expect(rows[0].status).toBe("lost");
  });

  it("two at once with the same name make one", async () => {
    await Promise.all([
      send(tep(`/${khac}/thu-muc`), sess.mgr, "Một"),
      send(tep(`/${khac}/thu-muc`), sess.plain, "Một"),
    ]);
    expect((await folderRows()).filter((x) => x.name === "Một")).toHaveLength(1);
  });

  it("Drive not connected: refused", async () => {
    await owner.query(`update drive_connection set status = 'lost' where unit_id = $1`, [A]);
    expect((await send(tep(`/${khac}/thu-muc`), sess.plain, "Mới")).status).toBe(409);
    const html = await (await call(tep(`/${khac}`), sess.plain)).text();
    expect(html).not.toContain("/thu-muc");
  });
});
