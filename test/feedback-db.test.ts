import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { APP_URL, connect, OWNER_URL, seedLeader, seedUnit } from "./helpers";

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
beforeEach(() => owner.query(`delete from feedback`));

const submit = (
  unit: number | null,
  leader: number | null,
  imgs: Buffer[] = [],
  body = "xin chào",
) =>
  app.query(`select feedback_submit($1, $2, 'gop_y', $3, '{"a":1}'::jsonb, $4::bytea[])`, [
    unit,
    leader,
    body,
    imgs,
  ]);

describe("feedback_submit (spec 008)", () => {
  it("stores the row and its images in order, with no unit", async () => {
    await submit(null, null, [Buffer.from("aa"), Buffer.from("bbb")]);
    const f = (await owner.query(`select * from feedback`)).rows;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ unit_id: null, leader_id: null, kind: "gop_y", body: "xin chào" });
    expect(f[0].debug).toEqual({ a: 1 });
    const i = (await owner.query(`select position, bytes from feedback_image order by position`))
      .rows;
    expect(i.map((r) => [r.position, r.bytes.toString()])).toEqual([
      [1, "aa"],
      [2, "bbb"],
    ]);
  });

  it("refuses a 4th image, a bad kind, a long body and a 400 KB+ image", async () => {
    const b = Buffer.from("x");
    await expect(submit(null, null, [b, b, b, b])).rejects.toThrow(/too many/);
    await expect(
      app.query(`select feedback_submit(null, null, 'x', 'a', null, '{}'::bytea[])`),
    ).rejects.toThrow(/feedback_kind/);
    await expect(submit(null, null, [], "a".repeat(4001))).rejects.toThrow(/feedback_body_len/);
    await expect(submit(null, null, [Buffer.alloc(400001)])).rejects.toThrow(/feedback_image_size/);
    expect((await owner.query(`select count(*)::int c from feedback`)).rows[0].c).toBe(0);
  });
});

describe("no read right for the app role (AC: no screen, no read)", () => {
  it("cannot select, insert, update or delete", async () => {
    await submit(null, null, [Buffer.from("a")]);
    for (const t of ["feedback", "feedback_image"]) {
      for (const q of [`select * from ${t}`, `delete from ${t}`, `update ${t} set id = id`])
        await expect(app.query(q)).rejects.toThrow(/permission denied/);
    }
    await expect(
      app.query(`insert into feedback (kind, body) values ('gop_y', 'x')`),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("retention", () => {
  it("purge_expired deletes feedback older than 6 months, images with it", async () => {
    await submit(null, null, [Buffer.from("old")]);
    await submit(null, null, [Buffer.from("new")]);
    await owner.query(
      `update feedback set created_at = now() - interval '6 months 1 day' where id = (select min(id) from feedback)`,
    );
    await app.query(`select purge_expired()`);
    expect((await owner.query(`select count(*)::int c from feedback`)).rows[0].c).toBe(1);
    expect(
      (await owner.query(`select bytes from feedback_image`)).rows.map((r) => r.bytes.toString()),
    ).toEqual(["new"]);
  });

  it("deleting the unit deletes its feedback; deleting the leader keeps it", async () => {
    const u = await seedUnit(owner, "Đoàn xóa");
    const l = await seedLeader(owner, u, "a@example.com");
    await submit(u, l, [Buffer.from("z")]);
    await owner.query(`delete from account where member_id = $1`, [l]);
    await owner.query(`delete from member where id = $1`, [l]);
    const f = (await owner.query(`select unit_id, leader_id from feedback`)).rows;
    expect(f).toEqual([{ unit_id: u, leader_id: null }]);
    await owner.query(`delete from unit where id = $1`, [u]);
    expect((await owner.query(`select count(*)::int c from feedback`)).rows[0].c).toBe(0);
    expect((await owner.query(`select count(*)::int c from feedback_image`)).rows[0].c).toBe(0);
  });
});
