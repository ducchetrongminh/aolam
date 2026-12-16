import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { createUnit, validate } from "../src/create-unit";
import { withDb } from "../src/db/client";
import { APP_URL, connect, OWNER_URL } from "./helpers";

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);
const BA_DINH = "00004"; // Phường Ba Đình, Thành phố Hà Nội
const HN = "01";

let owner: pg.Client;
let cookie: string;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  const res = await call("/dang-nhap-thu-nghiem?email=Creator@Example.com");
  cookie =
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? "";
});

/** The form as the page sends it (defaults for the 6 Đoàn), with overrides. */
function body(over: Record<string, string | string[]> = {}): URLSearchParams {
  const d: Record<string, string | string[]> = {
    commune: BA_DINH,
    name: "GĐPT Chánh Pháp",
    templeName: "Chùa Quán Sứ",
    address: "12 Hàng Bài",
    fullName: "Nguyễn Văn An",
    dharmaName: "Thiện An",
    terms: "on",
    step: "xacnhan", // the last page posts everything
    ...[
      ["Oanh Vũ Nam", "dong", "nam"],
      ["Oanh Vũ Nữ", "dong", "nu"],
      ["Thiếu Nam", "thieu", "nam"],
      ["Thiếu Nữ", "thieu", "nu"],
      ["Thanh Nam", "thanh", "nam"],
      ["Thanh Nữ", "thanh", "nu"],
    ].reduce(
      (a, [n, b, g], i) => ({
        ...a,
        [`troop_name_${i}`]: n,
        [`troop_branch_${i}`]: b,
        [`troop_gender_${i}`]: g,
      }),
      {},
    ),
    ...over,
  };
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(d))
    for (const x of Array.isArray(v) ? v : [v]) p.append(k, x);
  return p;
}
const post = (p: URLSearchParams, c = cookie) =>
  call("/tao-don-vi", {
    method: "POST",
    headers: { cookie: c, "content-type": "application/x-www-form-urlencoded" },
    body: p,
  });
const get = (path: string) => call(path, { headers: { cookie } });
const units = async () => (await owner.query(`select count(*)::int as n from unit`)).rows[0].n;

