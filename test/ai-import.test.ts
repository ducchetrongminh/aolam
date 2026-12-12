import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeAi, loginAs, tool } from "./fake-ai";
import {
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 016 T5: N1–N5, Q5, J1, J3.
const PHONE = "0912345678";
let owner: pg.Client;
let unitId: number;
let troopId: number;
let token: string;

const row = (name: string, o: Record<string, unknown> = {}) => ({
  name,
  birth: "15/08/2012",
  gender: "Nam",
  troop: "Thiếu Nam",
  ...o,
});
const people = async () =>
  (
    await owner.query(
      `select full_name, guardian_phone, squad_id from member where kind = 'doan_sinh' order by id`,
    )
  ).rows;
const count = async (t: string) =>
  (await owner.query(`select count(*)::int as n from ${t}`)).rows[0].n;
const connectAi = async (email = "boss@example.com", u = unitId) =>
  (await (await new FakeAi().register()).connect(await loginAs(email), u)).access_token;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unitId, "boss@example.com", { admin: true });
  troopId = await seedTroop(owner, unitId, { name: "Thiếu Nam", gender: "nam" });
  await seedSquad(owner, unitId, troopId, "Đội Rồng", "doi");
  token = await connectAi();
});

describe("preview (N1, N2)", () => {
  it("writes no person and keeps only hashes in ai_preview", async () => {
    const r = await tool(token, "preview_import", {
      rows: [row("Trần Văn Bình", { phone: PHONE, guardian: "Trần Văn Cả" })],
    });
    expect(r.isError).toBe(false);
    expect(r.body.summary).toEqual({ add: 1, existing: 0, error: 0, new_groups: 0 });
    expect(await people()).toEqual([]);
    const stored = (await owner.query(`select * from ai_preview`)).rows;
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toMatch(/Trần|0912|Cả/);
    expect(r.raw).not.toContain(PHONE);
  });
  it("lists errors, duplicates and existing people per row, like the web import", async () => {
    await seedDoanSinh(owner, unitId, troopId, { name: "Nguyễn Văn An", birth: "2012-08-15" });
    const r = await tool(token, "preview_import", {
      rows: [
        row("Nguyễn Văn An"), // already there
        row("Phạm Văn Dũng"),
        row("Phạm Văn Dũng"), // same as row 2
        row("Không Có Đoàn", { troop: "Đoàn Lạ" }),
        { name: "Thiếu ngày sinh", gender: "Nam", troop: "Thiếu Nam" },
        row("Hạnh Có Đội", { squad: "Đội Mới" }),
      ],
    });
    const by = (n: number) => r.body.rows.find((x: { row: number }) => x.row === n);
    expect(by(1).status).toBe("đã có, bỏ qua");
    expect(by(2).status).toBe("lỗi");
    expect(by(2).errors.join(" ")).toContain("Trùng với dòng 3");
    expect(by(4).errors.join(" ")).toContain("Không có Đoàn");
    expect(by(5).status).toBe("lỗi");
    expect(by(6)).toMatchObject({ status: "sẽ thêm", squad: "Đội Mới (tạo mới)" });
    expect(r.body.summary).toMatchObject({ add: 1, existing: 1, error: 4, new_groups: 1 });
  });
  it("refuses unknown fields (no address column in the import) and more than 100 rows", async () => {
    expect(
      (await tool(token, "preview_import", { rows: [row("A", { address: "x" })] })).isError,
    ).toBe(true);
    expect(
      (
        await tool(token, "preview_import", {
          rows: Array.from({ length: 101 }, (_, i) => row(`N${i}`)),
        })
      ).isError,
    ).toBe(true);
    expect((await tool(token, "preview_import", { rows: [] })).isError).toBe(true);
  });
  it("100 rows: CPU time recorded", async () => {
    const rows = Array.from({ length: 100 }, (_, i) =>
      row(`Người Số${i}`, { birth: `01/01/${2005 + (i % 9)}`, squad: `Đội ${i % 4}` }),
    );
    await tool(token, "preview_import", { rows }); // warm up
    const t0 = process.cpuUsage();
    const r = await tool(token, "preview_import", { rows });
    const ms = (process.cpuUsage(t0).user + process.cpuUsage(t0).system) / 1000;
    console.log(
      `preview_import 100 rows: ${ms.toFixed(1)} ms CPU (in-process, incl. database client)`,
    );
    expect(r.body.summary.add).toBe(100);
  });
});

