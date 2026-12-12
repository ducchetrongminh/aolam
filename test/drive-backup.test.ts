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
import { backupFileName } from "../src/export";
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
const ORIGIN = "http://localhost";

describe("backupFileName", () => {
  it("Sao-luu-<unit in ASCII>-<yyyy-mm-dd>.xlsx", () => {
    expect(backupFileName("GĐPT Liên Hoa", "2026-12-12")).toBe(
      "Sao-luu-GDPT-Lien-Hoa-2026-12-12.xlsx",
    );
    expect(backupFileName("", "2026-01-05")).toBe("Sao-luu-du-lieu-don-vi-2026-01-05.xlsx");
  });
});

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
const json = async (
  path: string,
  cookie: string,
  body: unknown,
  origin: string | null = ORIGIN,
): Promise<Response> =>
  app.request(
    `http://localhost${path}`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/json", ...(origin ? { origin } : {}) },
      body: JSON.stringify(body),
    },
    env,
  );

let A: number;
let sess: { mgr: string; plain: string };
const page = () => `/don-vi/${A}/xuat-du-lieu`;
const start = (cookie: string, body: object = { size: 5000 }, origin: string | null = ORIGIN) =>
  json(`${page()}/sao-luu/bat-dau`, cookie, body, origin);
const done = (cookie: string, driveId: unknown) =>
  json(`${page()}/sao-luu/xong`, cookie, { driveId });
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;

