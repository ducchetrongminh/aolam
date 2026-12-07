import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { APP_URL, connect, OWNER_URL } from "./helpers";

let app: pg.Client;
let owner: pg.Client;
beforeAll(async () => {
  app = await connect(APP_URL);
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await app.end();
  await owner.end();
});
beforeEach(() => owner.query(`delete from session`));

const q = async (text: string, values: unknown[] = []) => (await app.query(text, values)).rows;

describe("session functions (as the app role)", () => {
  it("cannot touch the table directly", async () => {
    await expect(app.query(`select * from session`)).rejects.toThrow(/permission denied/);
    await expect(app.query(`delete from session`)).rejects.toThrow(/permission denied/);
  });

  it("creates a session keyed by the token hash, with a lowercased email (L6)", async () => {
    await q(`select session_create('h1', 'Teo@Example.com')`);
    expect((await q(`select session_email('h1') as e`))[0].e).toBe("teo@example.com");
    expect((await q(`select session_email('nope') as e`))[0].e).toBeNull();
  });

  it("extends the expiry to 30 days from the last use (L6)", async () => {
    await q(`select session_create('h1', 'a@b.vn')`);
    await owner.query(`update session set expires_at = now() + interval '1 day'`);
    await q(`select session_email('h1')`);
    const { rows } = await owner.query(
      `select expires_at > now() + interval '29 days' as ok from session`,
    );
    expect(rows[0].ok).toBe(true);
  });

  it("returns nothing for an expired session and does not revive it (L6)", async () => {
    await q(`select session_create('h1', 'a@b.vn')`);
    await owner.query(`update session set expires_at = now() - interval '1 second'`);
    expect((await q(`select session_email('h1') as e`))[0].e).toBeNull();
    expect((await q(`select session_email('h1') as e`))[0].e).toBeNull();
  });

  it("deletes the session at logout (L7)", async () => {
    await q(`select session_create('h1', 'a@b.vn')`);
    await q(`select session_create('h2', 'a@b.vn')`);
    await q(`select session_delete('h1')`);
    expect((await q(`select session_email('h1') as e`))[0].e).toBeNull();
    expect((await q(`select session_email('h2') as e`))[0].e).toBe("a@b.vn");
  });
});
