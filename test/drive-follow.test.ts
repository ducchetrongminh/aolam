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
import { encryptToken } from "../src/drive-crypto";
import { FakeDrive } from "./fake-drive";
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

let A: number;
let T1: number;
let T2: number;
let cookie: string;
const tep = (p = "") => `/don-vi/${A}/tep${p}`;
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;
const openId = async (path: string) =>
  Number(((await get(tep(path), cookie)).headers.get("location") as string).split("/").pop());
const folder = async (id: number) =>
  (await rows(`select * from drive_folder where id = $1`, [id]))[0];
const transfer = (member: number, to: number) =>
  owner.query(`update member set troop_id = $2 where id = $1`, [member, to]);
const parents = (driveId: string) => drive.items.get(driveId)?.parents ?? [];

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  await seedLeader(owner, A, "mgr@example.com", { name: "Quản Lý", positions: ["secretary"] });
  T1 = await seedTroop(owner, A, { name: "Đoàn Một" });
  T2 = await seedTroop(owner, A, { name: "Đoàn Hai" });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  cookie = await login("mgr@example.com");
  const root = drive.ensureFolderRaw("Aolam/A");
  const enc = await encryptToken(KEY, A, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, 'ok', $3)`,
    [A, enc, root],
  );
});

/** A Đoàn sinh in T1 with a folder, a Giấy tờ folder and a file in it. */
async function withFolder(name = "Trần Văn Bình") {
  const s = await seedDoanSinh(owner, A, T1, { name });
  const gt = await openId(`/di/member/${s}/giay_to`);
  const gtDrive = (await folder(gt)).drive_id as string;
  const fileDrive = drive.addFile("ho-khau.pdf", "application/pdf", gtDrive, 100);
  await owner.query(
    `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size) values ($1, $2, $3, 'ho-khau.pdf', 'application/pdf', 100)`,
    [A, gt, fileDrive],
  );
  const mrow = (
    await rows(`select * from drive_folder where slot = 'member' and member_id = $1`, [s])
  )[0];
  return { s, gt, mrow, fileDrive };
}

describe("Đoàn sinh changes Đoàn (AC 9)", () => {
  it("opening the member moves the folder under the new Đoàn on Drive and in the list, without a copy", async () => {
    const { s, mrow, gt, fileDrive } = await withFolder();
    await transfer(s, T2);
    const memberFolders = () =>
      [...drive.items.values()].filter((i) => i.name === "Trần Văn Bình").length;
    expect(memberFolders()).toBe(1);
    const id = await openId(`/di/member/${s}`);
    expect(id).toBe(mrow.id);
    const now = await folder(mrow.id);
    const newList = (
      await rows(`select * from drive_folder where slot = 'doan_sinh' and troop_id = $1`, [T2])
    )[0];
    expect(now.parent_id).toBe(newList.id);
    expect(now.drive_parent_id).toBe(newList.drive_id);
    expect(parents(mrow.drive_id)).toEqual([newList.drive_id]);
    expect(memberFolders()).toBe(1);
    // what is inside stays inside
    expect((await folder(gt)).parent_id).toBe(mrow.id);
    expect(parents(fileDrive)).toEqual([(await folder(gt)).drive_id]);
    const page = await (await get(tep(`/${gt}`), cookie)).text();
    const main = page.match(/<main[\s\S]*?<\/main>/)?.[0] ?? page;
    expect(main).toContain("ho-khau.pdf");
    expect(main).toContain("Đoàn Hai");
    expect(main).not.toContain("Đoàn Một");
  });

  it("a member's inner folder opened directly catches up too (breadcrumb)", async () => {
    const { s, gt } = await withFolder();
    await transfer(s, T2);
    const page = await (await get(tep(`/${gt}`), cookie)).text();
    const main = page.match(/<main[\s\S]*?<\/main>/)?.[0] ?? page;
    expect(main).toContain("Đoàn Hai");
    expect(main).not.toContain("Đoàn Một");
    const mrow = (
      await rows(`select * from drive_folder where slot = 'member' and member_id = $1`, [s])
    )[0];
    expect((await folder(mrow.parent_id)).troop_id).toBe(T2);
  });

  it("opening the new Đoàn's list moves up to 5 folders per open", async () => {
    const ms = [];
    for (let i = 0; i < 7; i++) ms.push(await withFolder(`Em ${i}`));
    for (const m of ms) await transfer(m.s, T2);
    const newList = await openId(`/di/troop/${T2}/doan-sinh`);
    await get(tep(`/${newList}`), cookie);
    const moved = async () =>
      (
        await rows(
          `select count(*)::int as n from drive_folder where slot = 'member' and parent_id = $1`,
          [newList],
        )
      )[0].n;
    expect(await moved()).toBe(5);
    await get(tep(`/${newList}`), cookie);
    expect(await moved()).toBe(7);
  });

  it("Drive failing on the move: the Đoàn sinh page still opens; the next open moves it", async () => {
    const { s, mrow } = await withFolder();
    await transfer(s, T2);
    await openId(`/di/troop/${T2}/doan-sinh`); // the new place exists; only the move can fail now
    drive.fail = [{ status: 503 }];
    const r = await get(tep(`/di/member/${s}`), cookie);
    expect(r.status).toBe(303);
    const newList = (
      await rows(`select * from drive_folder where slot = 'doan_sinh' and troop_id = $1`, [T2])
    )[0];
    expect((await folder(mrow.id)).parent_id).not.toBe(newList.id); // the move failed, nothing broke
    expect((await get(r.headers.get("location") as string, cookie)).status).toBe(200);
    expect((await folder(mrow.id)).parent_id).toBe(newList.id); // opening it caught up
  });

  it("nothing to move: no Drive call beyond the refresh", async () => {
    const { s } = await withFolder();
    await get(tep(`/di/member/${s}`), cookie);
    const before = drive.calls.filter((c) => c.method === "PATCH").length;
    await get(tep(`/di/member/${s}`), cookie);
    expect(drive.calls.filter((c) => c.method === "PATCH").length).toBe(before);
  });

  it("a Đoàn sinh with no folder yet gets one under the current Đoàn, nothing moved", async () => {
    const s = await seedDoanSinh(owner, A, T2, { name: "Mới Vào" });
    await get(tep(`/di/member/${s}`), cookie);
    expect(drive.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
    const m = (
      await rows(`select * from drive_folder where slot = 'member' and member_id = $1`, [s])
    )[0];
    expect((await folder(m.parent_id)).troop_id).toBe(T2);
  });
});

describe("the link on the Đoàn sinh page", () => {
  it("shown when Drive is connected, hidden when not", async () => {
    const s = await seedDoanSinh(owner, A, T1, { name: "Trần Văn Bình" });
    const link = `/don-vi/${A}/tep/di/member/${s}`;
    expect(await (await get(`/don-vi/${A}/doan-sinh/${s}`, cookie)).text()).toContain(link);
    await owner.query(`update drive_connection set status = 'lost'`);
    expect(await (await get(`/don-vi/${A}/doan-sinh/${s}`, cookie)).text()).not.toContain(link);
    await owner.query(`delete from drive_connection`);
    expect(await (await get(`/don-vi/${A}/doan-sinh/${s}`, cookie)).text()).not.toContain(link);
  });
});
