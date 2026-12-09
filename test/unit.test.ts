import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { withDb, withUnit } from "../src/db/client";
import { rolesOf } from "../src/unit";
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

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, cookie = "") =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner); // other files delete units without removing Đoàn sinh first
  await owner.end();
});

let A: string;
let B: string;
let C: string;
const ME = "me@example.com";

/** Logs in through the test login; returns the cookie header. */
async function login(email: string, extra = ""): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  const s = res.headers.getSetCookie().find((c) => c.startsWith("session="));
  return [s?.split(";")[0], extra].filter(Boolean).join("; ");
}

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner); // cascades to leaders and positions
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  C = await seedUnit(owner, "Đơn vị C (không thuộc)");
  await seedLeader(owner, A, ME, { name: "Tên Ở A" });
  await seedLeader(owner, B, ME, { name: "Tên Ở B" });
  await seedLeader(owner, C, "other@example.com");
});

describe("members of kind doan_sinh (ADR 0011)", () => {
  it("cannot hold a position, and an account of one does not let anyone in", async () => {
    const kid = await seedDoanSinh(owner, A, await seedTroop(owner, A), { name: "Em" });
    await expect(
      owner.query(
        `insert into "position" (unit_id, member_id, kind) values ($1, $2, 'secretary')`,
        [A, kid],
      ),
    ).rejects.toThrow();
    await expect(
      owner.query(
        `insert into "position" (unit_id, member_id, member_kind, kind) values ($1, $2, 'doan_sinh', 'secretary')`,
        [A, kid],
      ),
    ).rejects.toThrow();
    await owner.query(
      `insert into account (unit_id, member_id, email) values ($1, $2, 'em@example.com')`,
      [A, kid],
    );
    const res = await call(`/don-vi/${A}/`, await login("em@example.com"));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("khong-vao-duoc");
  });
});

describe("leader email", () => {
  it("must be lowercase, because sessions carry lowercased emails", async () => {
    await expect(seedLeader(owner, A, "Mixed@Example.com")).rejects.toThrow(/account_email_lower/);
  });
});

describe("roles (P1, P2 flags)", () => {
  it("manager = admin or any Thường vụ; key roles = Gia trưởng, Liên Đoàn trưởng, Thư ký, admin", () => {
    expect(rolesOf(false, [])).toEqual({
      isManager: false,
      canGrantKeyRoles: false,
      troopsInCharge: [],
    });
    expect(rolesOf(true, [])).toEqual({
      isManager: true,
      canGrantKeyRoles: true,
      troopsInCharge: [],
    });
    for (const k of ["unit_head", "head_leader", "secretary"])
      expect(rolesOf(false, [k])).toEqual({
        isManager: true,
        canGrantKeyRoles: true,
        troopsInCharge: [],
      });
    for (const k of ["deputy_head_leader", "treasurer"])
      expect(rolesOf(false, [k])).toEqual({
        isManager: true,
        canGrantKeyRoles: false,
        troopsInCharge: [],
      });
  });
});

describe("troops in charge (P6, P7)", () => {
  it("collects Đoàn from positions and giao tạm, once each, ignoring nulls", () => {
    expect(rolesOf(false, ["troop_leader"], ["t1", null, "t1", "t2"]).troopsInCharge).toEqual([
      "t1",
      "t2",
    ]);
    expect(rolesOf(false, [], []).troopsInCharge).toEqual([]);
  });
});

