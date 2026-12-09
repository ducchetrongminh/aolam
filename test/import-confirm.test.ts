import { readFileSync } from "node:fs";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { IMPORT_COLUMNS } from "../src/import-rows";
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

// Spec 003 T4: confirm and result (plan 003, "Testing"). Fake data only; same unit as import-routes.

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);
const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url));

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = (path: string, cookie = "") => call(path, { headers: { cookie }, redirect: "manual" });
async function upload(path: string, cookie: string, name: string, bytes: Uint8Array | string) {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], name));
  const req = new Request("http://localhost/", { method: "POST", body: form });
  const body = await req.arrayBuffer();
  return call(path, {
    method: "POST",
    headers: {
      cookie,
      "content-type": req.headers.get("content-type") as string,
      "content-length": String(body.byteLength),
    },
    body,
    redirect: "manual",
  });
}
const post = (path: string, cookie: string, fields: Record<string, string>) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
const field = (html: string, name: string) =>
  (new RegExp(`name="${name}" value="([^"]*)"`).exec(html)?.[1] ?? "")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");

const SECRETARY = "secretary@example.com";
const OTHER = "other@example.com"; // second manager of A
const PLAIN = "plain@example.com";
const OUTSIDER = "outsider@example.com";
let A: string;
let B: string;
const cookie: Record<string, string> = {};
const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;
const total = async () =>
  (
    await owner.query(
      `select (select count(*) from member where kind = 'doan_sinh')::int as members, (select count(*) from squad)::int as squads`,
    )
  ).rows[0];

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  const ovNam = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  const ovNu = await seedTroop(owner, A, { name: "Oanh Vũ Nữ", branch: "dong", gender: "nu" });
  const thNam = await seedTroop(owner, A, { name: "Thiếu Nam", branch: "thieu", gender: "nam" });
  await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
  await seedTroop(owner, A, { name: "Thanh Chung", branch: "thanh", gender: "chung" });
  await seedSquad(owner, A, ovNu, "Đàn Hoa", "dan");
  await seedSquad(owner, A, thNam, "Đội Bạch Hổ", "doi");
  await seedDoanSinh(owner, A, thNam, { name: "Nguyễn Văn Đức", birth: "2012-08-15" });
  await seedDoanSinh(owner, A, ovNam, {
    name: "Nguyễn Thị Hoà",
    birth: "2011-03-01",
    gender: "nu",
    status: "inactive",
  });
  const tb = await seedTroop(owner, B, { name: "Đoàn Chỉ Ở B" });
  await seedDoanSinh(owner, B, tb, { name: "Trần Văn An", birth: "2014-08-15" });
  await seedLeader(owner, A, SECRETARY, { positions: ["secretary"] });
  await seedLeader(owner, A, OTHER, { positions: ["head_leader"] });
  await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, B, OUTSIDER, { positions: ["secretary"] });
  for (const e of [SECRETARY, OTHER, PLAIN, OUTSIDER]) cookie[e] = await login(e);
});

/** Upload the edge-case file and return the confirm form's fields. */
async function preview(who = SECRETARY) {
  const res = await upload(
    u("/nhap-doan-sinh"),
    cookie[who] as string,
    "e.xlsx",
    fixture("edge-cases.xlsx"),
  );
  expect(res.status).toBe(200);
  const html = await res.text();
  return { rows: field(html, "rows"), fp: field(html, "fp"), html };
}
const confirm = (f: { rows: string; fp: string }, who = SECRETARY, unit = A) =>
  post(u("/nhap-doan-sinh/xac-nhan", unit), cookie[who] as string, f);

describe("confirm: C2, C3, S1, S2, L1, L2, Y1, D1, P2", () => {
  it("adds every “Sẽ thêm” row with its groups, active, in unit A only, and shows the result", async () => {
    const f = await preview();
    const n = Number(/Thêm (\d+) Đoàn sinh/.exec(f.html)?.[1]);
    expect(n).toBeGreaterThan(0);
    const before = await total();
    const res = await confirm(f);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain(`Đã thêm ${n} Đoàn sinh`);
    const after = await total();
    expect(after.members).toBe(before.members + n);
    expect(after.squads).toBeGreaterThan(before.squads);
    const bad = await owner.query(
      `select count(*)::int as c from member where kind = 'doan_sinh' and unit_id = $1 and status <> 'active' and full_name not like 'Nguyễn Thị Hoà'`,
      [A],
    );
    expect(bad.rows[0].c).toBe(0);
    const inB = await owner.query(
      `select count(*)::int as c from member where unit_id = $1 and kind = 'doan_sinh'`,
      [B],
    );
    expect(inB.rows[0].c).toBe(1);
    const cur = await owner.query(
      `select count(*)::int as c from member where unit_id = $1 and kind = 'doan_sinh' and current_level is null`,
      [A],
    );
    expect(cur.rows[0].c).toBe(0);
    // The list shows them; the result lists are gone once left.
    const list = await (await get(u("/doan-sinh"), cookie[SECRETARY])).text();
    expect(list).toContain("Đang sinh hoạt");
  });

  it("a second confirm of the same rows adds nothing and shows a new preview (C4, C5)", async () => {
    const f = await preview();
    await confirm(f);
    const mid = await total();
    const again = await confirm(f);
    expect(again.status).toBe(200);
    expect(await again.text()).toContain("Dữ liệu đã thay đổi, hãy xem lại");
    expect(await total()).toEqual(mid);
  });

  it("importing the same file again adds nothing twice (C5)", async () => {
    await confirm(await preview());
    const mid = await total();
    const html = await (
      await upload(
        u("/nhap-doan-sinh"),
        cookie[SECRETARY] as string,
        "e.xlsx",
        fixture("edge-cases.xlsx"),
      )
    ).text();
    expect(html).toContain("Không có Đoàn sinh nào để thêm");
    expect(await total()).toEqual(mid);
  });
});

