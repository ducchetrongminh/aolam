import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withDb, withUnit } from "../src/db/client";
import { decryptToken, encryptToken } from "../src/drive-crypto";
import { APP_URL, connect, OWNER_URL, seedUnit } from "./helpers";

const key = (n: number) => btoa(String.fromCharCode(...new Uint8Array(32).fill(n)));
const TOKEN = "1//refresh-token-secret";

describe("drive token encryption", () => {
  it("round-trips", async () => {
    const data = await encryptToken(key(1), 7, 1, TOKEN);
    expect(await decryptToken(key(1), 7, 1, data)).toBe(TOKEN);
  });
  it("does not contain the token and differs each time (random nonce)", async () => {
    const a = await encryptToken(key(1), 7, 1, TOKEN);
    const b = await encryptToken(key(1), 7, 1, TOKEN);
    expect(Buffer.from(a).includes(Buffer.from(TOKEN))).toBe(false);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });
  it("fails for another unit, another key version, another key or tampered bytes", async () => {
    const data = await encryptToken(key(1), 7, 1, TOKEN);
    await expect(decryptToken(key(1), 8, 1, data)).rejects.toThrow();
    await expect(decryptToken(key(1), 7, 2, data)).rejects.toThrow();
    await expect(decryptToken(key(2), 7, 1, data)).rejects.toThrow();
    const bad = data.slice();
    bad.set([(bad[0] ?? 0) ^ 1]);
    await expect(decryptToken(key(1), 7, 1, bad)).rejects.toThrow();
  });
  it("fails closed without a usable key", async () => {
    await expect(encryptToken(undefined, 7, 1, TOKEN)).rejects.toThrow();
    await expect(encryptToken("AAAA", 7, 1, TOKEN)).rejects.toThrow();
  });
});

describe("drive tables", () => {
  let owner: pg.Client;
  let a: number;
  let b: number;
  beforeAll(async () => {
    owner = await connect(OWNER_URL);
    a = await seedUnit(owner, "Drive A");
    b = await seedUnit(owner, "Drive B");
  });
  afterAll(async () => {
    await owner.query(`delete from unit where id = any($1)`, [[a, b]]);
    await owner.end();
  });

  it("stores the encrypted token raw, and one unit never sees another's connection or files", async () => {
    const enc = await encryptToken(key(1), a, 1, TOKEN);
    await owner.query(
      `insert into drive_connection (unit_id, email, token_enc, root_folder_id) values ($1, 'x@example.com', $2, 'root')`,
      [a, enc],
    );
    const folder = (
      await owner.query(
        `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id)
         values ($1, 'unit', 'khac', 'Khác', 'f1', 'root') returning id`,
        [a],
      )
    ).rows[0].id;
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size) values ($1, $2, 'd1', 'a.jpg', 'image/jpeg', 5)`,
      [a, folder],
    );
    const raw = (
      await owner.query(`select token_enc from drive_connection where unit_id = $1`, [a])
    ).rows[0].token_enc as Buffer;
    expect(raw.includes(Buffer.from(TOKEN))).toBe(false);
    await withDb(APP_URL, async (db) => {
      for (const table of ["drive_file", "drive_folder"]) {
        const mine = await withUnit(db, a, (tx) => tx.execute(`select 1 from ${table}`));
        const other = await withUnit(db, b, (tx) => tx.execute(`select 1 from ${table}`));
        expect(mine.rows).toHaveLength(1);
        expect(other.rows).toHaveLength(0);
      }
      const otherConn = await withUnit(db, b, (tx) => tx.execute(`select 1 from drive_connection`));
      expect(otherConn.rows).toHaveLength(0);
    });
  });

  it("deleting the unit removes the connection, folders and files", async () => {
    await owner.query(`delete from unit where id = $1`, [a]);
    for (const table of ["drive_file", "drive_folder", "drive_connection"])
      expect((await owner.query(`select 1 from ${table} where unit_id = $1`, [a])).rowCount).toBe(
        0,
      );
  });
});
