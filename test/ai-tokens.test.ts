import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withDb, withUnit } from "../src/db/client";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Q1 (database side), K4 (clock rules), J3 (shape): spec 016 T1.
const DAY = 86_400_000;
const T0 = new Date("2026-12-12T00:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

let app: pg.Client;
let owner: pg.Client;
let unitId: number;
let memberId: number;
let clientId: string;

const q = async (text: string, values: unknown[] = []) => (await app.query(text, values)).rows;

/** Issues a code in `unitId` as the app role would (inside the unit's transaction), then exchanges it. */
async function connectAi(access = "a1", refresh = "r1", now = T0) {
  await app.query("begin");
  await app.query(`select set_config('app.unit_id', $1, true)`, [String(unitId)]);
  const ok = (
    await q(
      `select ai_code_issue('c-' || $1, $2, $3, $4, 'https://ai.example/cb', null, 'ch', $5) as ok`,
      [access, clientId, unitId, memberId, now],
    )
  )[0].ok;
  await app.query("commit");
  expect(ok).toBe(true);
  return (
    await q(
      `select * from ai_code_exchange('c-' || $1, $2, 'https://ai.example/cb', 'ch', $1, $3, $4)`,
      [access, clientId, refresh, now],
    )
  )[0];
}
const lookup = async (hash: string, now = T0) =>
  (await q(`select * from ai_token_lookup($1, $2)`, [hash, now]))[0];

beforeAll(async () => {
  app = await connect(APP_URL);
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await app.end();
  await owner.end();
});
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Chùa A");
  memberId = await seedLeader(owner, unitId, "a@example.com", { admin: true });
  clientId = "client-1";
  await q(`select ai_client_register($1, 'Claude', array['https://ai.example/cb'])`, [clientId]);
});

describe("rights", () => {
  it("app role cannot touch client and code tables", async () => {
    for (const t of ["ai_client", "ai_auth_code"])
      await expect(app.query(`select * from ${t}`)).rejects.toThrow(/permission denied/);
  });

  it("unit tables are isolated and cascade with the unit (Q1)", async () => {
    await connectAi();
    const other = await seedUnit(owner, "Chùa B");
    await withDb(APP_URL, async (db) => {
      expect(
        (await withUnit(db, unitId, (tx) => tx.execute(`select id from ai_connection`))).rows,
      ).toHaveLength(1);
      expect(
        (await withUnit(db, other, (tx) => tx.execute(`select id from ai_connection`))).rows,
      ).toHaveLength(0);
    });
    await owner.query(`delete from unit where id = $1`, [unitId]);
    expect((await owner.query(`select 1 from ai_connection`)).rowCount).toBe(0);
  });

  it("refuses a code for another unit, an unknown redirect address or a non-account (Q1)", async () => {
    const other = await seedUnit(owner, "Chùa B");
    await app.query("begin");
    await app.query(`select set_config('app.unit_id', $1, true)`, [String(other)]);
    const issue = async (u: number, m: number, uri: string) =>
      (
        await q(`select ai_code_issue('x', $1, $2, $3, $4, null, 'ch') as ok`, [
          clientId,
          u,
          m,
          uri,
        ])
      )[0].ok;
    expect(await issue(unitId, memberId, "https://ai.example/cb")).toBe(false); // not the open unit
    expect(await issue(other, memberId, "https://ai.example/cb")).toBe(false); // member of another unit
    await app.query(`select set_config('app.unit_id', $1, true)`, [String(unitId)]);
    expect(await issue(unitId, memberId, "https://evil.example/cb")).toBe(false);
    await app.query("commit");
    expect((await owner.query(`select 1 from ai_auth_code`)).rowCount).toBe(0);
  });
});