describe("confirm: data changed since the preview (C4)", () => {
  const changed = async (f: { rows: string; fp: string }) => {
    const before = await total();
    const res = await confirm(f);
    expect(await res.text()).toContain("Dữ liệu đã thay đổi, hãy xem lại");
    expect(await total()).toEqual(before);
  };

  it("another manager creates a group the import would create", async () => {
    const f = await preview();
    const dong = await owner.query(`select id from troop where unit_id = $1 and branch = 'dong'`, [
      A,
    ]);
    for (const t of dong.rows) await seedSquad(owner, A, t.id, "Đàn Sen", "dan");
    await changed(f);
  });

  it("a Đoàn is renamed", async () => {
    const f = await preview();
    await owner.query(
      `update troop set name = 'Thiếu Nam 2' where unit_id = $1 and name = 'Thiếu Nam'`,
      [A],
    );
    await changed(f);
  });

  it("a Đoàn is deleted", async () => {
    const f = await preview();
    await owner.query(`delete from troop where unit_id = $1 and name = 'Thiếu Nữ'`, [A]);
    await changed(f);
  });
});

describe("confirm: rights and isolation: P1, P3, P5, P6", () => {
  it("a non-manager is refused (403), nothing added", async () => {
    const f = await preview();
    const before = await total();
    expect((await confirm(f, PLAIN)).status).toBe(403);
    expect(await total()).toEqual(before);
  });

  it("a manager of B only is sent away like every page of A, nothing added", async () => {
    const f = await preview();
    const before = await total();
    const res = await confirm(f, OUTSIDER);
    const other = await get(u("/doan-sinh"), cookie[OUTSIDER]);
    expect(res.status).toBe(other.status);
    expect(res.headers.get("location")).toBe(other.headers.get("location"));
    expect(await total()).toEqual(before);
  });

  it("the starter loses the manager role before confirming → refused (P6)", async () => {
    const f = await preview(OTHER);
    await owner.query(
      `delete from "position" where unit_id = $1 and member_id = (select m.id from member m join account a on a.member_id = m.id where a.email = $2)`,
      [A, OTHER],
    );
    const before = await total();
    expect((await confirm(f, OTHER)).status).toBe(403);
    expect(await total()).toEqual(before);
  });

  it("the starter is set Đã nghỉ before confirming → refused (P6)", async () => {
    const f = await preview(OTHER);
    await owner.query(
      `update member set status = 'inactive' where id = (select member_id from account where email = $1)`,
      [OTHER],
    );
    const before = await total();
    expect((await confirm(f, OTHER)).status).not.toBe(200);
    expect(await total()).toEqual(before);
  });

  it("confirming on A's page lands in A even if B was opened meanwhile (P5)", async () => {
    const f = await preview();
    await get(u("/", B), cookie[OUTSIDER]);
    const bBefore = (
      await owner.query(
        `select count(*)::int as c from member where unit_id = $1 and kind = 'doan_sinh'`,
        [B],
      )
    ).rows[0].c;
    await confirm(f);
    const bAfter = (
      await owner.query(
        `select count(*)::int as c from member where unit_id = $1 and kind = 'doan_sinh'`,
        [B],
      )
    ).rows[0].c;
    expect(bAfter).toBe(bBefore);
  });

  it("posting B's ids or a Đoàn of B in the cells adds nothing into B (P2)", async () => {
    const rows = [{ n: 2, c: IMPORT_ROW("Phạm Văn Tèo", "15/08/2013", "Nam", "Đoàn Chỉ Ở B") }];
    const res = await confirm({ rows: JSON.stringify(rows), fp: "0".repeat(64) });
    expect(res.status).toBe(200);
    const inB = await owner.query(
      `select count(*)::int as c from member where unit_id = $1 and kind = 'doan_sinh'`,
      [B],
    );
    expect(inB.rows[0].c).toBe(1);
    expect((await total()).members).toBe(3);
  });

  it("malformed posted fields go back to the start page, nothing added", async () => {
    const before = await total();
    for (const f of [
      { rows: "not json", fp: "0".repeat(64) },
      { rows: "[]", fp: "0".repeat(64) },
      { rows: '[{"n":2,"c":[]}]', fp: "0".repeat(64) },
      { rows: "[]", fp: "zz" },
    ]) {
      const res = await confirm(f);
      expect(res.status).toBe(303);
    }
    expect(await total()).toEqual(before);
  });
});