async function connected(status: "ok" | "lost" = "ok") {
  const root = drive.ensureFolderRaw("Aolam/A");
  const enc = await encryptToken(KEY, A, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, $3, $4)`,
    [A, enc, status, root],
  );
}

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "GĐPT Liên Hoa");
  await seedLeader(owner, A, "mgr@example.com", { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, A, "plain@example.com", { name: "Huynh Trưởng" });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  sess = { mgr: await login("mgr@example.com"), plain: await login("plain@example.com") };
});

describe("the export page", () => {
  it("connected: the backup button and its hooks next to the download", async () => {
    await connected();
    const html = await (await get(page(), sess.mgr)).text();
    expect(html).toContain("Tải tệp Excel");
    expect(html).toContain("Lưu bản sao lưu lên Drive");
    expect(html).toContain(`data-start="${page()}/sao-luu/bat-dau"`);
    expect(html).toContain(`data-done="${page()}/sao-luu/xong"`);
    expect(html).toContain('src="/drive-backup.js"');
  });

  it("not connected or lost: a notice and a way to connect, no button; the download stays", async () => {
    let html = await (await get(page(), sess.mgr)).text();
    expect(html).toContain("Chưa lưu lên Drive được");
    expect(html).toContain(`href="/don-vi/${A}/drive"`);
    expect(html).not.toContain("Lưu bản sao lưu lên Drive");
    expect(html).toContain("Tải tệp Excel");
    await connected("lost");
    html = await (await get(page(), sess.mgr)).text();
    expect(html).toContain("Mất kết nối Drive");
    expect(html).not.toContain("drive-backup.js");
  });

  it("other Huynh trưởng: no page, no routes (AC 22)", async () => {
    await connected();
    expect((await get(page(), sess.plain)).status).toBe(403);
    expect((await start(sess.plain)).status).toBe(403);
    expect((await done(sess.plain, "x")).status).toBe(403);
    expect(drive.calls.some((c) => c.url.includes("uploadType=resumable"))).toBe(false);
  });
});

describe("backup upload (AC 22)", () => {
  beforeEach(() => connected());

  it("starts in Hành chính › Sao lưu, made on the way, named by us, size only from the browser", async () => {
    const r = await start(sess.mgr, { size: 4321, name: "evil.exe", mime: "text/html" });
    expect(r.status).toBe(200);
    const slots = (await rows(`select slot, manager_only from drive_folder order by id`)).map(
      (x) => [x.slot, x.manager_only],
    );
    expect(slots).toEqual([
      ["hanh_chinh", false],
      ["sao_luu", true],
    ]);
    const call = drive.calls.find((c) => c.url.includes("uploadType=resumable"));
    const meta = JSON.parse(call?.body ?? "{}");
    expect(meta.name).toMatch(/^Sao-luu-GDPT-Lien-Hoa-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(call?.headers.get("x-upload-content-type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(call?.headers.get("x-upload-content-length")).toBe("4321");
    const sl = (await rows(`select drive_id from drive_folder where slot = 'sao_luu'`))[0];
    expect(meta.parents).toEqual([sl.drive_id]);
  });

  it("done records the file in Sao lưu; managers see it, others do not; a second backup is a new file", async () => {
    const one = ((await (await start(sess.mgr)).json()) as { sessionUrl: string }).sessionUrl
      .split("/")
      .pop() as string;
    (drive.items.get(one) as { size: number }).size = 5000;
    const r = await done(sess.mgr, one);
    expect(r.status).toBe(200);
    const row = (
      await rows(`select f.*, d.slot from drive_file f join drive_folder d on d.id = f.folder_id`)
    )[0];
    expect(row.slot).toBe("sao_luu");
    expect(((await r.json()) as { driveId: string }).driveId).toBe(row.drive_id); // the page opens it on Drive
    expect(Number(row.size)).toBe(5000);
    const two = ((await (await start(sess.mgr)).json()) as { sessionUrl: string }).sessionUrl
      .split("/")
      .pop() as string;
    (drive.items.get(two) as { size: number }).size = 5000;
    await done(sess.mgr, two);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(2);
    expect(await rows(`select 1 from drive_folder where slot = 'sao_luu'`)).toHaveLength(1);
    const fid = (await rows(`select id from drive_folder where slot = 'sao_luu'`))[0].id;
    expect(await (await get(`/don-vi/${A}/tep/${fid}`, sess.mgr)).text()).toContain(
      "Sao-luu-GDPT-Lien-Hoa",
    );
    expect((await get(`/don-vi/${A}/tep/${fid}`, sess.plain)).status).toBe(404);
  });

  it("done without a started session, empty or foreign files are refused", async () => {
    const one = ((await (await start(sess.mgr)).json()) as { sessionUrl: string }).sessionUrl
      .split("/")
      .pop() as string;
    expect((await done(sess.mgr, "nope")).status).toBe(400);
    expect((await done(sess.mgr, one)).status).toBe(400); // size 0: Google has no bytes
    expect((await done(sess.mgr, 5)).status).toBe(400);
  });

  it("done before any backup was started: 404 (no Sao lưu folder yet)", async () => {
    expect((await done(sess.mgr, "x")).status).toBe(404);
  });

  it("another origin and bad sizes are refused", async () => {
    expect((await start(sess.mgr, { size: 5 }, "https://evil.example")).status).toBe(400);
    expect((await start(sess.mgr, { size: 0 })).status).toBe(400);
    expect((await start(sess.mgr, { size: "x" })).status).toBe(400);
  });

  it("Drive full: 502 and Vietnamese; revoked: 409 lost; not connected: 409", async () => {
    await start(sess.mgr); // makes the folders
    drive.fail = [{ status: 403, reason: "storageQuotaExceeded" }];
    const r = await start(sess.mgr);
    expect(r.status).toBe(502);
    expect(((await r.json()) as { error: string }).error).toContain("hết dung lượng");
    drive.refreshTokens = new Set();
    forgetAccessToken(A);
    expect((await start(sess.mgr)).status).toBe(409);
    expect((await rows(`select status from drive_connection`))[0].status).toBe("lost");
    expect((await start(sess.mgr)).status).toBe(409);
  });
});

describe("the backup never reaches Drive by the ordinary upload", () => {
  it("upload routes still refuse Sao lưu", async () => {
    await connected();
    await start(sess.mgr);
    const fid = (await rows(`select id from drive_folder where slot = 'sao_luu'`))[0].id;
    expect(
      (await json(`/don-vi/${A}/tep/${fid}/bat-dau`, sess.mgr, { name: "a", size: 5 })).status,
    ).toBe(403);
  });
});
