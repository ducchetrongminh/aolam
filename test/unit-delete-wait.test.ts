import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  APP_URL,
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 005, ADR 0014: a unit with Đoàn sinh is deleted only after the 7-day wait, by the daily job.
let owner: pg.Client;
let app: pg.Client;
let A: number;
let B: number;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
  app = await connect(APP_URL);
});
afterAll(async () => {
  await owner.end();
  await app.end();
});

/** Runs `sql` as the app role inside a transaction scoped to `unitId`, like withUnit. */
async function asApp(unitId: number, sql: string, args: unknown[] = []) {
  await app.query("begin");
  try {
    await app.query(`select set_config('app.unit_id', $1, true)`, [unitId]);
    const r = await app.query(sql, args);
    await app.query("commit");
    return r;
  } catch (e) {
    await app.query("rollback");
    throw e;
  }
}
const requestedAgo = (id: number, days: number) =>
  owner.query(
    `update unit set delete_requested_at = now() - make_interval(days => $2) where id = $1`,
    [id, days],
  );
const exists = async (id: number) =>
  (await owner.query(`select 1 from unit where id = $1`, [id])).rowCount === 1;

// A unit with every kind of row, Đoàn sinh in a Đội, so the cascade has to cross the member keys.
async function seedFull(unitId: number, email: string) {
  const mgr = await seedLeader(owner, unitId, email, { admin: true, positions: ["secretary"] });
  const troop = await seedTroop(owner, unitId);
  const squad = await seedSquad(owner, unitId, troop);
  await seedDoanSinh(owner, unitId, troop, { squadId: squad });
  await seedDoanSinh(owner, unitId, troop, { name: "Đã Nghỉ", status: "inactive" });
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
    [unitId, mgr, troop],
  );
  // Spec 007: a Đoàn row and the Ban Thường vụ row of sĩ số gia đình, saved by the manager.
  await owner.query(
    `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present, saved_by)
     values ($1, '2026-11-30', $2, '2026-12-06', 10, 8, 1, 2, $3), ($1, '2026-11-30', null, '2026-12-06', 3, null, null, 3, $3)`,
    [unitId, troop, mgr],
  );
  // Spec 011: an asset of the Đoàn and one of Cả đơn vị, saved by the manager.
  await owner.query(
    `insert into asset (unit_id, troop_id, name, kind, saved_by)
     values ($1, $2, 'Lều', 'camp', $3), ($1, null, 'Trống', 'ritual', $3)`,
    [unitId, troop, mgr],
  );
  // Spec 012: an activity with an attendee (a Đoàn sinh) and its saver, so the purge crosses both tables.
  const act = (
    await owner.query(
      `insert into activity (unit_id, name, kind, starts_on, created_by, attendance_saved_by, attendance_saved_at)
       values ($1, 'Trại', 'camp', '2026-07-10', $2, $2, now()) returning id`,
      [unitId, mgr],
    )
  ).rows[0].id;
  await owner.query(
    `insert into activity_attendee (unit_id, activity_id, member_id, troop_id)
     select $1, $2, id, troop_id from member where unit_id = $1 and kind = 'doan_sinh' limit 1`,
    [unitId, act],
  );
  await owner.query(`insert into allowed_email (unit_id, email) values ($1, 'x@example.com')`, [
    unitId,
  ]);
  await owner.query(
    `insert into join_request (unit_id, email, full_name) values ($1, 'j@example.com', 'Người Xin')`,
    [unitId],
  );
}

async function rowsOf(unitId: number): Promise<Record<string, number>> {
  const { rows: tables } = await owner.query(
    `select table_name from information_schema.columns where table_schema = 'public' and column_name = 'unit_id' order by 1`,
  );
  const out: Record<string, number> = {};
  for (const t of tables)
    out[t.table_name] = (
      await owner.query(`select count(*)::int n from "${t.table_name}" where unit_id = $1`, [
        unitId,
      ])
    ).rows[0].n;
  return out;
}

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedFull(A, "a@example.com");
  await seedFull(B, "b@example.com");
});

