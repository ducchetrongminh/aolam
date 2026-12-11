import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, type Form, formBody, OWNER_URL, seedLeader, seedUnit } from "./helpers";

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
const post = (path: string, cookie = "", form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });

let A: number;
let B: number;
let mgr: number; // admin of A and B
let ann: number; // plain, active, in A
const MGR = "manager@example.com";
const ANN = "ann@example.com";
const THAO = "thao@example.com"; // Thường vụ (secretary) in A
const GONE = "gone@example.com"; // Đã nghỉ in A

const row = async (id: number) =>
  (
    await owner.query(
      `select m.*, a.email, a.is_admin from member m left join account a on a.member_id = m.id where m.id = $1`,
      [id],
    )
  ).rows[0];
const positions = async (id: number) =>
  (await owner.query(`select kind from "position" where member_id = $1`, [id])).rows.length;

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  mgr = await seedLeader(owner, A, MGR, { name: "Lê Quản Lý", admin: true });
  await seedLeader(owner, B, MGR, { name: "Quản Lý Ở B", admin: true });
  ann = await seedLeader(owner, A, ANN, { name: "Trần Văn An" });
  await seedLeader(owner, A, THAO, { name: "Nguyễn Thị Thảo", positions: ["secretary"] });
  await seedLeader(owner, A, GONE, { name: "Phạm Đã Nghỉ", status: "inactive" });
});

