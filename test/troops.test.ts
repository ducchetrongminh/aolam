import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, OWNER_URL, seedLeader, seedUnit } from "./helpers";

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = (path: string, cookie = "") => call(path, { headers: { cookie } });
const post = (path: string, cookie = "", form: Record<string, string> = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
  });

const ADMIN = "admin@example.com";
const TREAS = "treasurer@example.com";
const CHIEF = "chief@example.com"; // Đoàn trưởng of t1
const TEMP = "temp@example.com"; // giao tạm for t1
const PLAIN = "plain@example.com";
let A: string;
let B: string;
const t: Record<string, string> = {};
const sq: Record<string, string> = {};
const cookie: Record<string, string> = {};

const addTroop = async (unit: string, name: string, branch = "thieu", gender = "nam") =>
  (
    await owner.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
      [unit, name, branch, gender],
    )
  ).rows[0].id as string;
const addSquad = async (unit: string, troop: string, name: string, kind: string) =>
  (
    await owner.query(
      `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, $3, $4) returning id`,
      [unit, troop, name, kind],
    )
  ).rows[0].id as string;
const squads = async (troop: string) =>
  (await owner.query(`select name, kind from squad where troop_id = $1 order by name`, [troop]))
    .rows as { name: string; kind: string }[];
const troopCount = async (unit: string) =>
  Number(
    (await owner.query(`select count(*) from troop where unit_id = $1`, [unit])).rows[0].count,
  );

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  t.t1 = await addTroop(A, "Đoàn 1");
  t.t2 = await addTroop(A, "Đoàn 2", "thieu", "nu");
  t.inB = await addTroop(B, "Đoàn B");
  sq.s1 = await addSquad(A, t.t1 as string, "Đội Sen", "doi");
  sq.s2 = await addSquad(A, t.t2 as string, "Chúng Mai", "chung");
  sq.inB = await addSquad(B, t.inB as string, "Đội B", "doi");
  await seedLeader(owner, A, ADMIN, { admin: true });
  await seedLeader(owner, A, TREAS, { positions: ["treasurer"] });
  const chief = await seedLeader(owner, A, CHIEF);
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, chief, t.t1],
  );
  const temp = await seedLeader(owner, A, TEMP);
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
    [A, temp, t.t1],
  );
  await seedLeader(owner, A, PLAIN);
  // The same person is also a manager of B (A2: a leader of both units).
  await seedLeader(owner, B, ADMIN, { admin: true });
  for (const e of [ADMIN, TREAS, CHIEF, TEMP, PLAIN]) cookie[e] = await login(e);
});

const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;

describe("access (A1, A2)", () => {
  it("A1: logged out goes to login, no data", async () => {
    for (const p of ["/doan", `/doan/${t.t1}`, `/nhom/${sq.s1}`, "/doan/them"]) {
      const res = await get(u(p));
      expect(res.status).toBe(302);
      expect(await res.text()).not.toContain("Đoàn 1");
    }
  });

  it("A2: ids of unit B under unit A's URL are like missing ones, and nothing changes", async () => {
    const c = cookie[ADMIN] as string;
    const gone = await get(u("/doan/00000000-0000-4000-8000-000000000000"), c);
    expect(gone.status).toBe(404);
    const goneBody = await gone.text();
    for (const path of [
      `/doan/${t.inB}`,
      `/doan/${t.inB}/sua`,
      `/doan/${t.inB}/xoa`,
      `/doan/${t.inB}/nhom`,
    ]) {
      const res = await get(u(path), c);
      expect(res.status, path).toBe(404);
      expect(await res.text()).toBe(goneBody);
    }
    for (const path of [`/nhom/${sq.inB}`, `/nhom/${sq.inB}/xoa`]) {
      expect((await get(u(path), c)).status, path).toBe(404);
    }
    expect((await post(u(`/doan/${t.inB}/sua`), c, { name: "X", gender: "nu" })).status).toBe(404);
    expect((await post(u(`/doan/${t.inB}/xoa`), c)).status).toBe(404);
    expect((await post(u(`/doan/${t.inB}/nhom`), c, { name: "Mới" })).status).toBe(404);
    expect((await post(u(`/nhom/${sq.inB}`), c, { name: "Mới" })).status).toBe(404);
    expect((await post(u(`/nhom/${sq.inB}/xoa`), c)).status).toBe(404);
    const rows = await owner.query(`select name from troop where id = $1`, [t.inB]);
    expect(rows.rows[0].name).toBe("Đoàn B");
    expect((await squads(t.inB as string)).map((s) => s.name)).toEqual(["Đội B"]);
  });

  it("A2: a unit's lists show only its own Đoàn", async () => {
    const html = await (await get(u("/doan"), cookie[ADMIN])).text();
    expect(html).toContain("Đoàn 1");
    expect(html).not.toContain("Đoàn B");
  });
});

