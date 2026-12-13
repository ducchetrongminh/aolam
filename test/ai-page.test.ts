import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listAudit } from "../src/ai-page";
import { withDb, withUnit } from "../src/db/client";
import { BASE, call, FakeAi, loginAs, tool } from "./fake-ai";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Spec 016 T4: K1 (who sees the page), K3 (revoke from the page), J4 (who sees the log).
let owner: pg.Client;
let A: number;
let B: number;
let boss: number;
let token: string;
const MANAGER = "boss@example.com";
const PLAIN = "plain@example.com";
const get = (path: string, cookie: string) => call(path, { headers: { cookie } });
const post = (path: string, cookie: string, origin: string | null = BASE) =>
  call(path, {
    method: "POST",
    headers: { cookie, ...(origin ? { origin } : {}) },
  });
const page = (id = A) => `/don-vi/${id}/ket-noi-ai`;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  boss = await seedLeader(owner, A, MANAGER, { admin: true, name: "Nguyễn Văn An" });
  await seedLeader(owner, A, PLAIN, { name: "Lê Thị Thường" });
  await seedLeader(owner, B, MANAGER, { admin: true });
  token = (await (await new FakeAi().register()).connect(await loginAs(MANAGER), A)).access_token;
});

describe("K1: who sees the page", () => {
  it("manager: guide, address to paste, the connection and its state", async () => {
    const res = await get(page(), await loginAs(MANAGER));
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const s of [
      "Kết nối AI",
      "Claude",
      "ChatGPT",
      "Gemini",
      `${BASE}/mcp`,
      "Nguyễn Văn An",
      "Đang dùng",
      "Thu hồi",
      "nhà cung cấp AI",
    ])
      expect(html).toContain(s);
  });
  it("each AI has its own needs and numbered steps naming the real menu labels", async () => {
    const html = await (await get(page(), await loginAs(MANAGER))).text();
    for (const s of [
      "Add custom connector",
      "Automatic registration (DCR)",
      "Add custom MCP server",
      "Connect to an MCP server",
    ])
      expect(html).toContain(s);
    expect(html).not.toContain("Hướng dẫn đang được thử");
    expect(html).not.toContain("list the troops");
    expect(html).toContain("Đặt tên là tên đơn vị: ");
  });
  it("a Huynh trưởng who is not a manager opens it and sees only their own connections (ADR 0033)", async () => {
    const res = await get(page(), await loginAs(PLAIN));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(`${BASE}/mcp`);
    expect(html).toContain("Kết nối của bạn");
    expect(html).not.toContain("Nguyễn Văn An");
    expect(html).toContain("Chưa có kết nối nào");
  });
  it("lists each connection's groups and level", async () => {
    await owner.query(`update ai_connection set scope = '{"members":"write","assets":"read"}'`);
    const html = await (await get(page(), await loginAs(MANAGER))).text();
    expect(html).toContain("Đoàn sinh: đọc và ghi");
    expect(html).toContain("Khí mãnh: chỉ đọc");
    expect(html).not.toContain("Tệp Drive:");
  });
  it("a manager of another unit does not see this unit's connections", async () => {
    const res = await get(page(B), await loginAs(MANAGER));
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("Đang dùng");
  });
  it("no connection yet: says so", async () => {
    await owner.query(`delete from ai_connection`);
    const html = await (await get(page(), await loginAs(MANAGER))).text();
    expect(html).toContain("Chưa có kết nối nào");
    expect(html).toContain("AI chưa thay đổi gì");
  });
  it("states: expiring, expired, idle, revoked", async () => {
    const cookie = await loginAs(MANAGER);
    const state = async () => {
      const h = await (await get(page(), cookie)).text();
      return h;
    };
    await owner.query(`update ai_connection set expires_at = now() + interval '3 days'`);
    expect(await state()).toMatch(/Hết hạn sau [23] ngày/);
    await owner.query(`update ai_connection set expires_at = now() - interval '1 day'`);
    expect(await state()).toContain("Hết hạn</span>");
    await owner.query(
      `update ai_connection set expires_at = now() + interval '60 days', idle_until = now() - interval '1 day'`,
    );
    expect(await state()).toContain("Hết hạn</span>");
    await owner.query(
      `update ai_connection set idle_until = now() + interval '10 days', revoked_at = now(), revoked_reason = 'left'`,
    );
    expect(await state()).toContain("rời đơn vị");
  });
});