describe("confirm (N3, N4, N5, Q5)", () => {
  const preview = async (rows: unknown[], t = token) =>
    (await tool(t, "preview_import", { rows })).body.preview_id as string;

  it("writes exactly the previewed rows once, phone included, then finds nothing", async () => {
    const rows = [
      row("Trần Văn Bình", { phone: "0912 345 678", guardian: "Trần Văn Cả", squad: "Đội Rồng" }),
      row("Lê Văn Cường"),
    ];
    const id = await preview(rows);
    const c = await tool(token, "confirm_import", { preview_id: id, rows });
    expect(c.isError).toBe(false);
    expect(c.body.added).toBe(2);
    const p = await people();
    expect(p.map((x) => x.full_name)).toEqual(["Trần Văn Bình", "Lê Văn Cường"]);
    expect(p[0].guardian_phone).toBe(PHONE); // written (Q5)
    expect(p[0].squad_id).not.toBeNull();
    expect(c.raw).not.toContain(PHONE);
    const again = await tool(token, "confirm_import", { preview_id: id, rows });
    expect(again.isError).toBe(true);
    expect((await people()).length).toBe(2);
    expect(await count("ai_preview")).toBe(0);
  });
  it("an invalid phone is dropped with a warning, like the web", async () => {
    const r = await tool(token, "preview_import", {
      rows: [row("Trần Văn Bình", { phone: "123" })],
    });
    expect(r.body.rows[0].warnings.join(" ")).toMatch(/điện thoại/i);
    expect(r.body.rows[0].status).toBe("sẽ thêm");
  });
  it("refuses without an id, with a made-up id, with changed rows, and writes nothing (N4)", async () => {
    const rows = [row("Trần Văn Bình")];
    const id = await preview(rows);
    const attempts = [
      { preview_id: "x".repeat(32), rows },
      { preview_id: id, rows: [row("Trần Văn Bình"), row("Thêm Người")] },
      { preview_id: id, rows: [row("Trần Văn Bình", { birth: "16/08/2012" })] },
    ];
    for (const a of attempts) {
      const c = await tool(token, "confirm_import", a);
      expect(c.isError).toBe(true);
      expect(c.raw).toContain("xem trước lại");
    }
    expect((await tool(token, "confirm_import", { rows })).isError).toBe(true);
    expect(await people()).toEqual([]);
  });
  it("refuses another connection's or another unit's preview id (N4)", async () => {
    const rows = [row("Trần Văn Bình")];
    const id = await preview(rows);
    const second = await connectAi(); // another connection of the same manager
    expect((await tool(second, "confirm_import", { preview_id: id, rows })).isError).toBe(true);
    const otherUnit = await seedUnit(owner, "Chùa B");
    await seedLeader(owner, otherUnit, "boss-b@example.com", { admin: true });
    await seedTroop(owner, otherUnit, { name: "Thiếu Nam", gender: "nam" });
    const tb = await connectAi("boss-b@example.com", otherUnit);
    expect((await tool(tb, "confirm_import", { preview_id: id, rows })).isError).toBe(true);
    expect(await people()).toEqual([]);
    // the owner of the preview can still confirm it: a refused try by others took nothing
    expect((await tool(token, "confirm_import", { preview_id: id, rows })).isError).toBe(false);
  });
  it("refuses a stale preview: unit data changed, preview too old (N3)", async () => {
    const rows = [row("Trần Văn Bình")];
    const id = await preview(rows);
    await seedDoanSinh(owner, unitId, troopId, { name: "Trần Văn Bình", birth: "2012-08-15" });
    const c = await tool(token, "confirm_import", { preview_id: id, rows });
    expect(c.isError).toBe(true);
    expect(c.raw).toContain("xem trước lại");
    expect(await people()).toHaveLength(1);

    const id2 = await preview([row("Lê Văn Cường")]);
    await owner.query(
      `update ai_preview set created_at = now() - interval '61 minutes' where id = $1`,
      [id2],
    );
    expect(
      (await tool(token, "confirm_import", { preview_id: id2, rows: [row("Lê Văn Cường")] }))
        .isError,
    ).toBe(true);
    expect(await people()).toHaveLength(1);
  });
});

describe("audit (J1, J3)", () => {
  it("one row per confirm with grantor, client, tool, count; no names, dates or phones", async () => {
    const rows = [row("Trần Văn Bình", { phone: PHONE, guardian: "Trần Văn Cả" })];
    const id = await preview(rows);
    await tool(token, "confirm_import", { preview_id: id, rows });
    await tool(token, "confirm_import", { preview_id: id, rows }); // refused
    const a = (await owner.query(`select * from ai_audit order by id`)).rows;
    expect(a.map((x) => [x.tool, x.outcome, x.affected])).toEqual([
      ["confirm_import", "ok", 1],
      ["confirm_import", "refused", 0],
    ]);
    expect(a[0]).toMatchObject({ client_name: "Claude", unit_id: unitId });
    expect(a[0].grantor_id).not.toBeNull();
    expect(JSON.stringify(a)).not.toMatch(/Trần|0912|2012|Cả/);
  });
  async function preview(rows: unknown[]) {
    return (await tool(token, "preview_import", { rows })).body.preview_id as string;
  }
});