describe("client registration", () => {
  it("returns nothing at 200 unused clients; a used client does not count", async () => {
    await owner.query(
      `insert into ai_client (client_id, name, redirect_uris) select 'f' || g, 'x', array['https://x/cb'] from generate_series(1, 199) g`,
    );
    const reg = async (id: string) =>
      (await q(`select ai_client_register($1, 'n', array['https://x/cb']) as ok`, [id]))[0].ok;
    expect(await reg("n1")).toBe(false);
    await connectAi();
    expect(await reg("n2")).toBe(true);
  });
  it("lets the app read a client's name and redirect addresses", async () => {
    expect((await q(`select * from ai_client_get($1)`, [clientId]))[0]).toEqual({
      name: "Claude",
      redirect_uris: ["https://ai.example/cb"],
    });
  });
});

describe("code exchange", () => {
  it("works once, with the matching client, address and challenge", async () => {
    const c = await connectAi("a1", "r1");
    expect(c.unit_id).toBe(unitId);
    const again = await q(
      `select * from ai_code_exchange('c-a1', $1, 'https://ai.example/cb', 'ch', 'a2', 'r2', $2)`,
      [clientId, T0],
    );
    expect(again).toEqual([]);
  });
  it("refuses a wrong challenge, address or an old code (K4: 10 minutes)", async () => {
    for (const [uri, ch, now] of [
      ["https://ai.example/cb", "bad", T0],
      ["https://other/cb", "ch", T0],
      ["https://ai.example/cb", "ch", at(11 * 60_000)],
    ] as const) {
      await owner.query(`delete from ai_auth_code`);
      await app.query("begin");
      await app.query(`select set_config('app.unit_id', $1, true)`, [String(unitId)]);
      await q(`select ai_code_issue('cx', $1, $2, $3, 'https://ai.example/cb', null, 'ch', $4)`, [
        clientId,
        unitId,
        memberId,
        T0,
      ]);
      await app.query("commit");
      expect(
        await q(`select * from ai_code_exchange('cx', $1, $2, $3, 'ax', 'rx', $4)`, [
          clientId,
          uri,
          ch,
          now,
        ]),
      ).toEqual([]);
    }
    expect((await owner.query(`select 1 from ai_connection`)).rowCount).toBe(0);
  });
});

describe("token lifetime (K4)", () => {
  it("lets a live token in and stores only what it was given", async () => {
    await connectAi("a1", "r1");
    expect((await lookup("a1")).member_id).toBe(memberId);
    expect(await lookup("nope")).toBeUndefined();
    expect(await lookup("a1", at(61 * 60_000))).toBeUndefined(); // access token: 1 hour
  });
  it("30 days without use ends it; each use extends only the idle limit", async () => {
    await connectAi();
    await owner.query(`update ai_connection set access_expires_at = $1`, [at(400 * DAY)]);
    expect(await lookup("a1", at(29 * DAY))).toBeDefined();
    expect(await lookup("a1", at(29 * DAY + 3_000_000))).toBeDefined();
    const { rows } = await owner.query(`select idle_until, expires_at from ai_connection`);
    expect(rows[0].idle_until.getTime()).toBe(at(29 * DAY + 3_000_000 + 30 * DAY).getTime());
    expect(rows[0].expires_at.getTime()).toBe(at(90 * DAY).getTime());
    expect(await lookup("a1", at(29 * DAY + 3_000_000 + 29 * DAY))).toBeDefined();
    expect(await lookup("a1", at(60 * DAY + 3_000_000 + 30 * DAY))).toBeUndefined();
  });
  it("90 days after the grant it ends however often it was used", async () => {
    await connectAi();
    await owner.query(`update ai_connection set access_expires_at = $1, idle_until = $1`, [
      at(200 * DAY),
    ]);
    expect(await lookup("a1", at(89 * DAY))).toBeDefined();
    expect(await lookup("a1", at(90 * DAY))).toBeUndefined();
  });
  it("revoke is immediate for access and refresh", async () => {
    await connectAi("a1", "r1");
    await q(`select ai_token_revoke('r1')`);
    expect(await lookup("a1")).toBeUndefined();
    expect(
      await q(`select * from ai_token_rotate('r1', $1, 'a2', 'r2', $2)`, [clientId, T0]),
    ).toEqual([]);
    await q(`select ai_token_revoke('unknown')`); // no error
  });
});

