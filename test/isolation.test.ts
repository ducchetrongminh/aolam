import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withDb, withUnit } from "../src/db/client";
import { isolationProblems } from "./catalog";
import { APP_URL, connect, OWNER_URL } from "./helpers";

// Every function the app role may call (plan 002, Data). Add new ones here.
const APP_FUNCTIONS = [
  "session_create",
  "session_email",
  "session_delete",
  "my_units",
  "units_in_commune",
  "unit_by_token",
  "join_unit",
  "cancel_my_request",
  "purge_expired",
  "request_unit_delete",
  "cancel_unit_delete",
];
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
let owner: pg.Client;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
  await owner.query(`drop table if exists scratch_thing`);
  // Same shape every unit table will have (plan 002, Data).
  await owner.query(
    `create table scratch_thing (id serial primary key, unit_id uuid not null, name text not null)`,
  );
  await owner.query(`alter table scratch_thing enable row level security`);
  await owner.query(
    `create policy unit_isolation on scratch_thing using (unit_id = NULLIF(current_setting('app.unit_id', true), '')::uuid)`,
  );
  await owner.query(
    `insert into scratch_thing (unit_id, name) values ($1, 'a1'), ($1, 'a2'), ($2, 'b1')`,
    [A, B],
  );
});

afterAll(async () => {
  await owner.query(`drop table if exists scratch_thing`);
  await owner.end();
});

describe("withUnit and row-level security (as the app role)", () => {
  it("shows only the open unit's rows", () =>
    withDb(APP_URL, async (db) => {
      const rows = await withUnit(db, A, (tx) =>
        tx.execute(`select name from scratch_thing order by name`),
      );
      expect(rows.rows.map((r) => r.name)).toEqual(["a1", "a2"]);
      const other = await withUnit(db, B, (tx) => tx.execute(`select name from scratch_thing`));
      expect(other.rows.map((r) => r.name)).toEqual(["b1"]);
    }));

  it("shows nothing without a unit, and the setting does not outlive the transaction", () =>
    withDb(APP_URL, async (db) => {
      await withUnit(db, A, async () => {});
      expect((await db.execute(`select name from scratch_thing`)).rows).toEqual([]);
    }));

  it("refuses to write another unit's row", () =>
    withDb(APP_URL, async (db) => {
      await expect(
        withUnit(db, A, (tx) =>
          tx.execute(`insert into scratch_thing (unit_id, name) values ('${B}', 'x')`),
        ),
      ).rejects.toThrow();
    }));

  it("rejects a unit id that is not a uuid", () =>
    withDb(APP_URL, async (db) => {
      await expect(
        withUnit(db, "x'; drop table scratch_thing; --", async () => {}),
      ).rejects.toThrow();
    }));
});

describe("catalog test (ADR 0007)", () => {
  it("passes on the real database", async () => {
    expect(await isolationProblems(owner, "aolam_app", APP_FUNCTIONS)).toEqual([]);
  });

  it("detects a unit table without row-level security", async () => {
    await owner.query(`create table scratch_bad (unit_id uuid)`);
    try {
      expect(await isolationProblems(owner)).toContain(
        "scratch_bad has unit_id but no row-level security",
      );
    } finally {
      await owner.query(`drop table scratch_bad`);
    }
  });

  it("detects a policy that is not the standard one", async () => {
    await owner.query(`create table scratch_open (unit_id uuid)`);
    await owner.query(`alter table scratch_open enable row level security`);
    await owner.query(`create policy p on scratch_open using (true)`);
    try {
      expect(await isolationProblems(owner)).toContain(
        "scratch_open has unit_id but no standard policy",
      );
    } finally {
      await owner.query(`drop table scratch_open`);
    }
  });

  it("detects a function the app role can call", async () => {
    await owner.query(`create function scratch_fn() returns int language sql as 'select 1'`);
    try {
      expect(await isolationProblems(owner)).not.toContain("aolam_app can call scratch_fn()");
      await owner.query(`grant execute on function scratch_fn() to aolam_app`);
      expect(await isolationProblems(owner)).toContain("aolam_app can call scratch_fn()");
    } finally {
      await owner.query(`drop function scratch_fn()`);
    }
  });

  it("detects a role that owns tables, or is a superuser", async () => {
    // aolam_owner stands in for a badly configured app role; postgres is a superuser.
    expect(await isolationProblems(owner, "aolam_owner")).toContain(
      "aolam_owner owns scratch_thing",
    );
    expect(await isolationProblems(owner, "postgres")).toContain("postgres is a superuser");
  });
});
