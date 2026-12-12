import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_UPLOAD_MAX } from "../src/ai-upload";
import { type World, world } from "./ai-drive-setup";
import { tool } from "./fake-ai";
import { connect, OWNER_URL, resetUnits } from "./helpers";

// T11: U1 (upload preview and confirm, no read-back), U2 (refusals), W2, W4.
let owner: pg.Client;
let w: World;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});
afterEach(() => vi.unstubAllGlobals());
beforeEach(async () => {
  await resetUnits(owner);
  w = await world(owner);
});

const CONTENT = "Noi dung tep thu nghiem, chi la chu ASCII.";
const b64 = (s: string) => btoa(s);
const args = (o: Record<string, unknown> = {}) => ({
  folder_id: w.khac,
  name: "bien-ban.txt",
  size_bytes: CONTENT.length,
  mime: "text/plain",
  ...o,
});
const preview = (o: Record<string, unknown> = {}, t = w.plainToken) =>
  tool(t, "preview_upload", args(o));
const confirm = (
  id: string,
  o: Record<string, unknown> = {},
  content = b64(CONTENT),
  t = w.plainToken,
) => tool(t, "confirm_upload", { preview_id: id, ...args(o), content_base64: content });
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;

describe("preview_upload (U1)", () => {
  it("shows path, size, type, no compression, and sends nothing to Drive", async () => {
    const calls = w.drive.calls.length;
    const r = await preview();
    expect(r.isError).toBe(false);
    expect(r.body.upload).toEqual({
      folder: "Khác",
      name: "bien-ban.txt",
      size: "1 KB",
      type: "text/plain",
      compressed: "không nén",
    });
    expect(w.drive.calls.length).toBe(calls);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });
});

describe("confirm_upload (U1, W2, W4)", () => {
  it("uploads once, records the file, and the audit has the group and no file name", async () => {
    const p = await preview();
    const c = await confirm(p.body.preview_id);
    expect(c.body).toMatchObject({ uploaded: true, name: "bien-ban.txt" });
    const file = (await rows(`select * from drive_file`))[0];
    expect(file).toMatchObject({ name: "bien-ban.txt", mime: "text/plain", folder_id: w.khac });
    expect(Number(file.size)).toBe(CONTENT.length);
    expect(w.drive.items.get(file.drive_id)?.size).toBe(CONTENT.length);
    expect(await rows(`select tool, tool_group, action, outcome, affected from ai_audit`)).toEqual([
      { tool: "confirm_upload", tool_group: "files", action: "upload", outcome: "ok", affected: 1 },
    ]);
    expect(JSON.stringify(await rows(`select * from ai_audit`))).not.toContain("bien-ban");
    expect((await confirm(p.body.preview_id)).isError).toBe(true); // once
  });
  it("refuses a size that is not the declared one, bad base64, and an altered name", async () => {
    const p = await preview();
    const short = await confirm(p.body.preview_id, {}, b64("ngan"));
    expect(short.isError).toBe(true);
    expect(short.body.message).toContain("khác size_bytes");
    const p2 = await preview();
    expect((await confirm(p2.body.preview_id, {}, "!!!không-phải-base64")).isError).toBe(true);
    const p3 = await preview();
    expect((await confirm(p3.body.preview_id, { name: "khac.txt" })).isError).toBe(true);
    expect(await rows(`select 1 from drive_file`)).toHaveLength(0);
  });
  it("a preview is not usable after an hour, and not on another connection", async () => {
    const p = await preview();
    await owner.query(`update ai_preview set created_at = now() - interval '61 minutes'`);
    expect((await confirm(p.body.preview_id)).isError).toBe(true);
    const p2 = await preview();
    expect((await confirm(p2.body.preview_id, {}, b64(CONTENT), w.mgrToken)).isError).toBe(true);
  });
  it("a folder renamed between preview and confirm: xem trước lại", async () => {
    const p = await preview();
    await owner.query(`update drive_folder set name = 'Khác 2' where id = $1`, [w.khac]);
    expect((await confirm(p.body.preview_id)).isError).toBe(true);
  });
});

describe("refusals (U2)", () => {
  it("over the limit: Vietnamese text naming the web folder page", async () => {
    const r = await preview({ size_bytes: AI_UPLOAD_MAX + 1 });
    expect(r.isError).toBe(true);
    expect(r.body.message).toContain("tải lên trên web");
    expect(r.body.message).toContain(`/don-vi/${w.unit}/tep/${w.khac}/tai-len`);
    const big = await confirm("x", { size_bytes: AI_UPLOAD_MAX }, "A".repeat(AI_UPLOAD_MAX * 2));
    expect(big.isError).toBe(true);
  });
  it("Drive off, Sao lưu, a hidden folder, another unit's folder, a list the app fills", async () => {
    expect((await preview({ folder_id: w.saoLuu })).body.message).toBe("Không có thư mục này.");
    expect((await preview({ folder_id: w.saoLuu }, w.mgrToken)).body.message).toContain(
      "không tải lên được",
    );
    const t = await owner.query(
      `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id) values ($1, 'unit', 'khac', 'Khác', 'x1', 'r') returning id`,
      [w.other],
    );
    expect((await preview({ folder_id: t.rows[0].id })).body.message).toBe("Không có thư mục này.");
    await owner.query(`update drive_connection set status = 'lost'`);
    expect((await preview()).body.message).toContain("Drive chưa kết nối");
  });
  it("needs write level of files", async () => {
    const { FakeAi } = await import("./fake-ai");
    const ro = (await (await new FakeAi().register()).connect(w.plain, w.unit, { files: "read" }))
      .access_token;
    expect((await tool(ro, "preview_upload", args())).isError).toBe(true);
  });
});

describe("no read-back (U1)", () => {
  it("no tool returns the file's content or a Drive id", async () => {
    const p = await preview();
    const c = await confirm(p.body.preview_id);
    const id = (await rows(`select id from drive_file`))[0].id;
    const l = await tool(w.plainToken, "list_files", { folder_id: w.khac });
    const tools = (
      await (await import("./fake-ai")).mcpCall(w.plainToken, "tools/list")
    ).json.result.tools.map((t: { name: string }) => t.name);
    expect(tools.filter((n: string) => /download|read_file|get_file|content/.test(n))).toEqual([]);
    for (const raw of [p.raw, c.raw, l.raw]) {
      expect(raw).not.toContain(CONTENT);
      expect(raw).not.toContain(b64(CONTENT));
      expect(raw).not.toMatch(/drive_id|"f\d+"/);
    }
    expect(id).toBeGreaterThan(0);
  });
});
