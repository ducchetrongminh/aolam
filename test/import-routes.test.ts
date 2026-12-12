import { readFileSync } from "node:fs";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { readTable } from "../src/import-file";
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

// Spec 003 T3: start page, template, upload → preview, cancel (plan 003, "Testing").
// Fake data only. The unit matches test/fixtures/make-fixtures.py ("edge-cases").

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
/** A multipart upload as a browser sends it: with Content-Length (the route refuses one without). */
async function upload(path: string, cookie: string, name: string, bytes: Uint8Array | string) {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], name));
  const req = new Request("http://localhost/", { method: "POST", body: form });
  const body = await req.arrayBuffer();
  const headers = {
    cookie,
    "content-type": req.headers.get("content-type") as string,
    "content-length": String(body.byteLength),
  };
  return call(path, { method: "POST", headers, body, redirect: "manual" });
}

const SECRETARY = "secretary@example.com";
const PLAIN = "plain@example.com";
const OUTSIDER = "outsider@example.com"; // manager of B only
let A: number;
let B: number;
const cookie: Record<string, string> = {};
const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;
const counts = async () =>
  (
    await owner.query(
      `select (select count(*) from member where kind = 'doan_sinh')::int as members, (select count(*) from squad)::int as squads, (select count(*) from troop)::int as troops`,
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
  // B has a Đoàn A does not have, and a Đoàn sinh with the name of a row of the file.
  const tb = await seedTroop(owner, B, { name: "Đoàn Chỉ Ở B" });
  await seedDoanSinh(owner, B, tb, { name: "Trần Văn An", birth: "2014-08-15" });
  await seedLeader(owner, A, SECRETARY, { positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, B, OUTSIDER, { positions: ["secretary"] });
  for (const e of [SECRETARY, PLAIN, OUTSIDER]) cookie[e] = await login(e);
});

describe("rights: P1, P3", () => {
  it("Quản lý đơn vị shows “Nhập Đoàn sinh từ file” to managers only; the home no longer does", async () => {
    expect(await (await get(u("/quan-ly"), cookie[SECRETARY])).text()).toContain(
      "Nhập Đoàn sinh từ file",
    );
    expect(await (await get(u("/quan-ly"), cookie[PLAIN])).text()).not.toContain(
      "Nhập Đoàn sinh từ file",
    );
    expect(await (await get(u("/"), cookie[SECRETARY])).text()).not.toContain(
      "Nhập Đoàn sinh từ file",
    );
  });

  it("a Huynh trưởng who is not a manager is refused on every route, also posting directly", async () => {
    const c = cookie[PLAIN] as string;
    expect((await get(u("/nhap-doan-sinh"), c)).status).toBe(403);
    expect((await get(u("/nhap-doan-sinh/file-mau.xlsx"), c)).status).toBe(403);
    expect(
      (await upload(u("/nhap-doan-sinh"), c, "a.xlsx", fixture("edge-cases.xlsx"))).status,
    ).toBe(403);
  });

  it("every non-manager position is refused too: Huynh trưởng tập sự, Đoàn trưởng, Đoàn phó (P1)", async () => {
    const troopId = (await owner.query(`select id from troop where unit_id = $1 limit 1`, [A]))
      .rows[0].id;
    const people: [string, string, string | null][] = [
      ["trainee@example.com", "trainee_leader", null],
      ["tl@example.com", "troop_leader", troopId],
      ["atl@example.com", "assistant_troop_leader", troopId],
    ];
    for (const [email, kind, troop] of people) {
      const id = await seedLeader(owner, A, email);
      await owner.query(
        `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, $3, $4)`,
        [A, id, kind, troop],
      );
      const c = await login(email);
      expect((await get(u("/nhap-doan-sinh"), c)).status, kind).toBe(403);
      expect((await get(u("/nhap-doan-sinh/file-mau.xlsx"), c)).status, kind).toBe(403);
      expect((await upload(u("/nhap-doan-sinh"), c, "a.csv", "Họ và tên\nAn\n")).status, kind).toBe(
        403,
      );
    }
  });

  it("a manager of B only is sent away from A's routes like from every page of A", async () => {
    const c = cookie[OUTSIDER] as string;
    const page = await get(u("/nhap-doan-sinh"), c);
    const posted = await upload(u("/nhap-doan-sinh"), c, "a.xlsx", fixture("edge-cases.xlsx"));
    const other = await get(u("/doan-sinh"), c);
    for (const r of [page, posted]) {
      expect(r.status).toBe(other.status);
      expect(r.headers.get("location")).toBe(other.headers.get("location"));
    }
  });
});

describe("start page and template: F1, F2", () => {
  it("shows the template link, the Google Sheets help and the file field; cancel shows its notice", async () => {
    const html = await (await get(u("/nhap-doan-sinh"), cookie[SECRETARY])).text();
    expect(html).toContain("Tải file mẫu");
    expect(html).toContain("Tệp → Tải xuống");
    expect(html).toContain('type="file"');
    expect(html).toContain("Xem trước");
    expect(html).not.toContain("Đã hủy");
    const cancelled = await (await get(u("/nhap-doan-sinh?da-huy=1"), cookie[SECRETARY])).text();
    expect(cancelled).toContain("Đã hủy, không có gì được thêm.");
  });

  it("a unit with no Đoàn sees only the reminder and a button to create Đoàn (F1)", async () => {
    await owner.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [A]);
    await owner.query(`delete from troop where unit_id = $1`, [A]);
    const html = await (await get(u("/nhap-doan-sinh"), cookie[SECRETARY])).text();
    expect(html).toContain("Đơn vị chưa có Đoàn nào.");
    expect(html).toContain(`href="/don-vi/${A}/doan"`);
    expect(html).not.toContain('type="file"');
  });

  it("the template downloads as .xlsx with the template header and the unit's Đoàn (F2)", async () => {
    const res = await get(u("/nhap-doan-sinh/file-mau.xlsx"), cookie[SECRETARY]);
    expect(res.headers.get("content-disposition")).toContain("mau-nhap-doan-sinh.xlsx");
    const bytes = new Uint8Array(await res.arrayBuffer());
    const rows = await readTable("mau.xlsx", bytes);
    expect(rows[0]?.cells.map((c) => c?.v)).toEqual(IMPORT_COLUMNS.map((c) => c.header));
    const body = new TextDecoder().decode(bytes);
    expect(body).toContain("Thanh Chung");
    expect(body).not.toContain("Đoàn Chỉ Ở B");
  });
});