function IMPORT_ROW(name: string, birth: string, gender: string, troop: string) {
  const cells: ({ t: "text"; v: string } | null)[] = Array(28).fill(null);
  cells[0] = { t: "text", v: name };
  cells[2] = { t: "text", v: birth };
  cells[3] = { t: "text", v: gender };
  cells[4] = { t: "text", v: troop };
  return cells;
}

describe("confirm: failure midway adds nothing (C2), no content in logs (M3)", () => {
  it("a database error on the last insert rolls everything back and logs no names", async () => {
    const f = await preview();
    const before = await total();
    // A trigger that refuses one imported name makes the member insert fail after the groups exist.
    await owner
      .query(
        `create or replace function pg_temp_refuse() returns trigger language plpgsql as $$ begin raise exception 'refuse' using errcode = '23514'; end $$`,
      )
      .catch(() => {});
    await owner.query(
      `create or replace function public.t4_refuse() returns trigger language plpgsql as $$ begin raise exception 'refuse' using errcode = '23514'; end $$`,
    );
    await owner.query(
      `create trigger t4_refuse before insert on member for each row when (new.guardian_name is not distinct from new.guardian_name and new.full_name <> 'Nguyễn Văn Đức' and new.created_at is not null) execute function public.t4_refuse()`,
    );
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const res = await confirm(f);
      expect(res.status).toBe(500);
      expect(await res.text()).toContain("chưa có gì được lưu");
      const logged = JSON.stringify([...spy.mock.calls, ...log.mock.calls]);
      for (const name of ["Lê", "Nguyễn", "Trần", "Phạm"]) expect(logged).not.toContain(name);
    } finally {
      spy.mockRestore();
      log.mockRestore();
      await owner.query(`drop trigger t4_refuse on member`);
      await owner.query(`drop function public.t4_refuse()`);
    }
    expect(await total()).toEqual(before);
  });
});

describe("100 full rows: posted form size and confirm cost (plan 003, Risks)", () => {
  it("the hidden field stays under the route's limit and confirm adds 100", async () => {
    const cell = (c: (typeof IMPORT_COLUMNS)[number], i: number) =>
      c.key === "name"
        ? `Đoàn Sinh Thứ ${i}`
        : c.key === "birth"
          ? "15/08/2014"
          : c.key === "gender"
            ? "Nam"
            : c.key === "troop"
              ? "Oanh Vũ Nam"
              : c.key === "squad"
                ? `Đàn ${i % 4}`
                : c.key.startsWith("lv:")
                  ? "01/09/2020"
                  : c.key.startsWith("camp:")
                    ? "2021"
                    : c.key.startsWith("passed:")
                      ? "Có"
                      : c.key === "phone"
                        ? "0912 345 678"
                        : c.key === "joined" || c.key === "vow"
                          ? "01/01/2020"
                          : "Chữ";
    const csv = [
      IMPORT_COLUMNS.map((c) => c.header).join(","),
      ...Array.from({ length: 100 }, (_, i) => IMPORT_COLUMNS.map((c) => cell(c, i)).join(",")),
    ].join("\n");
    const c = cookie[SECRETARY] as string;
    const res = await upload(u("/nhap-doan-sinh"), c, "a.csv", csv);
    const html = await res.text();
    const f = { rows: field(html, "rows"), fp: field(html, "fp") };
    const formBytes = new TextEncoder().encode(new URLSearchParams(f).toString()).length;
    const cpu0 = process.cpuUsage();
    const out = await confirm(f);
    const cpu = process.cpuUsage(cpu0);
    expect(out.status).toBe(200);
    expect((await total()).members).toBe(3 + 100);
    console.info(
      `100-row confirm: posted form ${formBytes} bytes (hidden field ${f.rows.length} chars), ${((cpu.user + cpu.system) / 1000).toFixed(1)} ms CPU (Node, incl. pg client)`,
    );
    expect(f.rows.length).toBeLessThan(400 * 1024);
  });
});