describe("Đoàn: create, rename, gender, delete (A3, Q1, Q2)", () => {
  it("Q1: a manager creates a Đoàn with ngành and gender; name unique ignoring case and spaces", async () => {
    const c = cookie[TREAS] as string;
    const ok = await post(u("/doan/them"), c, {
      name: "  Đoàn   Mới ",
      branch: "dong",
      gender: "chung",
    });
    expect(ok.status).toBe(303);
    const row = (
      await owner.query(`select * from troop where unit_id = $1 and name = 'Đoàn Mới'`, [A])
    ).rows[0];
    expect(row.branch).toBe("dong");
    expect(row.gender).toBe("chung");
    const dup = await post(u("/doan/them"), c, { name: "đoàn MỚI", branch: "dong", gender: "nam" });
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("Đã có Đoàn tên này");
    // The same name in another unit is fine.
    expect(
      (
        await post(u("/doan/them", B), cookie[ADMIN], {
          name: "Đoàn Mới",
          branch: "thanh",
          gender: "nu",
        })
      ).status,
    ).toBe(303);
  });

  it("Q1: missing fields are named and nothing is saved", async () => {
    const before = await troopCount(A);
    const res = await post(u("/doan/them"), cookie[ADMIN], { name: "", branch: "x", gender: "" });
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("Hãy nhập tên Đoàn");
    expect(html).toContain("Hãy chọn ngành");
    expect(html).toContain("Hãy chọn giới tính");
    expect(await troopCount(A)).toBe(before);
  });

  it("A3: everyone but a manager is refused, on the page and on a direct post", async () => {
    for (const who of [CHIEF, TEMP, PLAIN]) {
      const c = cookie[who] as string;
      const gets = [`/doan/them`, `/doan/${t.t1}/sua`, `/doan/${t.t1}/xoa`, `/nhom/${sq.s1}/xoa`];
      for (const p of gets) expect((await get(u(p), c)).status, `${who} ${p}`).toBe(403);
      const posts: [string, Record<string, string>][] = [
        ["/doan/them", { name: "Hack", branch: "dong", gender: "nam" }],
        [`/doan/${t.t1}/sua`, { name: "Hack", gender: "nam" }],
        [`/doan/${t.t1}/xoa`, {}],
        [`/nhom/${sq.s1}/xoa`, {}],
      ];
      for (const [p, form] of posts)
        expect((await post(u(p), c, form)).status, `${who} ${p}`).toBe(403);
    }
    expect(await troopCount(A)).toBe(2);
    expect((await owner.query(`select name from troop where id = $1`, [t.t1])).rows[0].name).toBe(
      "Đoàn 1",
    );
    expect((await squads(t.t1 as string)).length).toBe(1);
  });

  it("A3: buttons are hidden from those who cannot use them", async () => {
    const plain = await (await get(u("/doan"), cookie[PLAIN])).text();
    expect(plain).not.toContain("Thêm Đoàn");
    const page = await (await get(u(`/doan/${t.t1}`), cookie[PLAIN])).text();
    expect(page).not.toContain("Sửa Đoàn");
    expect(page).not.toContain("Xóa Đoàn");
    expect(page).not.toContain("Thêm Đội");
    expect(page).toContain("Đội Sen"); // everyone can see the groups
    const mgr = await (await get(u(`/doan/${t.t1}`), cookie[TREAS])).text();
    expect(mgr).toContain("Sửa Đoàn");
    expect(mgr).toContain("Xóa Đoàn");
  });

  it("rename keeps everything else", async () => {
    const res = await post(u(`/doan/${t.t1}/sua`), cookie[TREAS], {
      name: "Đoàn Một",
      gender: "nam",
    });
    expect(res.status).toBe(303);
    const row = (await owner.query(`select name, gender from troop where id = $1`, [t.t1])).rows[0];
    expect(row).toEqual({ name: "Đoàn Một", gender: "nam" });
    const dup = await post(u(`/doan/${t.t1}/sua`), cookie[TREAS], {
      name: "đoàn 2",
      gender: "nam",
    });
    expect(dup.status).toBe(422);
  });

  it("Q2: changing gender asks first; nothing changes until confirmed; groups follow", async () => {
    const c = cookie[ADMIN] as string;
    const gender = async () =>
      (await owner.query(`select gender from troop where id = $1`, [t.t1])).rows[0].gender;
    const kinds = async () => (await squads(t.t1 as string)).map((s) => s.kind);
    const change = (g: string, confirm = true) =>
      post(u(`/doan/${t.t1}/sua`), c, {
        name: "Đoàn 1",
        gender: g,
        ...(confirm ? { "xac-nhan": "1" } : {}),
      });
    await addSquad(A, t.t1 as string, "Chúng Lan", "chung"); // a leftover Chúng in a Nam Đoàn
    const ask = await change("chung", false);
    expect(ask.status).toBe(200);
    expect(await ask.text()).toContain("Đổi giới tính của Đoàn?");
    expect(await gender()).toBe("nam");
    expect((await change("chung")).status).toBe(303);
    expect(await gender()).toBe("chung");
    expect(await kinds()).toEqual(["chung", "doi"]); // Chung keeps each kind
    await change("nu");
    expect(await kinds()).toEqual(["chung", "chung"]);
    await change("chung");
    await change("nam");
    expect(await kinds()).toEqual(["doi", "doi"]);
  });

  it("Q2: Nam ↔ Nữ directly is not offered and is refused (PO, 08/12/2026)", async () => {
    const c = cookie[ADMIN] as string;
    const page = await (await get(u(`/doan/${t.t1}/sua`), c)).text();
    expect(page).toContain('value="chung"');
    expect(page).not.toContain('value="nu"');
    const res = await post(u(`/doan/${t.t1}/sua`), c, {
      name: "Đoàn 1",
      gender: "nu",
      "xac-nhan": "1",
    });
    expect(res.status).toBe(422);
    expect(
      (await owner.query(`select gender from troop where id = $1`, [t.t1])).rows[0].gender,
    ).toBe("nam");
    // From Chung both are offered.
    const chung = await addTroop(A, "Chung", "thieu", "chung");
    const from = await (await get(u(`/doan/${chung}/sua`), c)).text();
    expect(from).toContain('value="nam"');
    expect(from).toContain('value="nu"');
  });

  it("the groups heading and empty text use the Đoàn's own word", async () => {
    const chung = await addTroop(A, "Thanh Chung", "thanh", "chung");
    const dong = await addTroop(A, "Oanh Vũ", "dong", "nam");
    const c = cookie[ADMIN] as string;
    const h = async (id: string) => (await get(u(`/doan/${id}`), c)).text();
    expect(await h(chung)).toContain("Đoàn chưa có Đội/Chúng nào.");
    expect(await h(dong)).toContain("Đoàn chưa có Đàn nào.");
    expect(await h(t.t2 as string)).toContain(">Chúng</h2>");
    await addSquad(A, chung, "Hổ", "doi");
    expect(await h(chung)).toContain(">Đội</span>"); // a Chung Đoàn labels each row
  });

  it("deleting a Đoàn removes its groups and positions; the other Đoàn stays", async () => {
    expect((await get(u(`/doan/${t.t1}/xoa`), cookie[ADMIN])).status).toBe(200);
    expect((await post(u(`/doan/${t.t1}/xoa`), cookie[ADMIN])).status).toBe(303);
    expect(await troopCount(A)).toBe(1);
    expect((await squads(t.t1 as string)).length).toBe(0);
    const left = await owner.query(`select count(*) from "position" where troop_id = $1`, [t.t1]);
    expect(Number(left.rows[0].count)).toBe(0);
    expect((await squads(t.t2 as string)).length).toBe(1);
  });
});