describe("unit pages (L1, L3, L4, I2, I3)", () => {
  it("logged out → login with the page to return to (L1)", async () => {
    const res = await call(`/don-vi/${A}/`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `/dang-nhap?next=${encodeURIComponent(`/don-vi/${A}/`)}`,
    );
  });

  it("an active leader sees the unit name on top, and only that unit (L4, I3)", async () => {
    const cookie = await login(ME);
    const a = await (await call(`/don-vi/${A}/`, cookie)).text();
    expect(a).toContain("Đơn vị A");
    expect(a).not.toContain("Đơn vị B");
    const b = await (await call(`/don-vi/${B}`, cookie)).text(); // no trailing slash works too
    expect(b).toContain("Đơn vị B");
    expect(b).not.toContain("Đơn vị A");
  });

  it("the open unit is the URL's, whatever the device remembers (L4)", async () => {
    const cookie = await login(ME, `recent_units=${B}`);
    expect(await (await call(`/don-vi/${A}/`, cookie)).text()).toContain("Đơn vị A");
  });

  it("not a member, nonexistent and malformed ids all get the same answer (I2)", async () => {
    const cookie = await login(ME);
    const answers = await Promise.all(
      [C, crypto.randomUUID(), "not-a-uuid"].map(async (id) => {
        const r = await call(`/don-vi/${id}/`, cookie);
        return [r.status, r.headers.get("location"), await r.text()];
      }),
    );
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]).toEqual(answers[2]);
    expect(answers[0]?.[0]).toBe(302);
    expect(answers[0]?.[1]).toBe("/don-vi-cua-toi?thong-bao=khong-vao-duoc");
  });

  it("goes with every sub-path, so no unit route can skip the guard (I1)", async () => {
    const cookie = await login(ME);
    for (const path of [`/don-vi/${C}/x`, `/don-vi/${C}/huynh-truong/${A}`, `/don-vi/${C}/a/b/c`]) {
      const r = await call(path, cookie);
      expect([path, r.status, r.headers.get("location")]).toEqual([
        path,
        302,
        "/don-vi-cua-toi?thong-bao=khong-vao-duoc",
      ]);
    }
  });

  it("Đã nghỉ or deleted mid-work → blocked on the next request, other units fine (L5)", async () => {
    const cookie = await login(ME);
    expect((await call(`/don-vi/${A}/`, cookie)).status).toBe(200);
    await owner.query(`update member set status = 'inactive' where unit_id = $1`, [A]);
    const r = await call(`/don-vi/${A}/`, cookie);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/don-vi-cua-toi?thong-bao=khong-vao-duoc");
    expect((await call(`/don-vi/${B}/`, cookie)).status).toBe(200);
    await owner.query(`delete from member where unit_id = $1`, [B]);
    expect((await call(`/don-vi/${B}/`, cookie)).status).toBe(302);
  });

  it("remembers opened units on the device, only after a successful entry", async () => {
    const cookie = await login(ME);
    const ok = await call(`/don-vi/${A}/`, cookie);
    expect(ok.headers.getSetCookie().join()).toContain(`recent_units=${A}`);
    const no = await call(`/don-vi/${C}/`, cookie);
    expect(no.headers.getSetCookie().join()).not.toContain("recent_units");
  });
});

describe("Đơn vị của tôi (L3, I4)", () => {
  it("lists only my active units and no other unit's name", async () => {
    await owner.query(`update member set status = 'inactive' where unit_id = $1`, [B]);
    const html = await (await call("/don-vi-cua-toi", await login(ME))).text();
    expect(html).toContain("Đơn vị A");
    expect(html).not.toContain("Đơn vị B");
    expect(html).not.toContain("Đơn vị C");
    expect(html).toContain("Tạo đơn vị mới");
    expect(html).toContain("Đăng xuất");
    expect(html).toContain(`href="/don-vi/${A}/"`);
    expect(html).not.toContain("Đã đăng nhập");
    expect(html).not.toContain(ME);
  });

  it("with no unit: the hint and the create button, no unit names (L3)", async () => {
    const html = await (await call("/don-vi-cua-toi", await login("nobody@example.com"))).text();
    expect(html).toContain("Bạn chưa thuộc đơn vị nào.");
    expect(html).toContain("Bạn đang đăng nhập bằng nobody@example.com");
    expect(html).toContain("Tạo đơn vị mới");
    expect(html).not.toMatch(/Đơn vị [ABC]/);
  });

  it("shows the generic message after being turned away", async () => {
    const html = await (
      await call("/don-vi-cua-toi?thong-bao=khong-vao-duoc", await login(ME))
    ).text();
    expect(html).toContain("Bạn không vào được đơn vị đó");
  });

  it("confirms after leaving a unit, once, via the notice code", async () => {
    const html = await (await call("/don-vi-cua-toi?thong-bao=da-roi", await login(ME))).text();
    expect(html).toContain("Bạn đã rời đơn vị.");
    expect(await (await call("/don-vi-cua-toi", await login(ME))).text()).not.toContain(
      "Bạn đã rời đơn vị.",
    );
  });

  it("my_units returns only kind, ids and unit name, for the session's own email (I4)", async () => {
    const cookie = await login(ME);
    const token = cookie.split("session=")[1];
    const th = [
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))),
    ]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    await withDb(APP_URL, async (db) => {
      const r = await db.execute(`select * from my_units('${th}')`);
      expect(Object.keys(r.rows[0] ?? {})).toEqual(["kind", "unit_id", "unit_name", "request_id"]);
      expect(r.rows.map((x) => x.unit_name)).toEqual(["Đơn vị A", "Đơn vị B"]);
      expect((await db.execute(`select * from my_units('wrong')`)).rows).toEqual([]);
    });
  });
});

