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
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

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
  form: Record<string, string>,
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

let A: number;
let sess: { mgr: string; plain: string };
let khac: number;
let khacDrive: string;
const tep = (p = "") => `/don-vi/${A}/tep${p}`;
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;
const lists = () =>
  drive.calls.filter((c) => c.url.includes("in+parents") || c.url.includes("in%20parents")).length;
const page = async (cookie = sess.plain) => (await get(tep(`/${khac}`), cookie)).text();

async function addFile(name: string, mime = "application/pdf") {
  const driveId = drive.addFile(name, mime, khacDrive, 100);
  const r = await rows(
    `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size, uploaded_by)
     values ($1, $2, $3, $4, $5, 100, (select id from member where full_name = 'Quản Lý')) returning id`,
    [A, khac, driveId, name, mime],
  );
  return { id: r[0].id as number, driveId };
}
const expire = () =>
  owner.query(`update drive_folder set refreshed_at = now() - interval '2 minutes'`);

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  await seedLeader(owner, A, "mgr@example.com", { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, A, "plain@example.com", { name: "Huynh Trưởng" });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  sess = { mgr: await login("mgr@example.com"), plain: await login("plain@example.com") };
  const root = drive.ensureFolderRaw("Aolam/A");
  const enc = await encryptToken(KEY, A, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, 'ok', $3)`,
    [A, enc, root],
  );
  const r = await get(tep("/di/unit/khac"), sess.plain);
  khac = Number((r.headers.get("location") as string).split("/").pop());
  khacDrive = (await rows(`select drive_id from drive_folder where id = $1`, [khac]))[0].drive_id;
  await owner.query(`update drive_folder set refreshed_at = null`);
});

describe("when it asks Drive (AC 23)", () => {
  it("one list on open, none again within a minute, one again after", async () => {
    await addFile("a.pdf");
    const before = lists();
    await page();
    expect(lists()).toBe(before + 1);
    expect(
      (await rows(`select refreshed_at from drive_folder where id = $1`, [khac]))[0].refreshed_at,
    ).not.toBeNull();
    await page(sess.mgr);
    expect(lists()).toBe(before + 1);
    await expire();
    await page();
    expect(lists()).toBe(before + 2);
  });

  it("the page says when it was updated", async () => {
    expect(await page()).toMatch(/Cập nhật từ Drive lúc \d{2}:\d{2}/);
  });

  it("not connected or lost: Drive is not asked", async () => {
    await owner.query(`update drive_connection set status = 'lost'`);
    const before = drive.calls.length;
    await page();
    expect(drive.calls.length).toBe(before);
  });
});

describe("what changed on Drive (AC 23)", () => {
  it("a file deleted or trashed on Drive is marked gone; one renamed shows the new name", async () => {
    const a = await addFile("xoa.pdf");
    const b = await addFile("trash.pdf");
    const c = await addFile("cu.pdf");
    drive.items.delete(a.driveId);
    (drive.items.get(b.driveId) as { trashed: boolean }).trashed = true;
    (drive.items.get(c.driveId) as { name: string }).name = "moi.pdf";
    const html = await page();
    expect(html).toContain("moi.pdf");
    expect(html).not.toContain("cu.pdf");
    expect(html).toContain("Không còn trên Drive");
    const r = await rows(`select name, gone_at from drive_file order by id`);
    expect(r.map((x) => [x.name, x.gone_at !== null])).toEqual([
      ["xoa.pdf", true],
      ["trash.pdf", true],
      ["moi.pdf", false],
    ]);
  });

  it("a file back on Drive stops being gone", async () => {
    const a = await addFile("a.pdf");
    await owner.query(`update drive_file set gone_at = now()`);
    await page();
    expect(
      (await rows(`select gone_at from drive_file where id = $1`, [a.id]))[0].gone_at,
    ).toBeNull();
  });

  it("a user folder renamed on Drive is renamed; one deleted is marked; a system folder keeps our name", async () => {
    await post(tep(`/${khac}/thu-muc`), sess.mgr, { ten: "Cũ" });
    await post(tep(`/${khac}/thu-muc`), sess.mgr, { ten: "Bỏ" });
    const cu = (await rows(`select * from drive_folder where name = 'Cũ'`))[0];
    const bo = (await rows(`select * from drive_folder where name = 'Bỏ'`))[0];
    (drive.items.get(cu.drive_id) as { name: string }).name = "Mới";
    drive.items.delete(bo.drive_id);
    const html = await page();
    expect(html).toContain("Mới");
    expect(html).toContain("Bỏ");
    expect(html).toContain("Không còn trên Drive");
    expect(
      (await rows(`select gone_at from drive_folder where id = $1`, [bo.id]))[0].gone_at,
    ).not.toBeNull();
    // the parent of Khác renamed on Drive: opening Hành chính-level lists never touches our names
    const hc = (await rows(`select id from drive_folder where slot = 'khac'`))[0].id;
    (drive.items.get(khacDrive) as { name: string }).name = "Đổi trên Drive";
    await expire();
    await get(tep(`/${hc}`), sess.plain);
    expect((await rows(`select name from drive_folder where slot = 'khac'`))[0].name).toBe("Khác");
  });
});

describe("what the app did not make is ignored (AC 24)", () => {
  it("a file or folder put on Drive by hand is not shown and gets no row", async () => {
    const hand = drive.addFile("tu-them.pdf", "application/pdf", "other-parent", 5);
    // With drive.file Drive does not list it; the fake lists only what is in the parent, so this
    // one is in another parent: it must neither appear nor be created as a row.
    expect(hand).toBeTruthy();
    const html = await page();
    expect(html).not.toContain("tu-them.pdf");
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });

  it("an unknown child in the list is not imported", async () => {
    drive.addFile("la.pdf", "application/pdf", khacDrive, 5); // listed, but the app has no row
    const html = await page();
    expect(html).not.toContain("la.pdf");
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
    expect(await rows(`select 1 from drive_folder where parent_id = $1`, [khac])).toHaveLength(0);
  });
});

describe("Drive does not answer (AC 23)", () => {
  it("the old list stays with a note; nothing marked; asked again next open", async () => {
    const a = await addFile("a.pdf");
    drive.fail = [{ status: 503 }];
    const html = await page();
    expect(html).toContain("a.pdf");
    expect(html).toContain("Không cập nhật được từ Drive");
    expect(
      (await rows(`select gone_at from drive_file where id = $1`, [a.id]))[0].gone_at,
    ).toBeNull();
    expect(
      (await rows(`select refreshed_at from drive_folder where id = $1`, [khac]))[0].refreshed_at,
    ).toBeNull();
    const again = await page();
    expect(again).not.toContain("Không cập nhật được từ Drive");
  });

  it("an incomplete list marks nothing as gone", async () => {
    const a = await addFile("a.pdf");
    drive.pageLimit = 1;
    for (let i = 0; i < 10; i++) drive.addFile(`h${i}.pdf`, "application/pdf", khacDrive, 1);
    // 11 items at 1 per page, only 5 pages are read: incomplete
    await page();
    expect(
      (await rows(`select gone_at from drive_file where id = $1`, [a.id]))[0].gone_at,
    ).toBeNull();
  });

  it("access revoked: the connection is lost and the page says so", async () => {
    await addFile("a.pdf");
    drive.refreshTokens = new Set();
    forgetAccessToken(A);
    const html = await page();
    expect(html).toContain("Mất kết nối Drive");
    expect(html).toContain("a.pdf");
    expect((await rows(`select status from drive_connection`))[0].status).toBe("lost");
  });
});