describe("leaders list (R1, I3)", () => {
  it("R1: active leaders only, by given name then family name, with details", async () => {
    await owner.query(`update member set dharma_name = 'Diệu An' where id = $1`, [ann]);
    const html = await (await get(`/don-vi/${A}/huynh-truong`, await login(ANN))).text();
    const at = (s: string) => html.indexOf(s);
    // An < Quản Lý (Lý) < Thảo
    expect(at("Trần Văn An")).toBeGreaterThan(-1);
    expect(at("Trần Văn An")).toBeLessThan(at("Lê Quản Lý"));
    expect(at("Lê Quản Lý")).toBeLessThan(at("Nguyễn Thị Thảo"));
    for (const s of ["Diệu An", "Thư ký", "Quản trị viên", "· Bạn"]) expect(html).toContain(s);
    for (const s of [ANN, THAO]) expect(html).not.toContain(s); // no email in the list
    expect(html).not.toContain("Phạm Đã Nghỉ");
    expect(html).not.toContain("Quản Lý Ở B"); // I3
  });

  it("a flash names only a leader in the matching state, never raw input", async () => {
    const cookie = await login(MGR);
    const thao = (await owner.query(`select member_id as id from account where email = $1`, [THAO]))
      .rows[0].id;
    const gone = (await owner.query(`select member_id as id from account where email = $1`, [GONE]))
      .rows[0].id;
    const at = async (q: string) => (await get(`/don-vi/${A}/huynh-truong${q}`, cookie)).text();
    expect(await at(`?da-nghi=${thao}`)).not.toContain("Đã cho"); // active, so not "just retired"
    expect(await at(`?da-nghi=${gone}`)).toContain("Đã cho Phạm Đã Nghỉ nghỉ.");
    // Every logged-in page has its own inline script (the feedback collector); the raw input must not be echoed.
    expect(await at(`?da-nghi=<script>zzmark`)).not.toContain("zzmark");
    expect(await at(`/da-nghi?da-dua-lai=${gone}`)).not.toContain("Đã đưa");
  });

  it("the last manager is told on the confirm page, not after pressing the button", async () => {
    await owner.query(
      `update member set status = 'inactive' where id in (select member_id from account where email = $1)`,
      [THAO],
    );
    const res = await get(`/don-vi/${A}/huynh-truong/${mgr}/nghi`, await login(MGR));
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("người quản lý đang sinh hoạt cuối cùng");
    expect((await post(`/don-vi/${A}/huynh-truong/${mgr}/nghi`, await login(MGR))).status).toBe(
      409,
    );
  });

  it("a manager's rows link to each leader's page, with the Đã nghỉ link", async () => {
    const html = await (await get(`/don-vi/${A}/huynh-truong`, await login(MGR))).text();
    expect(html.match(/huynh-truong\/[0-9]+"/g)?.length).toBe(3);
    expect(html).toContain("Đã nghỉ");
    expect(html).not.toContain(">Quản lý<");
  });

  it("buttons: a plain leader may edit only themselves, never see manager actions", async () => {
    const html = await (await get(`/don-vi/${A}/huynh-truong`, await login(ANN))).text();
    expect(html.match(/huynh-truong\/[0-9]+"/g)?.length).toBe(1); // only their own row links
    for (const s of ["Cho nghỉ", "Xóa", "Đã nghỉ"]) expect(html).not.toContain(s);
  });
});

describe("names (R3)", () => {
  it("own name, and a manager edits anyone's", async () => {
    let res = await post(`/don-vi/${A}/huynh-truong/${ann}/sua`, await login(ANN), {
      fullName: "  Trần   Văn  Bình ",
      dharmaName: "Diệu Bình",
    });
    expect(res.status).toBe(303);
    expect((await row(ann)).full_name).toBe("Trần Văn Bình");
    expect((await row(ann)).dharma_name).toBe("Diệu Bình");
    res = await post(`/don-vi/${A}/huynh-truong/${ann}/sua`, await login(MGR), {
      fullName: "Trần Văn Cường",
      dharmaName: "",
    });
    expect(res.status).toBe(303);
    expect((await row(ann)).full_name).toBe("Trần Văn Cường");
    expect((await row(ann)).dharma_name).toBeNull();
  });

  it("someone else's name by a non-manager is refused, page and post", async () => {
    const cookie = await login(ANN);
    expect((await get(`/don-vi/${A}/huynh-truong/${mgr}/sua`, cookie)).status).toBe(403);
    const res = await post(`/don-vi/${A}/huynh-truong/${mgr}/sua`, cookie, { fullName: "X" });
    expect(res.status).toBe(403);
    expect((await row(mgr)).full_name).toBe("Lê Quản Lý");
  });

  it("a name is required; the error shows on the leader's page with the other field kept", async () => {
    const res = await post(`/don-vi/${A}/huynh-truong/${ann}/sua`, await login(ANN), {
      fullName: "  ",
      dharmaName: "Diệu Bình",
    });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Hãy nhập họ và tên.");
    expect(html).toContain('value="Diệu Bình"');
  });

  it("the form is on the leader's page (?sua=ten); saving returns there; the old address leads there", async () => {
    const page = `/don-vi/${A}/huynh-truong/${ann}`;
    for (const who of [ANN, MGR]) {
      const cookie = await login(who);
      const html = await (await get(`${page}?sua=ten`, cookie)).text();
      expect(html).toContain('name="fullName"');
      const old = await get(`${page}/sua`, cookie);
      expect(old.status).toBe(303);
      expect(old.headers.get("location")).toBe(`${page}?sua=ten`);
      const res = await post(`${page}/sua`, cookie, { fullName: "Trần Văn An", dharmaName: "" });
      expect(res.headers.get("location")).toBe(page);
    }
  });

  it("a plain leader opens their own page, read only; not anyone else's", async () => {
    const cookie = await login(ANN);
    const own = await get(`/don-vi/${A}/huynh-truong/${ann}`, cookie);
    expect(own.status).toBe(200);
    const html = await own.text();
    for (const s of ["Sửa tên", "Rời đơn vị"]) expect(html).toContain(s);
    for (const s of ["Sửa chức vụ", "Thêm chức vụ", "Cho nghỉ", "Xóa hẳn"])
      expect(html).not.toContain(s);
    expect((await get(`/don-vi/${A}/huynh-truong/${mgr}`, cookie)).status).toBe(403);
    expect((await get(`/don-vi/${A}/huynh-truong/${ann}?sua=1`, cookie)).status).toBe(200);
    expect(
      await (await get(`/don-vi/${A}/huynh-truong/${ann}?sua=1`, cookie)).text(),
    ).not.toContain('name="choice"');
  });

  it("a manager's page offers Cho nghỉ and Xóa hẳn for others, neither for themselves", async () => {
    const cookie = await login(MGR);
    const other = await (await get(`/don-vi/${A}/huynh-truong/${ann}`, cookie)).text();
    for (const s of ["Cho nghỉ", "Xóa hẳn"]) expect(other).toContain(s);
    const self = await (await get(`/don-vi/${A}/huynh-truong/${mgr}`, cookie)).text();
    for (const s of ["Cho nghỉ", "Xóa hẳn"]) expect(self).not.toContain(s);
    expect(self).toContain("Rời đơn vị");
  });
});

describe("Đã nghỉ, reactivate, delete (R2, R4, R5, L5, P8, P11, I1)", () => {
  it("R4/L5: set Đã nghỉ removes positions and admin, keeps the profile, blocks the next request", async () => {
    const thao = (await owner.query(`select member_id as id from account where email = $1`, [THAO]))
      .rows[0].id;
    const cookie = await login(THAO);
    expect((await get(`/don-vi/${A}/`, cookie)).status).toBe(200);
    const confirm = await get(`/don-vi/${A}/huynh-truong/${thao}/nghi`, await login(MGR));
    expect(await confirm.text()).toContain("Nguyễn Thị Thảo nghỉ?"); // asks first, changes nothing
    expect((await row(thao)).status).toBe("active");
    const res = await post(`/don-vi/${A}/huynh-truong/${thao}/nghi`, await login(MGR));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain(`?da-nghi=${thao}`);
    const banner = await (
      await get(res.headers.get("location") as string, await login(MGR))
    ).text();
    expect(banner).toContain("Đã cho Nguyễn Thị Thảo nghỉ.");
    const r = await row(thao);
    expect(r.status).toBe("inactive");
    expect(r.full_name).toBe("Nguyễn Thị Thảo");
    expect(await positions(thao)).toBe(0);
    const after = await get(`/don-vi/${A}/`, cookie);
    expect(after.status).toBe(302);
    expect(after.headers.get("location")).toContain("/don-vi-cua-toi");
  });

  it("R4: other units of the person are untouched", async () => {
    const other = await seedLeader(owner, B, ANN, { name: "An ở B" });
    await post(`/don-vi/${A}/huynh-truong/${ann}/nghi`, await login(MGR));
    expect((await row(other)).status).toBe("active");
    expect((await get(`/don-vi/${B}/`, await login(ANN))).status).toBe(200);
  });

  it("R2: Đã nghỉ list for managers; reactivating gives a leader without positions", async () => {
    const html = await (await get(`/don-vi/${A}/huynh-truong/da-nghi`, await login(MGR))).text();
    expect(html).toContain("Phạm Đã Nghỉ");
    expect(html).toContain("Đưa lại");
    const gone = (await owner.query(`select member_id as id from account where email = $1`, [GONE]))
      .rows[0].id;
    const res = await post(`/don-vi/${A}/huynh-truong/${gone}/dua-lai`, await login(MGR));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain(`/da-nghi?da-dua-lai=${gone}`);
    const flash = await (await get(res.headers.get("location") as string, await login(MGR))).text();
    expect(flash).toContain("Chưa có ai nghỉ.");
    expect(flash).toContain("lại sinh hoạt, chưa có chức vụ");
    expect((await row(gone)).status).toBe("active");
    expect(await positions(gone)).toBe(0);
    expect((await row(gone)).is_admin).toBe(false);
  });

  it("R5: delete asks first, then leaves nothing of the leader; the terms record stays", async () => {
    const thao = (await owner.query(`select member_id as id from account where email = $1`, [THAO]))
      .rows[0].id;
    await owner.query(`update unit set terms_accepted_by_email = $1 where id = $2`, [THAO, A]);
    const cookie = await login(MGR);
    const ask = await (await get(`/don-vi/${A}/huynh-truong/${thao}/xoa`, cookie)).text();
    expect(ask).toContain("Xóa hẳn Huynh trưởng?");
    expect(ask).toContain("Nguyễn Thị Thảo");
    expect(await row(thao)).toBeDefined(); // GET changes nothing
    const res = await post(`/don-vi/${A}/huynh-truong/${thao}/xoa`, cookie);
    expect(res.status).toBe(303);
    expect(await row(thao)).toBeUndefined();
    expect(await positions(thao)).toBe(0);
    expect(
      (await owner.query(`select terms_accepted_by_email e from unit where id = $1`, [A])).rows[0]
        .e,
    ).toBe(THAO);
  });

  it("P8: the last active manager cannot be retired or deleted", async () => {
    await owner.query(
      `update member set status = 'inactive' where id in (select member_id from account where email = $1)`,
      [THAO],
    );
    await owner.query(`update account set is_admin = false where email = $1`, [THAO]);
    const cookie = await login(MGR);
    for (const act of ["nghi", "xoa"]) {
      const res = await post(`/don-vi/${A}/huynh-truong/${mgr}/${act}`, cookie);
      expect(res.status).toBe(409);
      expect(await res.text()).toContain(
        act === "xoa" ? "người quản lý duy nhất" : "ít nhất một người quản lý",
      );
    }
    // The confirmation page says so up front, with no delete button.
    const ask = await get(`/don-vi/${A}/huynh-truong/${mgr}/xoa`, cookie);
    expect(ask.status).toBe(409);
    expect(await ask.text()).not.toContain(">Xóa hẳn<");
    expect((await row(mgr)).status).toBe("active");
  });

  it("P11: a non-manager is refused every manager route, also by direct post", async () => {
    const cookie = await login(ANN);
    const gone = (await owner.query(`select member_id as id from account where email = $1`, [GONE]))
      .rows[0].id;
    for (const [m, path] of [
      ["get", `/huynh-truong/da-nghi`],
      ["post", `/huynh-truong/${mgr}/nghi`],
      ["post", `/huynh-truong/${gone}/dua-lai`],
      ["get", `/huynh-truong/${mgr}/xoa`],
      ["post", `/huynh-truong/${mgr}/xoa`],
      ["get", `/thong-tin`],
      ["post", `/thong-tin`],
      ["get", `/thong-tin/noi`],
      ["post", `/thong-tin/noi`],
    ] as const) {
      const res =
        m === "get"
          ? await get(`/don-vi/${A}${path}`, cookie)
          : await post(`/don-vi/${A}${path}`, cookie);
      expect(res.status, path).toBe(403);
    }
    expect((await row(mgr)).status).toBe("active");
    expect((await row(gone)).status).toBe("inactive");
  });

  it("I1: an id of unit B under A's URL is the same as a missing id, even for a leader of both", async () => {
    const inB = (
      await owner.query(`select id from member where unit_id = $1 and kind = 'huynh_truong'`, [B])
    ).rows[0].id;
    const cookie = await login(MGR);
    const missing = crypto.randomUUID();
    for (const act of ["sua", "xoa"]) {
      const a = await get(`/don-vi/${A}/huynh-truong/${inB}/${act}`, cookie);
      const b = await get(`/don-vi/${A}/huynh-truong/${missing}/${act}`, cookie);
      expect(a.status).toBe(404);
      expect(await a.text()).toBe(await b.text());
    }
    for (const act of ["nghi", "xoa", "dua-lai", "sua"])
      expect((await post(`/don-vi/${A}/huynh-truong/${inB}/${act}`, cookie)).status).toBe(404);
    expect((await row(inB)).status).toBe("active");
  });
});

describe("leave the unit (D1)", () => {
  it("becomes Đã nghỉ, leaves Đơn vị của tôi, other units unaffected", async () => {
    await seedLeader(owner, B, ANN);
    const cookie = await login(ANN);
    const confirm = await (await get(`/don-vi/${A}/roi`, cookie)).text();
    expect(confirm).toContain("Rời đơn vị?");
    expect(confirm).toContain(`action="/don-vi/${A}/roi"`);
    expect(confirm).not.toContain("cũng được gỡ"); // no position or Đoàn to lose
    const res = await post(`/don-vi/${A}/roi`, cookie);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/don-vi-cua-toi?thong-bao=da-roi");
    expect((await row(ann)).status).toBe("inactive");
    expect((await get(`/don-vi/${A}/`, cookie)).status).toBe(302);
    const mine = await (await get(`/don-vi-cua-toi`, cookie)).text();
    expect(mine).not.toContain("Đơn vị A");
    expect(mine).toContain("Đơn vị B");
  });

  it("a manager who leaves loses positions and admin", async () => {
    const thao = (await owner.query(`select member_id as id from account where email = $1`, [THAO]))
      .rows[0].id;
    const res = await post(`/don-vi/${A}/roi`, await login(THAO));
    expect(res.status).toBe(303);
    expect(await positions(thao)).toBe(0);
  });

  it("the confirm page warns when positions or admin would go", async () => {
    const html = await (await get(`/don-vi/${A}/roi`, await login(THAO))).text();
    expect(html).toContain("Chức vụ và Đoàn phụ trách của bạn cũng được gỡ.");
  });

  it("the last manager cannot leave: told on the page, no confirm button, POST refused", async () => {
    await owner.query(
      `update member set status = 'inactive' where id in (select member_id from account where email = $1)`,
      [THAO],
    );
    const page = await get(`/don-vi/${A}/roi`, await login(MGR));
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Chưa rời được");
    expect(html).toContain("người quản lý đang sinh hoạt cuối cùng");
    expect(html).not.toContain(`action="/don-vi/${A}/roi"`);
    const res = await post(`/don-vi/${A}/roi`, await login(MGR));
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Chưa rời được");
    expect((await row(mgr)).status).toBe("active");
  });

  it("alone in the unit: asked to invite someone", async () => {
    await owner.query(
      `update member set status = 'inactive' where unit_id = $1 and id not in (select member_id from account where email = $2)`,
      [A, MGR],
    );
    const html = await (await get(`/don-vi/${A}/roi`, await login(MGR))).text();
    expect(html).toContain("Huynh trưởng duy nhất");
    expect(html).toContain(`href="/don-vi/${A}/moi"`);
    expect((await post(`/don-vi/${A}/roi`, await login(MGR))).status).toBe(409);
  });

  it("two managers leaving together: one is refused", async () => {
    const [x, y] = await Promise.all([
      post(`/don-vi/${A}/roi`, await login(MGR)),
      post(`/don-vi/${A}/roi`, await login(THAO)),
    ]);
    expect([x.status, y.status].sort()).toEqual([303, 409]);
    const n = (
      await owner.query(
        `select count(*)::int n from member m join account a on a.member_id = m.id where m.unit_id = $1 and m.status = 'active' and (a.is_admin or a.email = $2)`,
        [A, THAO],
      )
    ).rows[0].n;
    expect(n).toBe(1);
  });
});

describe("unit info (U1)", () => {
  it("edits name, temple and address, shown on the home page; required fields", async () => {
    const cookie = await login(MGR);
    const bad = await post(`/don-vi/${A}/thong-tin`, cookie, {
      name: "",
      templeName: "Chùa Mới",
      address: "",
    });
    expect(bad.status).toBe(400);
    const html = await bad.text();
    expect(html).toContain("Hãy nhập tên đơn vị.");
    expect(html).toContain("Hãy nhập địa chỉ tự viện.");
    expect(html).toContain('aria-invalid="true"');
    expect(html).not.toContain("Đã lưu.");
    const ok = await post(`/don-vi/${A}/thong-tin`, cookie, {
      name: "GĐPT Tên Mới",
      templeName: "Chùa Mới",
      address: "2 Mới",
      meetingWeekday: "7",
    });
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe(`/don-vi/${A}/thong-tin?da-luu=1`);
    const saved = await (await get(`/don-vi/${A}/thong-tin?da-luu=1`, cookie)).text();
    expect(saved).toContain("Đã lưu.");
    expect(await (await get(`/don-vi/${A}/thong-tin`, cookie)).text()).not.toContain("Đã lưu.");
    expect(await (await get(`/don-vi/${A}/`, cookie)).text()).toContain("GĐPT Tên Mới");
    expect(await (await get(`/don-vi/${A}/huynh-truong`, cookie)).text()).toContain("GĐPT Tên Mới");
  });

  it("a new commune is listed under it, not under the old one", async () => {
    const cookie = await login(MGR);
    const communes = (await owner.query(`select code from commune where code <> '00004' limit 1`))
      .rows;
    const code = communes[0].code as string;
    const res = await post(`/don-vi/${A}/thong-tin/noi`, cookie, { xa: code });
    expect(res.status).toBe(303);
    const inNew = (await owner.query(`select unit_name from units_in_commune($1)`, [code])).rows;
    expect(inNew.map((r) => r.unit_name)).toContain("Đơn vị A");
    const inOld = (await owner.query(`select unit_name from units_in_commune('00004')`)).rows;
    expect(inOld.map((r) => r.unit_name)).not.toContain("Đơn vị A");
    // Unknown commune: nothing changes.
    await post(`/don-vi/${A}/thong-tin/noi`, cookie, { xa: "nope" });
    expect((await owner.query(`select commune from unit where id = $1`, [A])).rows[0].commune).toBe(
      code,
    );
  });

  it("the unit info and place pages render", async () => {
    const cookie = await login(MGR);
    expect(await (await get(`/don-vi/${A}/thong-tin`, cookie)).text()).toContain("Chùa Test");
    const tinh = (await owner.query(`select province_code p from commune where code = '00004'`))
      .rows[0].p;
    expect((await get(`/don-vi/${A}/thong-tin/noi`, cookie)).status).toBe(200);
    expect(await (await get(`/don-vi/${A}/thong-tin/noi?tinh=${tinh}`, cookie)).text()).toContain(
      "Phường / xã",
    );
  });
});
