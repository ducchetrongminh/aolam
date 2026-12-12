import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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

// ADR 0029: the shape of drive_folder and drive_file, and what a delete does to them.
let owner: pg.Client;
let app: pg.Client;
let unitId: number;
let troopId: number;
let memberId: number;
let leaderId: number;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
  app = await connect(APP_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
  await app.end();
});
beforeEach(async () => {
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Liên Hoa");
  troopId = await seedTroop(owner, unitId);
  memberId = await seedDoanSinh(owner, unitId, troopId);
  leaderId = await seedLeader(owner, unitId, "a@example.com");
});

type F = {
  subject?: string;
  slot?: string | null;
  troop?: number | null;
  member?: number | null;
  parent?: number | null;
  driveId?: string;
  name?: string;
};
const folder = async (f: F = {}, unit = unitId) =>
  (
    await owner.query(
      `insert into drive_folder (unit_id, parent_id, subject, troop_id, member_id, slot, name, drive_id, drive_parent_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'root') returning id`,
      [
        unit,
        f.parent ?? null,
        f.subject ?? "unit",
        f.troop ?? null,
        f.member ?? null,
        f.slot === undefined ? "khac" : f.slot,
        f.name ?? "Khác",
        f.driveId ?? crypto.randomUUID(),
      ],
    )
  ).rows[0].id as number;
const file = async (folderId: number, driveId: string = crypto.randomUUID()) =>
  (
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size) values ($1, $2, $3, 'a.pdf', 'application/pdf', 10) returning id`,
      [unitId, folderId, driveId],
    )
  ).rows[0].id as number;
const count = async (table: string) =>
  Number((await owner.query(`select count(*) from ${table}`)).rows[0].count);

describe("drive_folder", () => {
  it("one system folder per subject and slot, also when the subject columns are null", async () => {
    await folder({ slot: "khac" });
    await expect(folder({ slot: "khac" })).rejects.toThrow(/unique|duplicate/i);
    await folder({ subject: "troop", troop: troopId, slot: "troop", name: "Đoàn" });
    await expect(
      folder({ subject: "troop", troop: troopId, slot: "troop", name: "Đoàn" }),
    ).rejects.toThrow(/unique|duplicate/i);
  });
  it("user-made folders (no slot) may repeat a name", async () => {
    await folder({ slot: null, name: "Trại" });
    await folder({ slot: null, name: "Trại" });
    expect(await count("drive_folder")).toBe(2);
  });
  it("the subject columns must match the subject", async () => {
    await expect(folder({ subject: "troop", troop: null, slot: "troop" })).rejects.toThrow(
      /check/i,
    );
    await expect(folder({ subject: "member", member: null, slot: "member" })).rejects.toThrow(
      /check/i,
    );
    await expect(folder({ subject: "unit", troop: troopId, slot: "khac" })).rejects.toThrow(
      /check/i,
    );
    await expect(folder({ subject: "leader", troop: troopId, member: leaderId })).rejects.toThrow(
      /check/i,
    );
    await expect(folder({ subject: "other" })).rejects.toThrow(/check/i);
  });
  it("a Drive id is used once per unit", async () => {
    await folder({ driveId: "D1" });
    await expect(folder({ slot: null, driveId: "D1" })).rejects.toThrow(/unique|duplicate/i);
  });
  it("a parent must be in the same unit", async () => {
    const other = await seedUnit(owner, "Khác");
    const p = await folder({ slot: "hanh_chinh", name: "Hành chính" }, other);
    await expect(folder({ parent: p })).rejects.toThrow(/foreign key/i);
  });
  it("deleting a parent removes its sub-folders and files (rows only)", async () => {
    const p = await folder({ slot: "hanh_chinh", name: "Hành chính" });
    const c = await folder({ parent: p, slot: "bien_ban", name: "Biên bản họp" });
    await file(c);
    await owner.query(`delete from drive_folder where id = $1`, [p]);
    expect(await count("drive_folder")).toBe(0);
    expect(await count("drive_file")).toBe(0);
  });
  it("deleting a Đoàn sinh removes the folder rows of that person", async () => {
    const f = await folder({ subject: "member", member: memberId, slot: "member", name: "An" });
    await file(f);
    await owner.query(`delete from member where id = $1`, [memberId]);
    expect(await count("drive_folder")).toBe(0);
    expect(await count("drive_file")).toBe(0);
  });
  it("deleting a Đoàn removes its folder rows (files stay on Drive, ADR 0029)", async () => {
    const t = await seedTroop(owner, unitId, { name: "Đoàn Hai" });
    const f = await folder({ subject: "troop", troop: t, slot: "troop", name: "Hai" });
    await file(f);
    await owner.query(`delete from troop where id = $1`, [t]);
    expect(await count("drive_folder")).toBe(0);
    expect(await count("drive_file")).toBe(0);
  });
  it("deleting a Huynh trưởng keeps the files they uploaded", async () => {
    const f = await folder();
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size, uploaded_by)
       values ($1, $2, 'X', 'a', 'text/plain', 1, $3)`,
      [unitId, f, leaderId],
    );
    await owner.query(`delete from account where member_id = $1`, [leaderId]);
    await owner.query(`delete from member where id = $1`, [leaderId]);
    const r = await owner.query(`select uploaded_by from drive_file`);
    expect(r.rows).toEqual([{ uploaded_by: null }]);
  });
  it("deleting the unit removes everything", async () => {
    await file(await folder());
    await owner.query(`delete from member where kind = 'doan_sinh'`);
    await owner.query(`delete from unit where id = $1`, [unitId]);
    expect(await count("drive_folder")).toBe(0);
    expect(await count("drive_file")).toBe(0);
  });
});

describe("drive_file", () => {
  it("a Drive id is used once per unit", async () => {
    const f = await folder();
    await file(f, "Y");
    await expect(file(f, "Y")).rejects.toThrow(/unique|duplicate/i);
  });
  it("size is not negative", async () => {
    const f = await folder();
    await expect(
      owner.query(
        `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size) values ($1, $2, 'Z', 'a', 'x', -1)`,
        [unitId, f],
      ),
    ).rejects.toThrow(/check/i);
  });
  it("a folder in another unit is refused", async () => {
    const other = await seedUnit(owner, "Khác");
    const f = await folder({}, other);
    await expect(file(f)).rejects.toThrow(/foreign key/i);
  });
});

describe("row-level security", () => {
  it("the app role sees only the unit it is set to", async () => {
    const other = await seedUnit(owner, "Khác");
    await folder({}, unitId);
    await folder({}, other);
    await app.query("begin");
    await app.query(`select set_config('app.unit_id', $1, true)`, [String(unitId)]);
    const r = await app.query(`select unit_id from drive_folder`);
    await app.query("rollback");
    expect(r.rows).toEqual([{ unit_id: unitId }]);
  });
});
