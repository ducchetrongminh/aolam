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
const get = async (path: string, cookie: string): Promise<Response> =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);
const post = async (
  path: string,
  cookie: string,
  form: Record<string, string> = {},
): Promise<Response> =>
  app.request(
    `http://localhost${path}`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form).toString(),
    },
    env,
  );

const MGR = "mgr@example.com";
const PLAIN = "plain@example.com";
const LEAD1 = "lead1@example.com"; // Đoàn trưởng of T1
const LEAD2 = "lead2@example.com"; // Đoàn trưởng of T2
let A: number;
let T1: number;
let T2: number;
let S1: number; // Đoàn sinh in T1
let sess: Record<"mgr" | "plain" | "lead1" | "lead2", string>;
const tep = (p = "") => `/don-vi/${A}/tep${p}`;
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;

async function connected(unit: number) {
  const root = drive.ensureFolderRaw(`Aolam/${unit}`);
  const enc = await encryptToken(KEY, unit, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, 'ok', $3)`,
    [unit, enc, root],
  );
}
const open = async (path: string, cookie: string) =>
  Number(((await get(tep(path), cookie)).headers.get("location") as string).split("/").pop());
const folderDrive = async (id: number) =>
  (await rows(`select drive_id from drive_folder where id = $1`, [id]))[0].drive_id as string;

/** A user folder (made through the app) under `parent`. */
async function userFolder(parent: number, name: string, cookie = sess.mgr) {
  const r = await post(tep(`/${parent}/thu-muc`), cookie, { ten: name });
  expect(r.status).toBe(303);
  return (
    await rows(`select id from drive_folder where name = $1 and parent_id = $2`, [name, parent])
  )[0].id as number;
}
async function addFile(folder: number, name: string, mime = "application/pdf") {
  const driveId = drive.addFile(name, mime, await folderDrive(folder), 100);
  const r = await rows(
    `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size, uploaded_by)
     values ($1, $2, $3, $4, $5, 100, (select id from member where full_name = 'Huynh Trưởng')) returning id`,
    [A, folder, driveId, name, mime],
  );
  return { id: r[0].id as number, driveId };
}
const file = (id: number, p = "") => tep(`/file/${id}${p}`);

let khac: number; // Khác: unit subject, managers only
let doanSinhFolder: number; // Giấy tờ of S1: member subject in T1
beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  await seedLeader(owner, A, MGR, { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng" });
  T1 = await seedTroop(owner, A, { name: "Đoàn Một" });
  T2 = await seedTroop(owner, A, { name: "Đoàn Hai" });
  const l1 = await seedLeader(owner, A, LEAD1, { name: "Trưởng Một" });
  const l2 = await seedLeader(owner, A, LEAD2, { name: "Trưởng Hai" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1,$2,'troop_leader',$3)`,
    [A, l1, T1],
  );
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1,$2,'troop_leader',$3)`,
    [A, l2, T2],
  );
  S1 = await seedDoanSinh(owner, A, T1, { name: "Trần Văn Bình" });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  sess = {
    mgr: await login(MGR),
    plain: await login(PLAIN),
    lead1: await login(LEAD1),
    lead2: await login(LEAD2),
  };
  await connected(A);
  khac = await open("/di/unit/khac", sess.mgr);
  doanSinhFolder = await open(`/di/member/${S1}/giay_to`, sess.mgr);
});

describe("who sees the buttons (AC 19)", () => {
  it("file page: managers always; Đoàn trưởng only inside their Đoàn; others never", async () => {
    const inKhac = await addFile(khac, "a.pdf");
    const inT1 = await addFile(doanSinhFolder, "b.pdf");
    const btn = (id: number) => `href="${file(id, "/doi-ten")}"`;
    expect(await (await get(file(inKhac.id), sess.mgr)).text()).toContain(btn(inKhac.id));
    expect(await (await get(file(inKhac.id), sess.lead1)).text()).not.toContain(btn(inKhac.id));
    expect(await (await get(file(inKhac.id), sess.plain)).text()).not.toContain(btn(inKhac.id));
    expect(await (await get(file(inT1.id), sess.lead1)).text()).toContain(btn(inT1.id));
    expect(await (await get(file(inT1.id), sess.lead1)).text()).toContain(
      `href="${file(inT1.id, "/xoa")}"`,
    );
    expect(await (await get(file(inT1.id), sess.lead2)).text()).not.toContain(btn(inT1.id));
    expect(await (await get(file(inT1.id), sess.plain)).text()).not.toContain(btn(inT1.id));
  });

  it("the uploader gets nothing extra", async () => {
    const f = await addFile(khac, "a.pdf"); // uploaded_by is PLAIN's member
    expect((await post(file(f.id, "/xoa"), sess.plain)).status).toBe(403);
  });

  it("user folder page: buttons for who manages it; system folders have none", async () => {
    const mine = await userFolder(doanSinhFolder, "Năm 2026");
    const h = await (await get(tep(`/${mine}`), sess.lead1)).text();
    expect(h).toContain(`href="${tep(`/${mine}/doi-ten`)}"`);
    expect(h).toContain(`href="${tep(`/${mine}/xoa`)}"`);
    const o = await (await get(tep(`/${mine}`), sess.lead2)).text();
    expect(o).not.toContain("/doi-ten");
    await owner.query(`update drive_connection set status = 'lost'`);
    expect(await (await get(tep(`/${mine}`), sess.lead1)).text()).not.toContain("/doi-ten");
    await owner.query(`update drive_connection set status = 'ok'`);
    const sys = await (await get(tep(`/${khac}`), sess.mgr)).text();
    expect(sys).not.toContain(`/${khac}/doi-ten`);
    expect(sys).not.toContain(`/${khac}/xoa`);
  });
});

describe("rename a file (AC 11)", () => {
  it("manager: Drive and list change; the page asks for a name", async () => {
    const f = await addFile(khac, "cu.pdf");
    const form = await (await get(file(f.id, "/doi-ten"), sess.mgr)).text();
    expect(form).toContain("Tên file");
    expect(form).toContain('value="cu.pdf"');
    const r = await post(file(f.id, "/doi-ten"), sess.mgr, { ten: "  Mới   tinh.pdf " });
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(file(f.id));
    expect(drive.items.get(f.driveId)?.name).toBe("Mới tinh.pdf");
    expect((await rows(`select name from drive_file where id = $1`, [f.id]))[0].name).toBe(
      "Mới tinh.pdf",
    );
  });

  it("Đoàn trưởng in their Đoàn", async () => {
    const f = await addFile(doanSinhFolder, "a.pdf");
    expect((await post(file(f.id, "/doi-ten"), sess.lead1, { ten: "b.pdf" })).status).toBe(303);
    expect((await rows(`select name from drive_file where id = $1`, [f.id]))[0].name).toBe("b.pdf");
  });

  it("refused before anything is read or changed: other leaders, other Đoàn, the uploader", async () => {
    const f = await addFile(doanSinhFolder, "a.pdf");
    for (const who of [sess.plain, sess.lead2]) {
      expect((await get(file(f.id, "/doi-ten"), who)).status).toBe(403);
      expect((await post(file(f.id, "/doi-ten"), who, { ten: "x.pdf" })).status).toBe(403);
    }
    expect(drive.items.get(f.driveId)?.name).toBe("a.pdf");
  });

  it("empty or too long: the form again, nothing changed", async () => {
    const f = await addFile(khac, "a.pdf");
    for (const n of ["", "   ", "x".repeat(256)]) {
      const r = await post(file(f.id, "/doi-ten"), sess.mgr, { ten: n });
      expect(r.status).toBe(400);
    }
    expect(await (await post(file(f.id, "/doi-ten"), sess.mgr, { ten: "" })).text()).toContain(
      "Nhập tên file",
    );
    expect(drive.items.get(f.driveId)?.name).toBe("a.pdf");
  });

  it("Drive error: 502 and the name stays; Drive gone: marked gone", async () => {
    const f = await addFile(khac, "a.pdf");
    drive.fail = [{ status: 503 }];
    expect((await post(file(f.id, "/doi-ten"), sess.mgr, { ten: "b.pdf" })).status).toBe(502);
    expect((await rows(`select name from drive_file where id = $1`, [f.id]))[0].name).toBe("a.pdf");
    drive.items.delete(f.driveId);
    await post(file(f.id, "/doi-ten"), sess.mgr, { ten: "b.pdf" });
    expect(
      (await rows(`select gone_at from drive_file where id = $1`, [f.id]))[0].gone_at,
    ).not.toBeNull();
  });

  it("revoked: lost", async () => {
    const f = await addFile(khac, "a.pdf");
    drive.refreshTokens = new Set();
    forgetAccessToken(A);
    await post(file(f.id, "/doi-ten"), sess.mgr, { ten: "b.pdf" });
    expect((await rows(`select status from drive_connection`))[0].status).toBe("lost");
  });
});

describe("delete a file (AC 11)", () => {
  it("confirm page says it goes from Drive too; POST deletes both", async () => {
    const f = await addFile(khac, "a.pdf");
    const page = await (await get(file(f.id, "/xoa"), sess.mgr)).text();
    expect(page).toContain("Xóa file?");
    expect(page).toContain("Google Drive");
    expect(drive.items.has(f.driveId)).toBe(true);
    const r = await post(file(f.id, "/xoa"), sess.mgr);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(tep(`/${khac}`));
    expect(drive.items.has(f.driveId)).toBe(false);
    expect(await rows(`select 1 from drive_file where id = $1`, [f.id])).toHaveLength(0);
  });

  it("refused with the reason; the file stays", async () => {
    const f = await addFile(doanSinhFolder, "a.pdf");
    const g = await get(file(f.id, "/xoa"), sess.plain);
    expect(g.status).toBe(403);
    expect(await g.text()).not.toContain("Xóa file");
    expect((await post(file(f.id, "/xoa"), sess.lead2)).status).toBe(403);
    expect(drive.items.has(f.driveId)).toBe(true);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(1);
  });

  it("already gone on Drive still deletes the row", async () => {
    const f = await addFile(khac, "a.pdf");
    drive.items.delete(f.driveId);
    expect((await post(file(f.id, "/xoa"), sess.mgr)).status).toBe(303);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });

  it("Drive error: 502 and the row stays", async () => {
    const f = await addFile(khac, "a.pdf");
    drive.fail = [{ status: 503 }];
    expect((await post(file(f.id, "/xoa"), sess.mgr)).status).toBe(502);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(1);
  });

  it("404 for missing and Sao lưu (non-manager)", async () => {
    expect((await get(file(MISSING_ID, "/xoa"), sess.mgr)).status).toBe(404);
    const sl = await open("/di/unit/sao_luu", sess.mgr);
    const f = await addFile(sl, "x.xlsx");
    expect((await post(file(f.id, "/xoa"), sess.plain)).status).toBe(404);
    expect((await post(file(f.id, "/xoa"), sess.lead1)).status).toBe(404);
  });
});

describe("Gỡ khỏi danh sách", () => {
  it("managers remove a gone file from the list; Drive is not called; others refused", async () => {
    const f = await addFile(khac, "a.pdf");
    await owner.query(`update drive_file set gone_at = now() where id = $1`, [f.id]);
    expect(await (await get(file(f.id), sess.mgr)).text()).toContain(
      `action="${file(f.id, "/go")}"`,
    );
    expect(await (await get(file(f.id), sess.lead1)).text()).not.toContain(file(f.id, "/go"));
    expect((await post(file(f.id, "/go"), sess.lead1)).status).toBe(403);
    const before = drive.calls.length;
    expect((await post(file(f.id, "/go"), sess.mgr)).status).toBe(303);
    expect(drive.calls.length).toBe(before);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });
  it("a file still on Drive is not removed this way", async () => {
    const f = await addFile(khac, "a.pdf");
    expect((await post(file(f.id, "/go"), sess.mgr)).status).toBe(409);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(1);
  });
});

describe("rename a user folder (AC 11, 12)", () => {
  it("renames on Drive and in the list; twins and fixed names refused", async () => {
    const a = await userFolder(khac, "Họp 2025");
    await userFolder(khac, "Họp 2026");
    const r = await post(tep(`/${a}/doi-ten`), sess.mgr, { ten: "Họp năm 2025" });
    expect(r.status).toBe(303);
    expect(drive.items.get(await folderDrive(a))?.name).toBe("Họp năm 2025");
    const dup = await post(tep(`/${a}/doi-ten`), sess.mgr, { ten: " họp 2026 " });
    expect(dup.status).toBe(400);
    expect(await dup.text()).toContain("Đã có thư mục tên này");
    expect((await post(tep(`/${a}/doi-ten`), sess.mgr, { ten: "" })).status).toBe(400);
    expect((await post(tep(`/${a}/doi-ten`), sess.mgr, { ten: "x".repeat(201) })).status).toBe(400);
  });

  it("same name as itself is fine (no change)", async () => {
    const a = await userFolder(khac, "Họp 2025");
    expect((await post(tep(`/${a}/doi-ten`), sess.mgr, { ten: "Họp 2025" })).status).toBe(303);
  });

  it("a name of a fixed sub-folder is refused", async () => {
    const mine = await userFolder(await open(`/di/member/${S1}`, sess.mgr), "Phụ");
    expect((await post(tep(`/${mine}/doi-ten`), sess.mgr, { ten: "Giấy tờ" })).status).toBe(400);
  });

  it("system folders: no button and a direct request is refused (AC 12)", async () => {
    for (const id of [khac, doanSinhFolder]) {
      expect((await get(tep(`/${id}/doi-ten`), sess.mgr)).status).toBe(403);
      expect((await post(tep(`/${id}/doi-ten`), sess.mgr, { ten: "X" })).status).toBe(403);
      expect((await get(tep(`/${id}/xoa`), sess.mgr)).status).toBe(403);
      expect((await post(tep(`/${id}/xoa`), sess.mgr, { xacnhan: "1" })).status).toBe(403);
    }
    expect(await rows(`select 1 from drive_folder where id = $1`, [khac])).toHaveLength(1);
  });

  it("other leaders and Đoàn are refused", async () => {
    const mine = await userFolder(doanSinhFolder, "Năm 2026");
    for (const who of [sess.plain, sess.lead2]) {
      expect((await post(tep(`/${mine}/doi-ten`), who, { ten: "X" })).status).toBe(403);
      expect((await post(tep(`/${mine}/xoa`), who, { xacnhan: "1" })).status).toBe(403);
    }
    expect((await post(tep(`/${mine}/doi-ten`), sess.lead1, { ten: "Năm 2027" })).status).toBe(303);
  });
});

describe("delete a user folder (AC 13)", () => {
  it("empty: no checkbox; POST deletes on Drive and in the list", async () => {
    const a = await userFolder(khac, "Trống");
    const page = await (await get(tep(`/${a}/xoa`), sess.mgr)).text();
    expect(page).toContain("Xóa thư mục?");
    expect(page).toContain("Thư mục trống");
    expect(page).not.toContain('type="checkbox"');
    const id = await folderDrive(a);
    const r = await post(tep(`/${a}/xoa`), sess.mgr);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(tep(`/${khac}`));
    expect(drive.items.has(id)).toBe(false);
    expect(await rows(`select 1 from drive_folder where id = $1`, [a])).toHaveLength(0);
  });

  it("with content: the page counts files and sub-folders; no tick = nothing lost", async () => {
    const a = await userFolder(khac, "Họp 2025");
    const sub = await userFolder(a, "Con");
    await addFile(a, "1.pdf");
    await addFile(a, "2.pdf");
    await addFile(sub, "3.pdf");
    const page = await (await get(tep(`/${a}/xoa`), sess.mgr)).text();
    expect(page).toContain("Có 3 file và 1 thư mục con");
    expect(page).toContain('type="checkbox"');
    expect(page).toContain("trực tiếp trên Drive");
    const id = await folderDrive(a);
    const no = await post(tep(`/${a}/xoa`), sess.mgr, { dem: "3-1" });
    expect(no.status).toBe(400);
    expect(await no.text()).toContain("Đánh dấu ô xác nhận để xóa");
    expect(drive.items.has(id)).toBe(true);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(3);
  });

  it("ticked: the folder, sub-folders and files go from Drive and the list", async () => {
    const a = await userFolder(khac, "Họp 2025");
    const sub = await userFolder(a, "Con");
    await addFile(a, "1.pdf");
    await addFile(sub, "3.pdf");
    const ids = [await folderDrive(a)];
    const r = await post(tep(`/${a}/xoa`), sess.mgr, { xacnhan: "1", dem: "2-1" });
    expect(r.status).toBe(303);
    expect(drive.items.has(ids[0] as string)).toBe(false);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
    expect(await rows(`select 1 from drive_folder where id in ($1, $2)`, [a, sub])).toHaveLength(0);
    expect(await rows(`select 1 from drive_folder where id = $1`, [khac])).toHaveLength(1);
  });

  it("the content changed after the page was shown: shown again with the new count, nothing deleted", async () => {
    const a = await userFolder(khac, "Họp 2025");
    await addFile(a, "1.pdf");
    await addFile(a, "2.pdf");
    const r = await post(tep(`/${a}/xoa`), sess.mgr, { xacnhan: "1", dem: "1-0" });
    expect(r.status).toBe(409);
    expect(await r.text()).toContain("Có 2 file");
    expect(await rows(`select 1 from drive_file`)).toHaveLength(2);
  });

  it("Drive error: 502, nothing deleted; already gone on Drive: deleted", async () => {
    const a = await userFolder(khac, "Họp 2025");
    drive.fail = [{ status: 503 }];
    expect((await post(tep(`/${a}/xoa`), sess.mgr)).status).toBe(502);
    expect(await rows(`select 1 from drive_folder where id = $1`, [a])).toHaveLength(1);
    drive.items.delete(await folderDrive(a));
    expect((await post(tep(`/${a}/xoa`), sess.mgr)).status).toBe(303);
  });

  it("404 for missing folders", async () => {
    expect((await get(tep(`/${MISSING_ID}/xoa`), sess.mgr)).status).toBe(404);
    expect((await post(tep(`/${MISSING_ID}/doi-ten`), sess.mgr, { ten: "x" })).status).toBe(404);
  });
});