describe("Đội / Chúng / Đàn (A3, A5, Q3)", () => {
  it("Q3: kind follows the Đoàn: Đàn in Đồng, Đội for Nam, Chúng for Nữ", async () => {
    const dong = await addTroop(A, "Oanh Vũ", "dong", "nu");
    await post(u(`/doan/${dong}/nhom`), cookie[ADMIN], { name: "Sen Hồng", kind: "doi" }); // kind ignored
    await post(u(`/doan/${t.t1}/nhom`), cookie[ADMIN], { name: "Đội Hổ", kind: "chung" });
    await post(u(`/doan/${t.t2}/nhom`), cookie[ADMIN], { name: "Chúng Lan", kind: "doi" });
    expect(await squads(dong)).toEqual([{ name: "Sen Hồng", kind: "dan" }]);
    expect((await squads(t.t1 as string)).find((s) => s.name === "Đội Hổ")?.kind).toBe("doi");
    expect((await squads(t.t2 as string)).find((s) => s.name === "Chúng Lan")?.kind).toBe("chung");
  });

  it("Q3: a Chung Đoàn makes the person choose Đội or Chúng", async () => {
    const chung = await addTroop(A, "Thanh Chung", "thanh", "chung");
    const page = await (await get(u(`/doan/${chung}/nhom`), cookie[ADMIN])).text();
    expect(page).toContain("Thêm Đội hoặc Chúng");
    const none = await post(u(`/doan/${chung}/nhom`), cookie[ADMIN], { name: "Hổ" });
    expect(none.status).toBe(422);
    expect(await none.text()).toContain("Hãy chọn Đội hoặc Chúng");
    expect(
      (await post(u(`/doan/${chung}/nhom`), cookie[ADMIN], { name: "Hổ", kind: "dan" })).status,
    ).toBe(422);
    expect(
      (await post(u(`/doan/${chung}/nhom`), cookie[ADMIN], { name: "Hổ", kind: "chung" })).status,
    ).toBe(303);
    expect(await squads(chung)).toEqual([{ name: "Hổ", kind: "chung" }]);
  });

  it("Q3: a name is unique per Đoàn (ignoring case and spaces), free in another Đoàn", async () => {
    const dup = await post(u(`/doan/${t.t1}/nhom`), cookie[ADMIN], { name: " đội  SEN" });
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("đã có Đội/Chúng/Đàn tên này");
    expect((await post(u(`/doan/${t.t2}/nhom`), cookie[ADMIN], { name: "Đội Sen" })).status).toBe(
      303,
    );
    const other = await addSquad(A, t.t1 as string, "Đội Hổ", "doi");
    const clash = await post(u(`/nhom/${other}`), cookie[ADMIN], { name: "Đội Sen" });
    expect(clash.status).toBe(422);
    expect((await post(u(`/nhom/${other}`), cookie[ADMIN], { name: "Đội Hổ Con" })).status).toBe(
      303,
    );
  });

  it("A5: in charge (position or giao tạm) creates and renames in the own Đoàn only", async () => {
    for (const who of [CHIEF, TEMP]) {
      const c = cookie[who] as string;
      const made = await post(u(`/doan/${t.t1}/nhom`), c, { name: `Đội ${who}` });
      expect(made.status, who).toBe(303);
      expect((await post(u(`/nhom/${sq.s1}`), c, { name: `Sen ${who}` })).status).toBe(303);
      // Another Đoàn of the same unit: refused, nothing changes.
      expect((await get(u(`/doan/${t.t2}/nhom`), c)).status).toBe(403);
      expect((await post(u(`/doan/${t.t2}/nhom`), c, { name: "Lấn" })).status).toBe(403);
      expect((await post(u(`/nhom/${sq.s2}`), c, { name: "Lấn" })).status).toBe(403);
    }
    expect((await squads(t.t2 as string)).map((s) => s.name)).toEqual(["Chúng Mai"]);
    // They cannot delete a group.
    expect((await post(u(`/nhom/${sq.s1}/xoa`), cookie[CHIEF])).status).toBe(403);
  });

  it("A5: others (no position) cannot create or rename", async () => {
    const c = cookie[PLAIN] as string;
    expect((await get(u(`/doan/${t.t1}/nhom`), c)).status).toBe(403);
    expect((await post(u(`/doan/${t.t1}/nhom`), c, { name: "Lấn" })).status).toBe(403);
    expect((await post(u(`/nhom/${sq.s1}`), c, { name: "Lấn" })).status).toBe(403);
    expect((await squads(t.t1 as string)).map((s) => s.name)).toEqual(["Đội Sen"]);
  });

  it("A7-style: removing the position ends the right on the next request", async () => {
    expect((await post(u(`/doan/${t.t1}/nhom`), cookie[CHIEF], { name: "Một" })).status).toBe(303);
    await owner.query(`delete from "position" where troop_id = $1`, [t.t1]);
    expect((await post(u(`/doan/${t.t1}/nhom`), cookie[CHIEF], { name: "Hai" })).status).toBe(403);
  });

  it("a manager deletes a group; the Đoàn stays", async () => {
    expect((await post(u(`/nhom/${sq.s1}/xoa`), cookie[TREAS])).status).toBe(303);
    expect((await squads(t.t1 as string)).length).toBe(0);
    expect(await troopCount(A)).toBe(2);
  });
});

describe("DB (A2)", () => {
  it("a squad cannot point at another unit's Đoàn", async () => {
    await expect(
      owner.query(
        `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, 'Lạc', 'doi')`,
        [A, t.inB],
      ),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("unit home", () => {
  it("has a row to the Đoàn list for every leader", async () => {
    const html = await (await get(u("/"), cookie[PLAIN])).text();
    expect(html).toContain(u("/doan"));
  });
});
