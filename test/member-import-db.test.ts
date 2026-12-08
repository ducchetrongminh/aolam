import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

// Spec 003 T3: the `member_import` table (ADR 0012). It holds no personal data: who started the
// import, two hashes and a time.

let owner: pg.Client;
let appDb: pg.Client;
let A: string;
let B: string;
let leaderA: string;
let leaderB: string;
const HASH = "a".repeat(64);

beforeAll(async () => {
  owner = await connect(OWNER_URL);
  appDb = await connect(APP_URL);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  leaderA = await seedLeader(owner, A, "a@example.com");
  leaderB = await seedLeader(owner, B, "b@example.com");
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
  await appDb.end();
});

/** Runs `fn` as the app role inside unit `u`, in a transaction that is rolled back unless `keep`. */
async function inUnit<T>(u: string, fn: () => Promise<T>, keep = false): Promise<T> {
  await appDb.query("begin");
  try {
    await appDb.query(`select set_config('app.unit_id', $1, true)`, [u]);
    return await fn();
  } finally {
    await appDb.query(keep ? "commit" : "rollback");
  }
}
const insert = (u: string, m: string, h = HASH) =>
  appDb.query(
    `insert into member_import (unit_id, member_id, rows_sha256, preview_sha256) values ($1, $2, $3, $3) returning id`,
    [u, m, h],
  );

describe("member_import", () => {
  it("the app role adds and reads an import in its unit only", async () => {
    const id = await inUnit(A, async () => (await insert(A, leaderA)).rows[0].id, true);
    expect(
      await inUnit(A, async () => (await appDb.query(`select id from member_import`)).rows),
    ).toEqual([{ id }]);
    expect(
      await inUnit(B, async () => (await appDb.query(`select id from member_import`)).rows),
    ).toEqual([]);
    await expect(inUnit(B, () => insert(A, leaderA))).rejects.toThrow(/row-level security/);
    await owner.query(`delete from member_import`);
  });

  it("only a Huynh trưởng of the same unit starts it; hashes are SHA-256 hex", async () => {
    await expect(inUnit(A, () => insert(A, leaderB))).rejects.toThrow(/foreign key/);
    const t = await seedTroop(owner, A);
    const ds = await seedDoanSinh(owner, A, t, { name: "Đoàn Sinh Thử" });
    await expect(inUnit(A, () => insert(A, ds))).rejects.toThrow(/foreign key/);
    await expect(inUnit(A, () => insert(A, leaderA, "Trần Văn An"))).rejects.toThrow(
      /member_import_sha256/,
    );
  });

  it("goes with its Huynh trưởng (cascade)", async () => {
    const gone = await seedLeader(owner, A, "gone@example.com");
    await inUnit(A, () => insert(A, gone), true);
    await owner.query(`delete from member where id = $1`, [gone]);
    expect((await owner.query(`select 1 from member_import`)).rowCount).toBe(0);
  });

  it("purge_expired() removes imports older than 24 hours, in every unit (M2)", async () => {
    await inUnit(A, () => insert(A, leaderA), true);
    await inUnit(A, () => insert(A, leaderA, "b".repeat(64)), true);
    await inUnit(B, () => insert(B, leaderB), true);
    await owner.query(
      `update member_import set created_at = now() - interval '25 hours' where rows_sha256 = $1`,
      [HASH],
    );
    await appDb.query(`select purge_expired()`);
    expect((await owner.query(`select rows_sha256 from member_import`)).rows).toEqual([
      { rows_sha256: "b".repeat(64) },
    ]);
    await owner.query(`delete from member_import`);
  });
});
