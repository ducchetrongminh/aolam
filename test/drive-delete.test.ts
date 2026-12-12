import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { encryptToken } from "../src/drive-crypto";
import { FakeDrive } from "./fake-drive";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 013 AC 26: deleting a unit revokes the Drive grant (best effort) and our rows go; deleting a
// Đoàn, Đoàn sinh or Huynh trưởng drops their folder rows; Drive itself is never touched.

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(5)));
const env = {
  DATABASE_URL: APP_URL,
  TEST_LOGIN: "1",
  DRIVE_TOKEN_KEY: KEY,
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "sec",
};
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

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
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const post = (path: string, cookie: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });

const MGR = "mgr@example.com";
const NAME = "Đơn vị A";
let A: number;
let mgr: number;

async function connectDrive(unit: number, by: number) {
  const tokenEnc = await encryptToken(KEY, unit, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, root_folder_id, connected_by)
     values ($1, 'shared@gmail.com', $2, 1, 'root', $3)`,
    [unit, Buffer.from(tokenEnc), by],
  );
}
const folder = (
  unit: number,
  subject: string,
  name: string,
  ids: { troop?: number; member?: number } = {},
) =>
  owner.query(
    `insert into drive_folder (unit_id, subject, name, drive_id, drive_parent_id, troop_id, member_id)
     values ($1, $2, $3, $4, 'root', $5, $6)`,
    [unit, subject, name, `D-${name}`, ids.troop ?? null, ids.member ?? null],
  );
const folders = async (unit = A) =>
  (
    await owner.query(`select name from drive_folder where unit_id = $1 order by name`, [unit])
  ).rows.map((r) => r.name as string);
const revoked = () => drive.calls.some((c) => c.url.includes("/revoke"));
const driveDeletes = () => drive.calls.filter((c) => c.method === "DELETE");

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, NAME);
  mgr = await seedLeader(owner, A, MGR, { admin: true, positions: ["unit_head"] });
  drive = new FakeDrive();
  vi.stubGlobal("fetch", drive.fetch);
});

describe("unit delete", () => {
  it("a unit with no Đoàn sinh: revokes, deletes at once, never deletes on Drive", async () => {
    await connectDrive(A, mgr);
    await folder(A, "unit", "Khác");
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, await login(MGR), { ten: NAME });
    expect(res.status).toBe(303);
    expect(revoked()).toBe(true);
    expect(driveDeletes()).toHaveLength(0);
    expect((await owner.query(`select 1 from unit where id = $1`, [A])).rowCount).toBe(0);
    expect((await owner.query(`select 1 from drive_connection`)).rowCount).toBe(0);
    expect((await owner.query(`select 1 from drive_folder`)).rowCount).toBe(0);
  });

  it("a unit that waits: revokes now and shows Drive as lost, the unit waits", async () => {
    await connectDrive(A, mgr);
    const troop = await seedTroop(owner, A, { name: "Oanh Vũ", branch: "dong", gender: "nam" });
    await seedDoanSinh(owner, A, troop, { name: "Em Một" });
    const cookie = await login(MGR);
    await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: NAME });
    expect(revoked()).toBe(true);
    const row = (await owner.query(`select status from drive_connection`)).rows[0];
    expect(row.status).toBe("lost");
    expect((await owner.query(`select 1 from unit where id = $1`, [A])).rowCount).toBe(1);
  });

  it("Google unreachable: the unit still goes", async () => {
    await connectDrive(A, mgr);
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, await login(MGR), { ten: NAME });
    expect(res.status).toBe(303);
    expect((await owner.query(`select 1 from unit where id = $1`, [A])).rowCount).toBe(0);
  });

  it("a unit never connected to Drive: no call to Google", async () => {
    await post(`/don-vi/${A}/xoa/xac-nhan`, await login(MGR), { ten: NAME });
    expect(drive.calls).toHaveLength(0);
  });
});

describe("Đoàn, Đoàn sinh, Huynh trưởng delete: our rows go, Drive stays (AC 26)", () => {
  it("Đoàn", async () => {
    await connectDrive(A, mgr);
    const t = await seedTroop(owner, A, { name: "Oanh Vũ", branch: "dong", gender: "nam" });
    await folder(A, "unit", "Khác");
    await folder(A, "troop", "Oanh Vũ", { troop: t });
    const res = await post(`/don-vi/${A}/doan/${t}/xoa`, await login(MGR), { chuyen_den: "" });
    expect(res.status).toBe(303);
    expect(await folders()).toEqual(["Khác"]);
    expect(driveDeletes()).toHaveLength(0);
  });

  it("Đoàn sinh (hard delete)", async () => {
    await connectDrive(A, mgr);
    const t = await seedTroop(owner, A, { name: "Oanh Vũ", branch: "dong", gender: "nam" });
    const ds = await seedDoanSinh(owner, A, t, { name: "Em Một" });
    await folder(A, "member", "Em Một", { member: ds });
    const f = (await owner.query(`select id from drive_folder`)).rows[0].id;
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size) values ($1, $2, 'F1', 'a.pdf', 'application/pdf', 1)`,
      [A, f],
    );
    await owner.query(`delete from member where id = $1`, [ds]);
    expect(await folders()).toEqual([]);
    expect((await owner.query(`select 1 from drive_file`)).rowCount).toBe(0);
    expect(driveDeletes()).toHaveLength(0);
  });

  it("Huynh trưởng", async () => {
    await connectDrive(A, mgr);
    const other = await seedLeader(owner, A, "other@example.com", { name: "Huynh Hai" });
    await folder(A, "leader", "Huynh Hai", { member: other });
    await owner.query(`delete from member where id = $1`, [other]);
    expect(await folders()).toEqual([]);
    expect((await owner.query(`select 1 from drive_connection`)).rowCount).toBe(1);
    expect(driveDeletes()).toHaveLength(0);
  });
});