describe("refresh rotation", () => {
  const rotate = (old: string, a: string, r: string, now = T0) =>
    q(`select * from ai_token_rotate($1, $2, $3, $4, $5)`, [old, clientId, a, r, now]);
  it("swaps both tokens; the old access token stops working", async () => {
    await connectAi("a1", "r1");
    expect(await rotate("r1", "a2", "r2", at(2 * 60 * 60_000))).toHaveLength(1);
    expect(await lookup("a1", at(2 * 60 * 60_000))).toBeUndefined();
    expect(await lookup("a2", at(2 * 60 * 60_000))).toBeDefined();
  });
  it("reuse of the old refresh token revokes the connection", async () => {
    await connectAi("a1", "r1");
    await rotate("r1", "a2", "r2");
    expect(await rotate("r1", "a3", "r3")).toEqual([]);
    expect(await lookup("a2")).toBeUndefined();
    expect(
      (await owner.query(`select revoked_reason from ai_connection`)).rows[0].revoked_reason,
    ).toBe("reuse");
  });
  it("refuses another client's refresh token and a dead connection", async () => {
    await connectAi("a1", "r1");
    expect(await q(`select * from ai_token_rotate('r1', 'other', 'a2', 'r2', $1)`, [T0])).toEqual(
      [],
    );
    expect(await rotate("r1", "a2", "r2", at(91 * DAY))).toEqual([]);
  });
});

describe("purge_expired", () => {
  it("removes old codes, previews, audit, unused clients and long-dead connections only", async () => {
    await connectAi("a1", "r1", new Date(Date.now() - 200 * DAY)); // ended long ago
    await connectAi("a2", "r2", new Date()); // alive
    await owner.query(
      `insert into ai_audit (unit_id, client_name, tool, outcome, created_at) values ($1, 'Claude', 't', 'ok', now() - interval '13 months'), ($1, 'Claude', 't', 'ok', now())`,
      [unitId],
    );
    const [{ id }] = (await owner.query(`select id from ai_connection where access_hash = 'a2'`))
      .rows;
    await owner.query(
      `insert into ai_preview (id, unit_id, connection_id, kind, rows_hash, result_hash, created_at) values ('old', $1, $2, 'import', 'x', 'y', now() - interval '2 hours'), ('new', $1, $2, 'import', 'x', 'y', now())`,
      [unitId, id],
    );
    await owner.query(
      `insert into ai_touch (unit_id, entity, entity_id, at) values ($1, 'member', 1, now() - interval '31 days'), ($1, 'member', 2, now())`,
      [unitId],
    );
    await owner.query(`update ai_client set created_at = now() - interval '2 days'`);
    await owner.query(
      `insert into ai_client (client_id, name, redirect_uris, created_at) values ('unused', 'x', array['https://x/cb'], now() - interval '2 days')`,
    );
    await q(`select purge_expired()`);
    const ids = async (t: string, c: string) =>
      (await owner.query(`select ${c} as v from ${t} order by 1`)).rows.map((r) => r.v);
    expect(await ids("ai_connection", "access_hash")).toEqual(["a2"]);
    expect(await ids("ai_preview", "id")).toEqual(["new"]);
    expect(await ids("ai_audit", "outcome")).toEqual(["ok"]);
    expect(await ids("ai_touch", "entity_id")).toEqual([2]); // the "Do AI" mark lasts 30 days
    expect(await ids("ai_client", "client_id")).toEqual([clientId]);
  });
});

describe("shape (J3)", () => {
  it("has no column for a name, phone or address anywhere in ai_* tables", async () => {
    const { rows } = await owner.query(
      `select table_name, column_name from information_schema.columns where table_name like 'ai\\_%' and (column_name ~ '(phone|address|full_name|birth|email|note)')`,
    );
    expect(rows).toEqual([]);
  });
});
