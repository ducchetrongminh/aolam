import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type World, world } from "./ai-drive-setup";
import { tool } from "./fake-ai";
import { connect, OWNER_URL, resetUnits } from "./helpers";

// T10: R1, W1–W4, B4, P3 for group files (list_files, create_folder, rename_folder, rename_file).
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

const preview = (a: Record<string, unknown>, t = w.mgrToken) => tool(t, "preview_files_change", a);
const confirm = (id: string, a: Record<string, unknown>, t = w.mgrToken) =>
  tool(t, "confirm_files_change", { preview_id: id, ...a });
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;
/** Make and confirm a folder under `parent`. */
async function mk(parent: number, name: string, t = w.mgrToken) {
  const a = { action: "create_folder", folder_id: parent, name };
  const p = await preview(a, t);
  await confirm(p.body.preview_id, a, t);
  return (await rows(`select id from drive_folder where name = $1`, [name]))[0]?.id as number;
}
const addFile = async (folder: number, name: string, size = 10) => {
  const f = (await rows(`select drive_id from drive_folder where id = $1`, [folder]))[0];
  const driveId = w.drive.addFile(name, "application/pdf", f.drive_id, size);
  return (
    await rows(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size) values ($1, $2, $3, $4, 'application/pdf', $5) returning id`,
      [w.unit, folder, driveId, name, size],
    )
  )[0].id as number;
};

describe("list_files (R1)", () => {
  it("lists folders with paths, never a Drive id; hides Sao lưu from a plain leader", async () => {
    const all = await tool(w.plainToken, "list_files");
    expect(all.isError).toBe(false);
    expect(all.body.folders.map((f: { name: string }) => f.name)).toContain("Khác");
    expect(all.body.folders.map((f: { name: string }) => f.name)).not.toContain("Sao lưu");
    expect(all.raw).not.toMatch(/drive_id|"f\d+"/);
    const m = await tool(w.mgrToken, "list_files");
    expect(m.body.folders.map((f: { name: string }) => f.name)).toContain("Sao lưu");
    expect((await tool(w.plainToken, "list_files", { folder_id: w.saoLuu })).isError).toBe(true);
  });
  it("lists the files of a folder, paged, with name, type, size and date only", async () => {
    await addFile(w.khac, "b.pdf", 20);
    await addFile(w.khac, "a.pdf", 10);
    const r = await tool(w.plainToken, "list_files", { folder_id: w.khac, limit: 1 });
    expect(r.body.total_files).toBe(2);
    expect(r.body.files).toHaveLength(1);
    expect(Object.keys(r.body.files[0]).sort()).toEqual([
      "id",
      "name",
      "size",
      "type",
      "uploaded_at",
    ]);
    expect(r.body.files[0].name).toBe("a.pdf");
    const next = await tool(w.plainToken, "list_files", { folder_id: w.khac, limit: 1, offset: 1 });
    expect(next.body.files[0].name).toBe("b.pdf");
  });
  it("L2: at most 100 rows a call", async () => {
    expect((await tool(w.plainToken, "list_files", { limit: 101 })).isError).toBe(true);
  });
  it("B4: another unit's folder is not found", async () => {
    await owner.query(`delete from ai_client`);
    expect((await tool(w.plainToken, "list_files", { folder_id: 2_000_000_000 })).isError).toBe(
      true,
    );
  });
});

describe("create_folder (W1–W3, B4)", () => {
  const a = () => ({ action: "create_folder", folder_id: w.khac, name: "Ảnh trại hè" });
  it("W1: preview writes nothing, not on Drive either", async () => {
    const before = w.drive.items.size;
    const calls = w.drive.calls.length;
    const p = await preview(a());
    expect(p.body.changes[0].new).toBe("Khác › Ảnh trại hè");
    expect(w.drive.items.size).toBe(before);
    expect(w.drive.calls.length).toBe(calls);
    expect(await rows(`select 1 from drive_folder where name = 'Ảnh trại hè'`)).toHaveLength(0);
  });
  it("W2/W3: confirm makes the folder on Drive and in the tree; the same name twice is refused in the web's words", async () => {
    const p = await preview(a());
    const c = await confirm(p.body.preview_id, a());
    expect(c.body).toMatchObject({ done: true, action: "create_folder", affected: 1 });
    const row = (await rows(`select * from drive_folder where name = 'Ảnh trại hè'`))[0];
    expect(row.parent_id).toBe(w.khac);
    expect(row.slot).toBeNull();
    expect(w.drive.items.get(row.drive_id)?.name).toBe("Ảnh trại hè");
    expect((await confirm(p.body.preview_id, a())).isError).toBe(true); // once
    const dup = await preview({ ...a(), name: "  ẢNH   trại hè " });
    expect(dup.isError).toBe(true);
    expect(dup.body.errors[0].message).toBe("Đã có thư mục tên này.");
    const empty = await preview({ ...a(), name: "   " });
    expect(empty.body.errors[0].message).toBe("Nhập tên thư mục.");
  });
  it("W4: one audit row with group and action, no folder name", async () => {
    const p = await preview(a());
    await confirm(p.body.preview_id, a());
    const r = await rows(`select tool, tool_group, action, outcome, affected from ai_audit`);
    expect(r).toEqual([
      {
        tool: "confirm_files_change",
        tool_group: "files",
        action: "create_folder",
        outcome: "ok",
        affected: 1,
      },
    ]);
    expect(JSON.stringify(await rows(`select * from ai_audit`))).not.toContain("trại hè");
  });
  it("refuses a list the app fills itself, Sao lưu, a hidden folder, and an unknown id", async () => {
    const doan = (await rows(`select id from drive_folder where slot = 'doan'`))[0]?.id;
    // open "Đoàn" through the web first
    const { call } = await import("./fake-ai");
    await call(`/don-vi/${w.unit}/tep/di/unit/doan`, { headers: { cookie: w.mgr } });
    const id = (await rows(`select id from drive_folder where slot = 'doan'`))[0].id;
    expect(doan === undefined || doan === id).toBe(true);
    const r1 = await preview({ ...a(), folder_id: id });
    expect(r1.isError).toBe(true);
    expect(r1.body.message).toContain("tự lập");
    expect((await preview({ ...a(), folder_id: w.saoLuu })).body.message).toContain("tự lập");
    expect((await preview({ ...a(), folder_id: w.saoLuu }, w.plainToken)).body.message).toBe(
      "Không có thư mục này.",
    );
    expect((await preview({ ...a(), folder_id: 2_000_000_000 })).isError).toBe(true);
  });
  it("B4: Drive not connected is refused in words", async () => {
    await owner.query(`update drive_connection set status = 'lost'`);
    const r = await preview(a());
    expect(r.isError).toBe(true);
    expect(r.body.message).toContain("Drive chưa kết nối");
  });
  it("B4: a folder of another unit is not found", async () => {
    const t = await owner.query(
      `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id) values ($1, 'unit', 'khac', 'Khác', 'x1', 'r') returning id`,
      [w.other],
    );
    const r = await preview({ ...a(), folder_id: t.rows[0].id });
    expect(r.body.message).toBe("Không có thư mục này.");
  });
  it("a preview is refused after the tree changed (stale)", async () => {
    const p = await preview(a());
    await mk(w.khac, "Ảnh trại hè");
    expect((await confirm(p.body.preview_id, a())).isError).toBe(true);
  });
  it("needs write level of files", async () => {
    const { FakeAi } = await import("./fake-ai");
    const ro = (await (await new FakeAi().register()).connect(w.mgr, w.unit, { files: "read" }))
      .access_token;
    expect((await preview(a(), ro)).isError).toBe(true);
    expect((await tool(ro, "list_files")).isError).toBe(false);
  });
});

describe("rename_folder and rename_file (W3, P3)", () => {
  it("renames a user-made folder on Drive and in the tree; system folders are refused", async () => {
    const id = await mk(w.khac, "Cũ");
    const a = { action: "rename_folder", folder_id: id, name: "Mới" };
    const p = await preview(a);
    expect(p.body.changes).toEqual([{ field: "name", old: "Cũ", new: "Mới" }]);
    await confirm(p.body.preview_id, a);
    const row = (await rows(`select name, drive_id from drive_folder where id = $1`, [id]))[0];
    expect(row.name).toBe("Mới");
    expect(w.drive.items.get(row.drive_id)?.name).toBe("Mới");
    const sys = await preview({ action: "rename_folder", folder_id: w.khac, name: "X" });
    expect(sys.body.message).toContain("tự lập");
    const same = await preview({ action: "rename_folder", folder_id: id, name: "Mới" });
    expect(same.body.changes).toEqual([]);
  });
  it("P3: a plain Huynh trưởng cannot rename in a unit-wide folder; a manager can", async () => {
    const id = await mk(w.khac, "Chung", w.plainToken);
    const r = await preview(
      { action: "rename_folder", folder_id: id, name: "Riêng" },
      w.plainToken,
    );
    expect(r.isError).toBe(true);
    expect(r.body.message).toBe("Bạn không có quyền làm việc này.");
    expect((await preview({ action: "rename_folder", folder_id: id, name: "Riêng" })).isError).toBe(
      false,
    );
  });
  it("renames a file; a plain leader may not; a name twin of nothing is fine; gone files are not found", async () => {
    const f = await addFile(w.khac, "cu.pdf");
    const a = { action: "rename_file", file_id: f, name: "moi.pdf" };
    expect((await preview(a, w.plainToken)).body.message).toBe("Bạn không có quyền làm việc này.");
    const p = await preview(a);
    await confirm(p.body.preview_id, a);
    const row = (await rows(`select name, drive_id from drive_file where id = $1`, [f]))[0];
    expect(row.name).toBe("moi.pdf");
    expect(w.drive.items.get(row.drive_id)?.name).toBe("moi.pdf");
    await owner.query(`update drive_file set gone_at = now() where id = $1`, [f]);
    expect((await preview({ ...a, name: "x.pdf" })).body.message).toBe("Không có tệp này.");
  });
  it("a file that vanished from Drive is marked gone, nothing renamed", async () => {
    const f = await addFile(w.khac, "mat.pdf");
    const a = { action: "rename_file", file_id: f, name: "khac.pdf" };
    const p = await preview(a);
    const d = (await rows(`select drive_id from drive_file where id = $1`, [f]))[0].drive_id;
    w.drive.items.delete(d);
    const c = await confirm(p.body.preview_id, a);
    expect(c.body.affected).toBe(0);
    expect(
      (await rows(`select gone_at from drive_file where id = $1`, [f]))[0].gone_at,
    ).not.toBeNull();
  });
});
