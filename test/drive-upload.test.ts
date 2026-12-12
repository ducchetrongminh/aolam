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
const ORIGIN = "http://localhost";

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
const json = (path: string, cookie: string, body: unknown, origin: string | null = ORIGIN) =>
  app.request(
    `http://localhost${path}`,
    {
      method: "POST",
      headers: {
        cookie,
        "content-type": "application/json",
        ...(origin ? { origin } : {}),
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
    env,
  );

const MGR = "mgr@example.com";
const PLAIN = "plain@example.com";
let A: number;
let B: number;
let sess: { mgr: string; plain: string };
let khac: number;
const tep = (p = "", u = A) => `/don-vi/${u}/tep${p}`;
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;

async function connected(unit: number, status: "ok" | "lost" = "ok") {
  const root = drive.ensureFolderRaw(`Aolam/${unit}`);
  const enc = await encryptToken(KEY, unit, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, $3, $4)`,
    [unit, enc, status, root],
  );
}
async function openFolder(path: string, cookie: string): Promise<number> {
  const r = await get(tep(path), cookie);
  return Number((r.headers.get("location") as string).split("/").pop());
}
const start = (id: number, cookie: string, body: object = {}, origin: string | null = ORIGIN) =>
  json(
    tep(`/${id}/bat-dau`, A),
    cookie,
    { name: "a.pdf", size: 100, mime: "application/pdf", ...body },
    origin,
  );
/** What the browser did: the bytes went to Google, the fake file now has a size. */
const finish = (driveId: string, size = 100) => {
  const it = drive.items.get(driveId);
  if (it) it.size = size;
};

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MGR, { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng" });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  sess = { mgr: await login(MGR), plain: await login(PLAIN) };
  await connected(A);
  khac = await openFolder("/di/unit/khac", sess.plain);
});

describe("the upload page", () => {
  it("folder page has the button; page names the folder and loads the script", async () => {
    const f = await (await get(tep(`/${khac}`), sess.plain)).text();
    expect(f).toContain(`href="${tep(`/${khac}/tai-len`)}"`);
    const html = await (await get(tep(`/${khac}/tai-len`), sess.plain)).text();
    expect(html).toContain("Tải lên");
    expect(html).toContain("Khác");
    expect(html).toContain('src="/drive-upload.js"');
    expect(html).toContain(`data-start="${tep(`/${khac}/bat-dau`)}"`);
    expect(html).toContain(`data-done="${tep(`/${khac}/xong`)}"`);
  });

  it("not connected, lost: notice and no upload form (AC 6, 25)", async () => {
    await owner.query(`update drive_connection set status = 'lost'`);
    const html = await (await get(tep(`/${khac}/tai-len`), sess.mgr)).text();
    expect(html).toContain("Mất kết nối Drive");
    expect(html).not.toContain("drive-upload.js");
    expect((await get(tep(`/${khac}`), sess.mgr).then((r) => r.text())).includes("/tai-len")).toBe(
      false,
    );
    await owner.query(`delete from drive_connection`);
    expect(await (await get(tep(`/${khac}/tai-len`), sess.plain)).text()).toContain(
      "Chưa kết nối Drive",
    );
  });

  it("not in the lists the app fills, not in Sao lưu", async () => {
    const doan = await openFolder("/di/unit/doan", sess.plain);
    expect((await get(tep(`/${doan}/tai-len`), sess.plain)).status).toBe(403);
    expect((await start(doan, sess.plain)).status).toBe(403);
    const sl = await openFolder("/di/unit/sao_luu", sess.mgr);
    expect((await get(tep(`/${sl}/tai-len`), sess.mgr)).status).toBe(403);
    expect((await get(tep(`/${sl}/tai-len`), sess.plain)).status).toBe(404);
    expect((await start(sl, sess.plain)).status).toBe(404);
    expect((await start(sl, sess.mgr)).status).toBe(403);
    expect((await get(tep(`/${MISSING_ID}/tai-len`), sess.plain)).status).toBe(404);
  });
});

describe("start (AC 8, 16)", () => {
  it("starts a resumable session in the folder; the body has no file bytes (AC 16)", async () => {
    const r = await start(khac, sess.plain, {
      name: "Biên bản.pdf",
      size: 1234,
      mime: "application/pdf",
    });
    expect(r.status).toBe(200);
    const { sessionUrl } = (await r.json()) as { sessionUrl: string };
    expect(sessionUrl).toMatch(/^https:\/\/upload\.fake\/session\//);
    const call = drive.calls.find((c) => c.url.includes("uploadType=resumable"));
    expect(call?.headers.get("origin")).toBe(ORIGIN);
    expect(call?.headers.get("x-upload-content-length")).toBe("1234");
    const meta = JSON.parse(call?.body ?? "{}");
    expect(meta.name).toBe("Biên bản.pdf");
    const folder = (await rows(`select drive_id from drive_folder where id = $1`, [khac]))[0];
    expect(meta.parents).toEqual([folder.drive_id]);
    expect((call?.body ?? "").length).toBeLessThan(500);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });

  it("any size and type is accepted; odd mime becomes octet-stream; name is cleaned", async () => {
    const big = await start(khac, sess.plain, {
      name: "trai-xuan.mp4",
      size: 5_000_000_000,
      mime: "video/mp4",
    });
    expect(big.status).toBe(200);
    await start(khac, sess.plain, { name: "x\u0000y\n.bin", size: 5, mime: "<script>" });
    const metas = drive.calls
      .filter((c) => c.url.includes("uploadType=resumable"))
      .map((c) => ({ body: JSON.parse(c.body), mime: c.headers.get("x-upload-content-type") }));
    expect(metas[1]?.body.name).toBe("x y .bin");
    expect(metas[1]?.mime).toBe("application/octet-stream");
  });

  it("bad bodies are 400 with a Vietnamese message", async () => {
    for (const b of [
      { size: 0 },
      { size: -1 },
      { size: 1.5 },
      { size: "9" },
      { name: "" },
      { name: 5 },
    ]) {
      const r = await start(khac, sess.plain, b);
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(((await r.json()) as { error: string }).error).toMatch(/\S/);
    }
    expect((await json(tep(`/${khac}/bat-dau`), sess.plain, "{nope")).status).toBe(400);
  });

  it("another origin is refused: the origin is what Google will let upload", async () => {
    expect((await start(khac, sess.plain, {}, "https://evil.example")).status).toBe(400);
    expect((await start(khac, sess.plain, {}, null)).status).toBe(400);
    expect(drive.calls.some((c) => c.url.includes("uploadType=resumable"))).toBe(false);
  });

  it("another unit's folder is 404; not logged in is refused", async () => {
    await connected(B);
    await owner.query(
      `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id)
       values ($1, 'unit', 'khac', 'Khác', 'zz', 'r')`,
      [B],
    );
    const id = (await rows(`select id from drive_folder where unit_id = $1`, [B]))[0].id;
    expect((await start(id, sess.mgr)).status).toBe(404);
    expect((await start(khac, "")).status).not.toBe(200);
  });

  it("Drive full → 502 with the Vietnamese message; revoked → 409 and lost (AC 17, 25)", async () => {
    drive.fail = [{ status: 403, reason: "storageQuotaExceeded" }];
    const r = await start(khac, sess.plain);
    expect(r.status).toBe(502);
    expect(((await r.json()) as { error: string }).error).toContain("hết dung lượng");
    drive.refreshTokens = new Set();
    forgetAccessToken(A);
    const lost = await start(khac, sess.mgr);
    expect(lost.status).toBe(409);
    expect(((await lost.json()) as { code: string }).code).toBe("lost");
    expect((await rows(`select status from drive_connection`))[0].status).toBe("lost");
  });

  it("not connected: 409", async () => {
    await owner.query(`update drive_connection set status = 'lost'`);
    const r = await start(khac, sess.plain);
    expect(r.status).toBe(409);
  });
});

describe("done (AC 8)", () => {
  const done = (id: number, cookie: string, driveId: unknown) =>
    json(tep(`/${id}/xong`), cookie, { driveId });
  async function begun(name = "a.pdf") {
    const r = await start(khac, sess.plain, { name, size: 100 });
    const { sessionUrl } = (await r.json()) as { sessionUrl: string };
    return sessionUrl.split("/").pop() as string;
  }

  it("records the file from what Drive says, not from the browser", async () => {
    const id = await begun("Giấy khai sinh.pdf");
    finish(id, 4096);
    const r = await done(khac, sess.plain, id);
    expect(r.status).toBe(200);
    const row = (await rows(`select * from drive_file`))[0];
    expect(row.drive_id).toBe(id);
    expect(row.name).toBe("Giấy khai sinh.pdf");
    expect(Number(row.size)).toBe(4096);
    expect(row.mime).toBe("application/pdf");
    expect(row.folder_id).toBe(khac);
    expect(row.uploaded_by).not.toBeNull();
    const html = await (await get(tep(`/${khac}`), sess.mgr)).text();
    expect(html).toContain("Giấy khai sinh.pdf");
    expect(html).toContain("4 KB");
  });

  it("twice is one row", async () => {
    const id = await begun();
    finish(id);
    expect((await done(khac, sess.plain, id)).status).toBe(200);
    expect((await done(khac, sess.mgr, id)).status).toBe(200);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(1);
  });

  it("refuses what is not in this folder, empty, trashed or missing", async () => {
    const other = await openFolder("/di/unit/tai_chinh", sess.plain);
    const id = await begun();
    finish(id);
    expect((await done(other, sess.plain, id)).status).toBe(400);
    const empty = await begun("e.pdf");
    expect((await done(khac, sess.plain, empty)).status).toBe(400);
    const gone = await begun("g.pdf");
    finish(gone);
    (drive.items.get(gone) as { trashed: boolean }).trashed = true;
    expect((await done(khac, sess.plain, gone)).status).toBe(400);
    expect((await done(khac, sess.plain, "nope")).status).toBe(400);
    expect((await done(khac, sess.plain, 5)).status).toBe(400);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });

  it("Sao lưu and the app-filled lists take no uploads", async () => {
    const sl = await openFolder("/di/unit/sao_luu", sess.mgr);
    expect((await done(sl, sess.plain, "x")).status).toBe(404);
    expect((await done(sl, sess.mgr, "x")).status).toBe(403);
  });
});

describe("Đoàn sinh shortcut", () => {
  it("Giấy tờ folder of a Đoàn sinh takes an upload", async () => {
    const t = await seedTroop(owner, A, { name: "Đoàn Thiếu 1" });
    const s = await seedDoanSinh(owner, A, t, { name: "Trần Văn Bình" });
    const g = await openFolder(`/di/member/${s}/giay_to`, sess.plain);
    const r = await start(g, sess.plain, { name: "ho-khau.pdf" });
    expect(r.status).toBe(200);
    const id = ((await r.json()) as { sessionUrl: string }).sessionUrl.split("/").pop() as string;
    finish(id);
    expect((await json(tep(`/${g}/xong`), sess.plain, { driveId: id })).status).toBe(200);
    const row = (await rows(`select folder_id from drive_file`))[0];
    expect(row.folder_id).toBe(g);
  });
});