describe("upload → preview: F3–F6, F8, F9, C1, M1, M3, S7, P2", () => {
  for (const name of ["edge-cases.xlsx", "edge-cases.csv"])
    it(`${name}: counts, rows, Đội/Chúng/Đàn to create, ignored column; nothing stored`, async () => {
      const before = await counts();
      const res = await upload(
        u("/nhap-doan-sinh"),
        cookie[SECRETARY] as string,
        name,
        fixture(name),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const html = await res.text();
      for (const t of ["Sẽ thêm", "Đã có, bỏ qua", "Lỗi, không thêm", "Sẽ tạo Đội/Chúng/Đàn"])
        expect(html).toContain(t);
      expect(html).toContain("Đàn Sen");
      expect(html).toContain("Chúng Mai");
      expect(html).toContain('<b class="font-semibold">Cột bỏ qua:</b> Trường hợp.');
      expect(html).toContain("15 tháng 8 năm 2014"); // dates in words
      expect(html).toContain("Không có Đoàn “Oanh Vu Nam” trong đơn vị.");
      expect(html).toMatch(/Thêm \d+ Đoàn sinh/);
      expect(html).toContain(`action="/don-vi/${A}/nhap-doan-sinh/xac-nhan"`);
      expect(html).toContain(`href="/don-vi/${A}/nhap-doan-sinh?da-huy=1"`);
      expect(html).not.toMatch(/nhóm/i);
      // C1: nothing stored; P2: B's "Trần Văn An" does not make A's row "Đã có", B's Đoàn is not offered.
      expect(await counts()).toEqual(before);
      expect(html).not.toContain("Đoàn Chỉ Ở B");
      const section = (id: string) => html.split(`id="${id}"`)[1]?.split("</section>")[0] ?? "";
      expect(section("canh-bao") + section("se-them")).toContain("Trần Văn An");
      expect(section("da-co")).not.toContain("Trần Văn An");
    });

  it("an extra column anywhere, or an empty header cell, is ignored, not an error (F9)", async () => {
    const c = cookie[SECRETARY] as string;
    const files = [
      "STT,Họ và tên,Ngày sinh,Giới tính,Đoàn\n1,Trần Văn Bình,15/08/2014,Nam,Oanh Vũ Nam\n",
      "Họ và tên,Ghi chú,Ngày sinh,Giới tính,,Đoàn\nTrần Văn Bình,x,15/08/2014,Nam,y,Oanh Vũ Nam\n",
    ];
    for (const csv of files) {
      const res = await upload(u("/nhap-doan-sinh"), c, "a.csv", csv);
      expect(res.status, csv).toBe(200);
      const html = await res.text();
      expect(html, csv).toContain("Thêm 1 Đoàn sinh");
      const field = /name="rows" value="([^"]*)"/.exec(html)?.[1] ?? "";
      const rows = JSON.parse(field.replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
      const at = (key: string) => rows[0].c[IMPORT_COLUMNS.findIndex((col) => col.key === key)];
      expect(at("name"), csv).toEqual({ t: "text", v: "Trần Văn Bình" });
      expect(at("troop"), csv).toEqual({ t: "text", v: "Oanh Vũ Nam" });
      expect(field, csv).not.toMatch(/Ghi chú|&quot;x&quot;|&quot;y&quot;/);
    }
  });

  it("1,000 empty rows around 50 rows are skipped; more than 100 rows is refused (F5, F6)", async () => {
    const c = cookie[SECRETARY] as string;
    const head = "Họ và tên,Ngày sinh,Giới tính,Đoàn\n";
    const row = (i: number) => `Đoàn Sinh Số ${i},15/08/2014,Nam,Oanh Vũ Nam\n`;
    const sparse =
      head +
      ",,,\n".repeat(500) +
      Array.from({ length: 50 }, (_, i) => row(i)).join("") +
      ",,,\n".repeat(500);
    const ok = await upload(u("/nhap-doan-sinh"), c, "a.csv", sparse);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain("Thêm 50 Đoàn sinh");
    const many = head + Array.from({ length: 101 }, (_, i) => row(i)).join("");
    const refused = await upload(u("/nhap-doan-sinh"), c, "a.csv", many);
    expect(refused.status).toBe(422);
    expect(await refused.text()).toContain("File có hơn 100 dòng dữ liệu.");
  });

  it("the hidden field carries template columns only: no value of an ignored column (F9, M1)", async () => {
    const res = await upload(
      u("/nhap-doan-sinh"),
      cookie[SECRETARY] as string,
      "a.csv",
      "Họ và tên,Ngày sinh,Giới tính,Đoàn,Địa chỉ\nTrần Văn Bình,15/08/2014,Nam,Oanh Vũ Nam,12 Đường Bí Mật\n",
    );
    const html = await res.text();
    const field = /name="rows" value="([^"]*)"/.exec(html)?.[1] ?? "";
    const rows = JSON.parse(field.replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
    expect(rows).toEqual([
      {
        n: 2,
        c: IMPORT_COLUMNS.map((col) =>
          col.key === "name"
            ? { t: "text", v: "Trần Văn Bình" }
            : col.key === "birth"
              ? { t: "text", v: "15/08/2014" }
              : col.key === "gender"
                ? { t: "text", v: "Nam" }
                : col.key === "troop"
                  ? { t: "text", v: "Oanh Vũ Nam" }
                  : null,
        ),
      },
    ]);
    expect(html).not.toContain("12 Đường Bí Mật");
    expect(html).toMatch(/name="fp" value="[0-9a-f]{64}"/);
  });

  it("refused files come back to the start page with the reason (F4, F5, F8)", async () => {
    const c = cookie[SECRETARY] as string;
    const cases: [string, Uint8Array | string, string][] = [
      ["a.csv", fixture("windows-1258.csv"), "không phải dạng UTF-8"],
      ["a.pdf", "%PDF-1.4", "Chỉ nhận file .xlsx"],
      ["a.xls", "x", "File .xls (Excel đời cũ)"],
      ["a.xlsx", "not a zip", "Không đọc được file này."],
      [
        "a.csv",
        "Họ và tên,Pháp danh\nAn,\n",
        "File thiếu cột bắt buộc: Ngày sinh, Giới tính, Đoàn.",
      ],
      ["a.csv", "Họ và tên,Ngày sinh,Giới tính,Đoàn\n", "File chưa có Đoàn sinh nào"],
      [
        "a.csv",
        "Họ và tên,Ngày sinh,Giới tính,Đoàn,Ngày sinh\nAn,1/1/2014,Nam,Oanh Vũ Nam,2/2/2014\n",
        "Cột “Ngày sinh” có 2 lần.",
      ],
      ["a.csv", new Uint8Array(5 * 1024 * 1024 + 1), "File lớn hơn 5 MB."],
    ];
    for (const [name, bytes, text] of cases) {
      const res = await upload(u("/nhap-doan-sinh"), c, name, bytes);
      expect(res.status, name).toBe(422);
      const html = await res.text();
      expect(html, name).toContain(text);
      expect(html, name).toContain('type="file"');
    }
    const none = await call(u("/nhap-doan-sinh"), {
      method: "POST",
      headers: {
        cookie: c,
        "content-type": "application/x-www-form-urlencoded",
        "content-length": "0",
      },
      body: "",
    });
    expect(await none.text()).toContain("Hãy chọn file đã điền.");
    // A body of unknown size is not read (a browser always sends Content-Length).
    const form = new FormData();
    form.append("file", new File(["Họ và tên\nAn\n"], "a.csv"));
    const unsized = await call(u("/nhap-doan-sinh"), {
      method: "POST",
      headers: { cookie: c },
      body: form,
    });
    expect(unsized.status).toBe(422);
    expect(await unsized.text()).toContain("File lớn hơn 5 MB.");
  });

  it("nothing to add: no add button, a way to import another file", async () => {
    const res = await upload(
      u("/nhap-doan-sinh"),
      cookie[SECRETARY] as string,
      "a.csv",
      "Họ và tên,Ngày sinh,Giới tính,Đoàn\nNguyễn Văn Đức,15/08/2012,Nam,Thiếu Nam\nLê Thị Mai,,Nữ,Thiếu Nữ\n",
    );
    const html = await res.text();
    expect(html).toContain("Không có Đoàn sinh nào để thêm.");
    expect(html).toContain("Nhập file khác");
    expect(html).not.toContain("xac-nhan");
  });

  it("logs nothing of the file's content, also on a refused file (M3)", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    try {
      const c = cookie[SECRETARY] as string;
      await upload(u("/nhap-doan-sinh"), c, "edge-cases.xlsx", fixture("edge-cases.xlsx"));
      await upload(
        u("/nhap-doan-sinh"),
        c,
        "a.csv",
        "Họ và tên,Ngày sinh\nTrần Thị Bí Mật,1/1/2012\n",
      );
      const logged = spies.flatMap((s) => s.mock.calls.flat().map(String)).join("\n");
      for (const name of ["Trần Văn An", "Trần Thị Bí Mật", "Nguyễn Văn Đức"])
        expect(logged).not.toContain(name);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });

  it("100 full rows: the request stays well within budget in Node (CPU check, plan 003)", async () => {
    const header = IMPORT_COLUMNS.map((c) => c.header).join(",");
    const row = (i: number) =>
      IMPORT_COLUMNS.map((c) =>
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
                      : c.key === "phone"
                        ? "0912 345 678"
                        : c.key === "joined" || c.key === "vow"
                          ? "01/01/2020"
                          : "Chữ",
      ).join(",");
    const csv = [header, ...Array.from({ length: 100 }, (_, i) => row(i))].join("\n");
    const c = cookie[SECRETARY] as string;
    await upload(u("/nhap-doan-sinh"), c, "a.csv", csv); // warm up
    const t0 = performance.now();
    const cpu0 = process.cpuUsage();
    const res = await upload(u("/nhap-doan-sinh"), c, "a.csv", csv);
    const html = await res.text();
    const cpu = process.cpuUsage(cpu0);
    const ms = performance.now() - t0;
    expect(res.status).toBe(200);
    expect(html).toContain("Thêm 100 Đoàn sinh");
    const cpuMs = (cpu.user + cpu.system) / 1000;
    console.info(
      `100-row upload → preview: ${ms.toFixed(1)} ms wall, ${cpuMs.toFixed(1)} ms CPU (Node, incl. pg client)`,
    );
    expect(ms).toBeLessThan(1000);
  });
});