describe("K3: revoke from the page", () => {
  it("asks first, then revokes: the AI's next call is refused", async () => {
    const cookie = await loginAs(MANAGER);
    const id = (await owner.query(`select id from ai_connection`)).rows[0].id;
    const ask = await get(`${page()}/${id}/thu-hoi`, cookie);
    expect(ask.status).toBe(200);
    expect(await ask.text()).toContain("Thu hồi kết nối");
    expect((await tool(token, "list_troops")).status).toBe(200);
    const res = await post(`${page()}/${id}/thu-hoi`, cookie);
    expect(res.status).toBe(303);
    expect((await tool(token, "list_troops")).status).toBe(401);
    expect((await owner.query(`select revoked_reason from ai_connection`)).rows[0]).toEqual({
      revoked_reason: "user",
    });
    expect(await (await get(page(), cookie)).text()).toContain("Đã thu hồi");
  });
  it("a non-manager cannot revoke someone else's connection, but can revoke their own", async () => {
    const id = (await owner.query(`select id from ai_connection`)).rows[0].id;
    const plain = await loginAs(PLAIN);
    expect((await get(`${page()}/${id}/thu-hoi`, plain)).status).toBe(303);
    await post(`${page()}/${id}/thu-hoi`, plain);
    expect(
      (await owner.query(`select revoked_at from ai_connection`)).rows[0].revoked_at,
    ).toBeNull();
    await (await new FakeAi("ChatGPT").register()).connect(plain, A);
    const mine = (await owner.query(`select id from ai_connection where client_name = 'ChatGPT'`))
      .rows[0].id;
    await post(`${page()}/${mine}/thu-hoi`, plain);
    expect(
      (await owner.query(`select revoked_reason from ai_connection where id = $1`, [mine])).rows[0]
        .revoked_reason,
    ).toBe("user");
  });
  it("a post from another site is refused", async () => {
    const id = (await owner.query(`select id from ai_connection`)).rows[0].id;
    const cookie = await loginAs(MANAGER);
    expect((await post(`${page()}/${id}/thu-hoi`, cookie, "https://evil.example")).status).toBe(
      403,
    );
    expect((await post(`${page()}/${id}/thu-hoi`, cookie, null)).status).toBe(403);
    expect(
      (await owner.query(`select revoked_at from ai_connection`)).rows[0].revoked_at,
    ).toBeNull();
  });
  it("another unit's connection id: nothing happens", async () => {
    const id = (await owner.query(`select id from ai_connection`)).rows[0].id;
    const res = await post(`${page(B)}/${id}/thu-hoi`, await loginAs(MANAGER));
    expect(res.status).toBe(303);
    expect(
      (await owner.query(`select revoked_at from ai_connection`)).rows[0].revoked_at,
    ).toBeNull();
  });
});

describe("J4: the log", () => {
  const row = (tool: string, outcome: string, affected: number, grantor: number | null) =>
    owner.query(
      `insert into ai_audit (unit_id, connection_id, grantor_id, client_name, tool, outcome, affected)
       values ($1, (select id from ai_connection), $2, 'Claude', $3, $4, $5)`,
      [A, grantor, tool, outcome, affected],
    );
  it("manager sees the whole unit's rows in words, newest first", async () => {
    const other = await seedLeader(owner, A, "other@example.com", {
      admin: true,
      name: "Trần Thị Bình",
    });
    await row("confirm_import", "ok", 42, boss);
    await row("confirm_member_edit", "ok", 1, other);
    await row("confirm_import", "refused", 0, boss);
    await row("(rate limit)", "refused", 0, boss);
    const html = await (await get(page(), await loginAs(MANAGER))).text();
    for (const s of [
      "Nhập 42 Đoàn sinh",
      "Sửa 1 Đoàn sinh",
      "Bị từ chối",
      "Quá nhiều lần gọi",
      "Trần Thị Bình",
    ])
      expect(html).toContain(s);
  });
  it("query level: a grantor filter returns only that person's rows", async () => {
    const other = await seedLeader(owner, A, "other@example.com", { admin: true });
    await row("confirm_import", "ok", 5, boss);
    await row("confirm_import", "ok", 7, other);
    const mine = await withDb(APP_URL, (db) =>
      withUnit(db, A, (tx) => listAudit(tx, { grantorId: boss })),
    );
    expect(mine.map((r) => r.affected)).toEqual([5]);
    const all = await withDb(APP_URL, (db) => withUnit(db, A, (tx) => listAudit(tx, {})));
    expect(all).toHaveLength(2);
  });
  it("a non-manager's page shows only their own rows; the group filter narrows", async () => {
    const plainId = (await owner.query(`select id from member where full_name = 'Lê Thị Thường'`))
      .rows[0].id;
    await row("confirm_import", "ok", 42, boss);
    await owner.query(
      `insert into ai_audit (unit_id, grantor_id, client_name, tool, tool_group, action, outcome, affected)
       values ($1, $2, 'Claude', 'confirm_assets_change', 'assets', 'set_quantity', 'ok', 3)`,
      [A, plainId],
    );
    const own = await (await get(page(), await loginAs(PLAIN))).text();
    expect(own).toContain("Khí mãnh: set_quantity (3 dòng)");
    expect(own).not.toContain("Nhập 42");
    const all = await loginAs(MANAGER);
    const f = async (g: string) => (await get(`${page()}?nhom=${g}`, all)).text();
    expect(await f("assets")).toContain("set_quantity");
    expect(await f("assets")).not.toContain("Nhập 42");
    expect(await f("members")).toContain("Chưa có gì ở mục này");
  });
  it("shows at most 20 rows, all (100) on request", async () => {
    for (let i = 0; i < 25; i++) await row("confirm_import", "ok", i + 1, boss);
    const cookie = await loginAs(MANAGER);
    const n = (h: string) => (h.match(/data-audit-row/g) ?? []).length;
    expect(n(await (await get(page(), cookie)).text())).toBe(20);
    expect(n(await (await get(`${page()}?tat-ca=1`, cookie)).text())).toBe(25);
  });
});