describe("landing after login (L2)", () => {
  const where = async (cookie: string) =>
    (await call("/vao-don-vi", cookie)).headers.get("location");

  it("logged out: login first; `/` is the intro page, not a redirect", async () => {
    expect((await call("/vao-don-vi")).status).toBe(302);
    expect((await call("/")).status).toBe(200);
  });

  it("most recent unit on the device where still active, else the only unit, else the list", async () => {
    const cookie = await login(ME);
    expect(await where(`${cookie}; recent_units=${B},${A}`)).toBe(`/don-vi/${B}/`);
    // C is remembered but they are not in it; the next remembered one wins.
    expect(await where(`${cookie}; recent_units=${C},${A}`)).toBe(`/don-vi/${A}/`);
    await owner.query(`update member set status = 'inactive' where unit_id = $1`, [B]);
    // Only A is left: it is the only unit.
    expect(await where(`${cookie}; recent_units=${B}`)).toBe(`/don-vi/${A}/`);
    expect(await where(cookie)).toBe(`/don-vi/${A}/`);
    await owner.query(`update member set status = 'active' where unit_id = $1`, [B]);
    // Two units, nothing remembered (or junk): the list.
    expect(await where(cookie)).toBe("/don-vi-cua-toi");
    expect(await where(`${cookie}; recent_units=junk,${crypto.randomUUID()}`)).toBe(
      "/don-vi-cua-toi",
    );
    expect(await where(await login("nobody@example.com"))).toBe("/don-vi-cua-toi");
  });
});

describe("row-level security on the unit tables (as the app role)", () => {
  it("shows only the open unit's rows; nothing without a unit", () =>
    withDb(APP_URL, async (db) => {
      const names = async (id: string, table: string) =>
        (await withUnit(db, id, (tx) => tx.execute(`select * from ${table}`))).rows.length;
      expect(await names(A, "unit")).toBe(1);
      expect(await names(A, "member")).toBe(1);
      expect(await names(C, "member")).toBe(1);
      expect((await db.execute(`select * from unit`)).rows).toEqual([]);
      expect((await db.execute(`select * from member`)).rows).toEqual([]);
    }));

  it("refuses to write another unit's rows, or a position across units", () =>
    withDb(APP_URL, async (db) => {
      await expect(
        withUnit(db, A, (tx) =>
          tx.execute(
            `insert into member (unit_id, kind, full_name) values ('${B}', 'huynh_truong', 'x')`,
          ),
        ),
      ).rejects.toThrow();
      const { rows } = await owner.query(
        `select id from member where unit_id = $1 and kind = 'huynh_truong'`,
        [B],
      );
      await expect(
        withUnit(db, A, (tx) =>
          tx.execute(
            `insert into "position" (unit_id, member_id, kind) values ('${A}', '${rows[0]?.id}', 'secretary')`,
          ),
        ),
      ).rejects.toThrow();
    }));
});