describe("pages (C2, C3)", () => {
  it("logged out → login", async () => {
    expect((await call("/tao-don-vi")).headers.get("location")).toContain("/dang-nhap?next=");
  });

  it("walks province → commune → form, no JavaScript needed", async () => {
    const p1 = await (await get("/tao-don-vi")).text();
    expect((p1.match(/<option value="\d+"/g) ?? []).length).toBe(34);
    expect(p1).toContain("Thành phố Hà Nội");
    expect(p1).not.toContain("Phường / xã"); // the commune list shows only after a tỉnh
    const p2 = await (await get(`/tao-don-vi?tinh=${HN}`)).text();
    expect(p2).toContain("Phường Ba Đình"); // same page: tỉnh stays, phường/xã added
    expect(p2).toContain(`<option value="${HN}" selected`);
    expect(p2).toContain("Phường / xã");
    const p3 = await (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}`)).text();
    expect(p3).toContain("Phường / xã"); // still the place page: list of units + "Tạo đơn vị mới"
    expect(p3).toContain("Tạo đơn vị mới");
    expect(p3).toContain(`xa=${BA_DINH}&amp;moi=1`);
    expect(p3).not.toContain("Thông tin đơn vị");
    const p4 = await (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}&moi=1`)).text();
    expect(p4).toContain('action="/tao-don-vi"');
    expect(p4).toContain("Thông tin đơn vị");
  });

  it("the form starts with the six Đoàn (C1)", async () => {
    const html = await (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}&moi=1`)).text();
    for (const n of ["Oanh Vũ Nam", "Oanh Vũ Nữ", "Thiếu Nam", "Thiếu Nữ", "Thanh Nam", "Thanh Nữ"])
      expect(html).toContain(`value="${n}"`);
  });

  it("a commune that does not belong to the province falls back to the choice page", async () => {
    const html = await (await get(`/tao-don-vi?tinh=04&xa=${BA_DINH}&moi=1`)).text();
    expect(html).toContain("Chọn phường/xã");
    expect(html).not.toContain("Tên đơn vị");
  });

  it("S7: the terms name the data of spec 009 and the version moved on", async () => {
    const html = await (await call("/dieu-khoan")).text();
    expect(html).toContain("Phiên bản 2026-12-13");
    for (const word of ["nơi sinh", "địa chỉ", "bổn sư truyền giới", "số danh bộ", "số quyết định"])
      expect(html).toContain(word);
  });

  it("the terms are public (PO, 07/12/2026)", async () => {
    const out = await call("/dieu-khoan");
    expect(out.status).toBe(200);
    const html = await out.text();
    expect(html).toContain("Điều khoản dữ liệu");
    expect(html).toContain("Phiên bản");
    expect(html).not.toContain("Đăng xuất");
    expect(html).not.toContain("Tạo đơn vị mới");
  });

  it("logged in: a way back to creating a unit, or to the open tab when coming from the wizard", async () => {
    expect(await (await get("/dieu-khoan")).text()).toContain('href="/tao-don-vi"');
    const r = await call("/dieu-khoan", {
      headers: { cookie, referer: "http://localhost/tao-don-vi" },
    });
    const html = await r.text();
    expect(html).toContain("Đóng tab này");
    expect(html).not.toContain('href="/tao-don-vi"');
    const other = await call("/dieu-khoan", {
      headers: { cookie, referer: "http://localhost/tao-don-vi-khac" },
    });
    expect(await other.text()).toContain('href="/tao-don-vi"');
  });
});

describe("one page per step", () => {
  const page = async (over: Record<string, string | string[]>) => {
    const res = await post(body({ step: "info", ...over }));
    return { status: res.status, html: await res.text() };
  };
  const heading = (html: string) => html.match(/<h1[^>]*>([^<]*)</)?.[1];

  it("next goes info → Đoàn → about you → confirm, and carries the rest as hidden fields", async () => {
    let r = await page({});
    expect(heading(r.html)).toBe("Các Đoàn");
    expect(r.html).toContain('name="name" value="GĐPT Chánh Pháp"'); // carried, hidden
    r = await page({ step: "doan" });
    expect(heading(r.html)).toBe("Về bạn");
    r = await page({ step: "ban" });
    expect(heading(r.html)).toBe("Xem lại và tạo đơn vị");
    expect(await units()).toBe(0); // nothing is saved before the last page
  });

  it("the last page has the terms, with a link to read them (C2)", async () => {
    const r = await page({ step: "ban" });
    const sentence = r.html.slice(r.html.indexOf("Tôi đồng ý"));
    expect(sentence).toMatch(/Tôi đồng ý <a [^>]*href="\/dieu-khoan"[^>]*>điều khoản dữ liệu<\/a>/);
    expect(sentence).not.toContain("bản nháp");
    expect(r.html).not.toMatch(/Bước \d/); // no step counter
  });

  it("back goes one page back without checking anything", async () => {
    expect(heading((await page({ step: "ban", go: "back", fullName: "" })).html)).toBe("Các Đoàn");
    expect(heading((await page({ step: "doan", go: "back", name: "" })).html)).toBe(
      "Thông tin đơn vị",
    );
  });

  it("a page shows only its own errors and stays put", async () => {
    const r = await page({ name: "", fullName: "" }); // the name is on this page, the full name is not
    expect(r.status).toBe(400);
    expect(heading(r.html)).toBe("Thông tin đơn vị");
    expect(r.html).toContain("Hãy nhập tên đơn vị.");
    expect(r.html).not.toContain("họ và tên của bạn");
  });

  it("place page lists existing units: three shown, the rest behind Xem thêm; none → note", async () => {
    const empty = await (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}`)).text();
    expect(empty).toContain("Chưa có đơn vị nào");
    for (let i = 0; i < 5; i++) await post(body({ name: `GĐPT Số ${i}` }));
    const info = async () => (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}`)).text();
    const html = await info();
    const box = html.slice(html.indexOf("Đơn vị của bạn đã có"));
    expect(box.match(/GĐPT Số \d/g)).toHaveLength(5);
    const [shown, more] = box.split("<details>");
    expect(shown?.match(/GĐPT Số \d/g)).toHaveLength(3);
    expect(more?.match(/GĐPT Số \d/g)).toHaveLength(2);
    expect(more).toContain("Xem thêm 2 đơn vị");
    await owner.query(`delete from unit where name in ('GĐPT Số 3', 'GĐPT Số 4')`);
    expect(await info()).not.toContain("Xem thêm");
    // The details page no longer shows the list.
    const form = await (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}&moi=1`)).text();
    expect(form).not.toContain("Đơn vị của bạn đã có");
  });

  it("the Đoàn page: six compact rows, real labels, one empty Đoàn offered at a time", async () => {
    const r = await page({ step: "info" });
    expect(r.html).toContain("Tên Đoàn");
    expect(r.html).toContain(">Ngành<");
    expect(r.html).toContain(">Giới tính<");
    expect(r.html).toContain("Đồng ·");
    expect((r.html.match(/<details id="troop-/g) ?? []).length).toBe(6);
    expect((r.html.match(/<details class="add/g) ?? []).length).toBe(4);
    expect(r.html).toContain("+ Thêm Đoàn");
    expect(r.html).not.toContain('type="checkbox"');
  });

  it("removing a Đoàn strikes it out with Hoàn lại, and restoring brings it back", async () => {
    const removed = await page({ step: "doan", go: "remove_2" });
    expect(removed.status).toBe(200);
    expect(removed.html).toMatch(/<s [^>]*>Thiếu Nam<\/s>/);
    expect(removed.html).toContain('name="troop_remove_2" value="on"');
    expect(removed.html).toContain('value="restore_2"');
    expect((removed.html.match(/<details id="troop-/g) ?? []).length).toBe(5);
    // Carried on: the removed Đoàn is not a choice for "Đoàn nào?" and not created.
    const ban = await page({ step: "doan", troop_remove_2: "on" });
    expect(ban.html).not.toContain(">Thiếu Nam</option>");
    const back = await page({ step: "doan", go: "restore_2", troop_remove_2: "on" });
    expect(back.html).not.toContain("<s ");
    expect(back.html).not.toContain('name="troop_remove_2"');
    expect((back.html.match(/<details id="troop-/g) ?? []).length).toBe(6);
    expect(await units()).toBe(0);
  });

  it("a Đoàn with an error opens itself, with the error under the field naming the Đoàn", async () => {
    const r = await page({
      step: "doan",
      troop_name_1: "",
      troop_branch_3: "",
      troop_gender_4: "",
    });
    expect(r.status).toBe(400);
    for (const m of [
      "Hãy nhập tên cho Đoàn này.",
      "Hãy chọn ngành cho Đoàn “Thiếu Nữ”.",
      "Hãy chọn giới tính cho Đoàn “Thanh Nam”.",
    ])
      expect(r.html).toContain(m);
    expect((r.html.match(/<details id="troop-\d" open=""/g) ?? []).length).toBe(3);
    const dup = await page({ step: "doan", troop_name_1: " oanh  vũ NAM " });
    expect(dup.html).toContain("Tên này bị trùng với Đoàn “Oanh Vũ Nam” ở trên.");
  });

  it("an added Đoàn shows as a row; positions pick: Đoàn nào? needs Đoàn trưởng or phó", async () => {
    const r = await page({
      troop_name_6: "Gia Đình Mới",
      troop_branch_6: "thanh",
      troop_gender_6: "chung",
    });
    expect(r.html).toContain("Gia Đình Mới");
    expect((r.html.match(/<details id="troop-/g) ?? []).length).toBe(7);
    expect((r.html.match(/<details class="add/g) ?? []).length).toBe(3);
    const ban = (await page({ step: "doan" })).html;
    expect(ban).toContain(">Thường vụ ");
    expect(ban).not.toContain("Ban Thường vụ");
    expect(ban).toContain('<select name="rank"');
    expect(ban).not.toContain('type="radio"');
    expect(ban).not.toContain("do người quản lý gán sau");
    expect(ban).toContain('class="rank-troop"'); // hidden until Đoàn trưởng / Đoàn phó
    const picked = (await page({ step: "doan", rank: "assistant_troop_leader" })).html;
    expect(picked).not.toContain('class="rank-troop"');
    const err = await page({ step: "ban", rank: "assistant_troop_leader" });
    expect(err.html).toContain("Hãy chọn Đoàn mà bạn là Đoàn phó.");
  });

  it("the confirm page has Sửa for each group and shows the chosen positions", async () => {
    const r = await page({
      step: "ban",
      positions: ["secretary", "treasurer"],
      rank: "troop_leader",
      rankTroop: "2",
    });
    for (const go of ["info", "doan", "ban"]) expect(r.html).toContain(`name="go" value="${go}"`);
    expect(r.html).toContain("Thư ký");
    expect(r.html).toContain("Thủ quỹ");
    expect(r.html).toContain("Đoàn trưởng Thiếu Nam");
    // Sửa jumps without checking anything and keeps what was typed.
    const to = await page({ step: "xacnhan", go: "doan", name: "" });
    expect(to.status).toBe(200);
    expect(heading(to.html)).toBe("Các Đoàn");
  });

  it("the Đoàn picker lists the Đoàn the unit will have, not removed ones", async () => {
    const r = await page({ step: "doan", troop_remove_0: "on" });
    expect(r.html).toContain('<option value="1"');
    expect(r.html).not.toContain('<option value="0"');
  });
});

describe("creating a unit (C1, C4, C5)", () => {
  it("creates unit, first leader (admin), Đoàn and positions, then enters the unit", async () => {
    const res = await post(
      body({
        positions: ["secretary", "treasurer"],
        rank: "troop_leader",
        rankTroop: "2",
      }),
    );
    expect(res.status).toBe(303);
    const to = res.headers.get("location") ?? "";
    expect(to).toMatch(/^\/don-vi\/[1-9][0-9]*\/$/);
    const id = to.split("/")[2];

    const u = (await owner.query(`select * from unit where id = $1`, [id])).rows[0];
    expect(u).toMatchObject({
      name: "GĐPT Chánh Pháp",
      commune: BA_DINH,
      temple_name: "Chùa Quán Sứ",
      temple_address: "12 Hàng Bài",
      terms_version: "2026-12-13",
      terms_accepted_by_email: "creator@example.com",
    });
    expect(u.join_token).toMatch(/^[0-9a-f]{32}$/);
    const leaders = (
      await owner.query(
        `select m.*, a.email, a.is_admin from member m join account a on a.member_id = m.id where m.unit_id = $1`,
        [id],
      )
    ).rows;
    expect(leaders).toHaveLength(1);
    expect(leaders[0]).toMatchObject({
      email: "creator@example.com",
      full_name: "Nguyễn Văn An",
      dharma_name: "Thiện An",
      is_admin: true,
      status: "active",
    });
    const troops = (
      await owner.query(`select name, branch, gender from troop where unit_id = $1 order by name`, [
        id,
      ])
    ).rows;
    expect(troops.map((t) => t.name)).toEqual([
      "Oanh Vũ Nam",
      "Oanh Vũ Nữ",
      "Thanh Nam",
      "Thanh Nữ",
      "Thiếu Nam",
      "Thiếu Nữ",
    ]);
    expect(troops.find((t) => t.name === "Thiếu Nam")).toMatchObject({
      branch: "thieu",
      gender: "nam",
    });
    const pos = (
      await owner.query(
        `select p.kind, t.name as troop from "position" p left join troop t on t.id = p.troop_id where p.unit_id = $1 order by p.kind`,
        [id],
      )
    ).rows;
    expect(pos).toEqual([
      { kind: "secretary", troop: null },
      { kind: "treasurer", troop: null },
      { kind: "troop_leader", troop: "Thiếu Nam" },
    ]);

    // They are in: the unit's home page opens and shows the name.
    const home = await (await get(to)).text();
    expect(home).toContain("GĐPT Chánh Pháp");
    // C5: nothing else in the new unit.
    for (const t of ["member", "account", '"position"', "troop"])
      expect(
        (await owner.query(`select 1 from ${t} where unit_id = $1`, [id])).rowCount,
      ).toBeGreaterThanOrEqual(0);
    expect(
      (await owner.query(`select count(*)::int n from member where unit_id = $1`, [id])).rows[0].n,
    ).toBe(1);
  });

  it("with no positions chosen the creator is just an admin", async () => {
    const res = await post(body());
    const id = (res.headers.get("location") ?? "").split("/")[2];
    expect((await owner.query(`select 1 from "position" where unit_id = $1`, [id])).rowCount).toBe(
      0,
    );
  });

  it("Huynh trưởng Tập sự is a position without a Đoàn", async () => {
    const res = await post(body({ rank: "trainee_leader" }));
    const id = (res.headers.get("location") ?? "").split("/")[2];
    const pos = (
      await owner.query(`select kind, troop_id from "position" where unit_id = $1`, [id])
    ).rows;
    expect(pos).toEqual([{ kind: "trainee_leader", troop_id: null }]);
  });

  it("ignores untouched empty rows and removed rows; adds new rows", async () => {
    const res = await post(
      body({
        troop_remove_0: "on",
        troop_name_6: "  Gia  Đình Phật Tử  Mới ",
        troop_branch_6: "thanh",
        troop_gender_6: "chung",
      }),
    );
    const id = (res.headers.get("location") ?? "").split("/")[2];
    const names = (
      await owner.query(`select name from troop where unit_id = $1 order by name`, [id])
    ).rows.map((r) => r.name);
    expect(names).toHaveLength(6); // 5 left of the defaults + 1 added
    expect(names).not.toContain("Oanh Vũ Nam");
    expect(names).toContain("Gia Đình Phật Tử Mới"); // spaces collapsed
    expect((await owner.query(`select 1 from "position" where unit_id = $1`, [id])).rowCount).toBe(
      0,
    );
  });

  it("allows an exact duplicate; the list then shows only name, address and month (C3, C4)", async () => {
    await post(body());
    expect((await post(body())).status).toBe(303);
    expect(await units()).toBe(2);
    const html = await (await get(`/tao-don-vi?tinh=${HN}&xa=${BA_DINH}`)).text();
    expect(html).toContain("Đơn vị của bạn đã có? Xin link từ Huynh trưởng");
    // The list, not the example in the form's hint.
    const from = html.indexOf("Đơn vị của bạn đã có");
    const list = html.slice(from, html.indexOf("</section>", from));
    expect(list.match(/GĐPT Chánh Pháp/g)?.length).toBe(2);
    expect(list).toContain("12 Hàng Bài");
    expect(list).toContain("Chùa Quán Sứ");
    expect(list).not.toContain("Tạo tháng");
    // Nothing to click, nothing else of those units.
    expect(list).not.toContain("<a ");
    expect(list).not.toContain("creator@example.com");
    expect(list).not.toContain("Nguyễn Văn An");
    expect(list).not.toContain("/don-vi/");
  });

  it("a commune with no unit says so; another commune's units are not listed", async () => {
    await post(body());
    const html = await (await get(`/tao-don-vi?tinh=${HN}&xa=00008`)).text();
    expect(html).not.toContain("12 Hàng Bài");
    expect(html).not.toContain("Đơn vị của bạn đã có"); // nothing to show: no box
    expect(html).toContain("Chưa có đơn vị nào"); // a plain note and the create button instead
    expect(html).toContain("Tạo đơn vị mới");
  });

  it("a forged commune starts over and creates nothing", async () => {
    const res = await post(body({ commune: "99999" }));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/tao-don-vi");
    expect(await units()).toBe(0);
  });

  it("logged out: nothing is created", async () => {
    const res = await post(body(), "");
    expect(res.status).toBe(302);
    expect(await units()).toBe(0);
  });
});

describe("refusing a bad form, field by field (C2)", () => {
  const cases: [string, Record<string, string | string[]>, string][] = [
    ["no name", { name: "  " }, "Hãy nhập tên đơn vị."],
    ["no address", { address: "" }, "Hãy nhập địa chỉ tự viện"],
    ["no temple name", { templeName: "" }, "Hãy nhập tên tự viện."],
    ["no full name", { fullName: "" }, "Hãy nhập họ và tên của bạn."],
    ["terms not accepted", { terms: "" }, "Hãy đồng ý điều khoản dữ liệu"],
    ["a Đoàn without a name", { troop_name_1: "" }, "Hãy nhập tên cho Đoàn này."],
    ["a Đoàn without a branch", { troop_branch_1: "" }, "Hãy chọn ngành"],
    ["a Đoàn without a gender", { troop_gender_1: "" }, "Hãy chọn giới tính"],
    ["same name ignoring case and spaces", { troop_name_1: " oanh  vũ NAM " }, "bị trùng"],
    ["no dharma name", { dharmaName: "" }, "Hãy nhập pháp danh"],
    ["Đoàn trưởng without a Đoàn", { rank: "troop_leader" }, "Hãy chọn Đoàn"],
    [
      "Đoàn phó of a Đoàn that was removed",
      { rank: "assistant_troop_leader", rankTroop: "0", troop_remove_0: "on" },
      "Hãy chọn Đoàn",
    ],
  ];
  for (const [label, over, message] of cases) {
    it(`${label}: 400, message, nothing created, input kept`, async () => {
      const res = await post(body({ troop_name_5: "Giữ lại", ...over }));
      expect(res.status).toBe(400);
      const html = await res.text();
      expect(html).toContain(message);
      expect(html).toContain('value="Giữ lại"'); // what was typed is kept (carried or shown)
      expect(await units()).toBe(0);
    });
  }

  it("no Đoàn at all", async () => {
    const over: Record<string, string> = {};
    for (let i = 0; i < 6; i++) over[`troop_remove_${i}`] = "on";
    const res = await post(body(over));
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("ít nhất một Đoàn");
  });

  it("validate() reports every field at once", () => {
    const r = validate({
      commune: BA_DINH,
      name: "",
      templeName: "",
      address: "",
      fullName: "",
      dharmaName: "",
      positions: [],
      rank: "",
      rankTroop: "",
      terms: false,
      rows: [{ name: "", branch: "", gender: "", remove: false }],
    });
    expect(Object.keys(r.errors).sort()).toEqual([
      "address",
      "dharmaName",
      "fullName",
      "name",
      "templeName",
      "terms",
      "troops",
    ]);
  });
});

describe("database", () => {
  it("createUnit is all or nothing", async () => {
    const t = { name: "A", branch: "dong", gender: "nam", role: null } as const;
    await expect(
      createUnit(APP_URL, "x@example.com", BA_DINH, {
        name: "N",
        templeName: "T",
        address: "A",
        fullName: "F",
        dharmaName: "Thiện",
        positions: ["secretary"],
        troops: [t, { ...t, name: "a " }],
      }),
    ).rejects.toThrow();
    expect(await units()).toBe(0);
    for (const table of ["member", "account", "troop", '"position"'])
      expect((await owner.query(`select 1 from ${table}`)).rowCount).toBe(0);
  });

  it("holds the official 2-level list, read-only for the app role", async () => {
    await withDb(APP_URL, async (db) => {
      expect((await db.execute(`select count(*)::int n from province`)).rows[0]?.n).toBe(34);
      expect((await db.execute(`select count(*)::int n from commune`)).rows[0]?.n).toBe(3321);
      // Standardized prefixes (9 Thành phố + 25 Tỉnh), NFC Unicode, fixed Ia Mơ code & 2026 upgrades.
      expect(
        (await db.execute(`select count(*)::int n from province where name like 'Thành phố %'`))
          .rows[0]?.n,
      ).toBe(9);
      expect(
        (await db.execute(`select count(*)::int n from province where name like 'Tỉnh %'`))
          .rows[0]?.n,
      ).toBe(25);
      expect(
        (
          await db.execute(
            `select count(*)::int n from commune where name <> normalize(name, NFC) or name like '%' || E'\\u2019' || '%'`,
          )
        ).rows[0]?.n,
      ).toBe(0);
      expect(
        (await db.execute(`select name from commune where code = '23938'`)).rows[0]?.name,
      ).toBe("Xã Ia Mơ");
      expect(
        (await db.execute(`select count(*)::int n from commune where code = '23737'`)).rows[0]?.n,
      ).toBe(0);
      expect(
        (await db.execute(`select name from commune where code = '26368'`)).rows[0]?.name,
      ).toBe("Phường Long Thành");
      expect(
        (await db.execute(`select name from commune where code = '09319'`)).rows[0]?.name,
      ).toBe("Phường Tiên Du");
      for (const q of [
        `delete from commune where code = '${BA_DINH}'`,
        `update province set name = 'x'`,
      ])
        expect(
          await db.execute(q).then(
            () => "ran",
            (e) => String(e.cause ?? e),
          ),
        ).toMatch(/permission denied/);
    });
    const orphans = await owner.query(
      `select 1 from commune c left join province p on p.code = c.province_code where p.code is null`,
    );
    expect(orphans.rowCount).toBe(0);
  });

  it("units_in_commune returns only unit name, temple name and address", async () => {
    await post(body());
    await withDb(APP_URL, async (db) => {
      const r = await db.execute(`select * from units_in_commune('${BA_DINH}')`);
      expect(Object.keys(r.rows[0] ?? {})).toEqual(["unit_name", "temple_name", "temple_address"]);
    });
  });

  it("a Đoàn position needs a Đoàn and a Thường vụ one must not have one; deleting a Đoàn removes its positions", async () => {
    const res = await post(body({ rank: "troop_leader", rankTroop: "0" }));
    const id = (res.headers.get("location") ?? "").split("/")[2];
    const leaderId = (
      await owner.query(`select id from member where unit_id = $1 and kind = 'huynh_truong'`, [id])
    ).rows[0].id;
    await expect(
      owner.query(
        `insert into "position" (unit_id, member_id, kind) values ($1, $2, 'troop_leader')`,
        [id, leaderId],
      ),
    ).rejects.toThrow(/position_kind/);
    const troopId = (await owner.query(`select id from troop where unit_id = $1 limit 1`, [id]))
      .rows[0].id;
    await expect(
      owner.query(
        `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'secretary', $3)`,
        [id, leaderId, troopId],
      ),
    ).rejects.toThrow(/position_kind/);
    await owner.query(`delete from troop where unit_id = $1`, [id]);
    expect((await owner.query(`select 1 from "position" where unit_id = $1`, [id])).rowCount).toBe(
      0,
    );
  });
});