describe("who can write the wait", () => {
  it("the app role cannot update delete_requested_at, nor backdate it", async () => {
    await expect(
      asApp(A, `update unit set delete_requested_at = now() - interval '9 days' where id = $1`, [
        A,
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it("request_unit_delete sets it for the current unit only, and keeps the first time", async () => {
    expect((await asApp(A, `select request_unit_delete($1) as ok`, [A])).rows[0].ok).toBe(true);
    const first = (await owner.query(`select delete_requested_at t from unit where id = $1`, [A]))
      .rows[0].t;
    expect(first).not.toBeNull();
    await asApp(A, `select request_unit_delete($1)`, [A]);
    expect(
      (await owner.query(`select delete_requested_at t from unit where id = $1`, [A])).rows[0].t,
    ).toEqual(first);
    // Unit B is untouched, and A's session cannot ask for B.
    expect((await asApp(A, `select request_unit_delete($1) as ok`, [B])).rows[0].ok).toBe(false);
    expect(
      (await owner.query(`select delete_requested_at t from unit where id = $1`, [B])).rows[0].t,
    ).toBeNull();
  });

  it("cancel_unit_delete clears it, for the current unit only", async () => {
    await requestedAgo(A, 2);
    await requestedAgo(B, 2);
    expect((await asApp(A, `select cancel_unit_delete($1) as ok`, [B])).rows[0].ok).toBe(false);
    expect((await asApp(A, `select cancel_unit_delete($1) as ok`, [A])).rows[0].ok).toBe(true);
    const t = (id: number) =>
      owner.query(`select delete_requested_at t from unit where id = $1`, [id]);
    expect((await t(A)).rows[0].t).toBeNull();
    expect((await t(B)).rows[0].t).not.toBeNull();
  });
});

describe("the guard", () => {
  it("refuses deleting a unit that has Đoàn sinh unless the wait is 7 days old", async () => {
    await expect(owner.query(`delete from unit where id = $1`, [A])).rejects.toMatchObject({
      code: "23503",
    });
    await requestedAgo(A, 6);
    await expect(owner.query(`delete from unit where id = $1`, [A])).rejects.toMatchObject({
      code: "23503",
    });
    expect(await exists(A)).toBe(true);
    await requestedAgo(A, 8);
    await owner.query(`delete from unit where id = $1`, [A]);
    expect(await exists(A)).toBe(false);
  });

  it("the app role cannot delete a unit with Đoàn sinh before the wait", async () => {
    await expect(asApp(A, `delete from unit where id = $1`, [A])).rejects.toMatchObject({
      code: "23503",
    });
    expect(await exists(A)).toBe(true);
  });

  it("a Đoàn or Đội that still has members is still refused", async () => {
    await expect(owner.query(`delete from troop where unit_id = $1`, [A])).rejects.toMatchObject({
      code: "23503",
    });
    await expect(owner.query(`delete from squad where unit_id = $1`, [A])).rejects.toMatchObject({
      code: "23503",
    });
  });
});

describe("purge_expired deletes units whose wait is over", () => {
  it("removes every row of a unit 8 days past the request, keeps younger and other units", async () => {
    const C = await seedUnit(owner, "Đơn vị C");
    await seedFull(C, "c@example.com");
    await requestedAgo(A, 8);
    await requestedAgo(C, 6);
    const before = await rowsOf(B);
    await asApp(B, `select purge_expired()`);
    expect(await exists(A)).toBe(false);
    expect(Object.values(await rowsOf(A)).every((n) => n === 0)).toBe(true);
    expect(await exists(C)).toBe(true);
    expect(await exists(B)).toBe(true);
    expect(await rowsOf(B)).toEqual(before);
  });

  it("a unit never asked to be deleted is never purged", async () => {
    await asApp(A, `select purge_expired()`);
    expect(await exists(A)).toBe(true);
  });
});
