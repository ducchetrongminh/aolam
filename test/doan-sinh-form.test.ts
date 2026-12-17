import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  MISSING_ID,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 001 T4 (add) and T5 (edit): AC A2, A3, A6, A7, E1–E4, E7–E13, L6.
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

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
const get = (path: string, cookie = "") => call(path, { headers: { cookie } });
const post = (path: string, cookie: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
    redirect: "manual",
  });

const SECRETARY = "secretary@example.com";
const CHIEF = "chief@example.com"; // Đoàn trưởng of t1
const TEMP = "temp@example.com"; // giao tạm for t1
const OTHER_CHIEF = "chief2@example.com"; // Đoàn trưởng of t2
const PLAIN = "plain@example.com";
let A: number;
let B: number;
let t1: number; // Thiếu Nam
let t2: number; // Thiếu Chung
let tDong: number; // Oanh Vũ Chung
let sDoi: number;
let sChung: number;
let sDan: number;
const ids = {} as { an: number; lan: number; inB: number };
const cookie: Record<string, string> = {};
const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;

const valid = (o: Form = {}) => ({
  doan: t1,
  name: "  Trần   Văn Mới ",
  dharma: "Thiện Tâm",
  birth: "01/05/2012",
  gender: "nam",
  squad: "",
  role: "",
  joined: "01/01/2020",
  vow: "",
  guardian: "Trần Văn Cha",
  phone: "0901 234 567",
  ...o,
});
const rowsNamed = async (name: string) =>
  (await owner.query(`select * from member where full_name = $1`, [name])).rows;

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  t1 = await seedTroop(owner, A, { name: "Thiếu Nam", branch: "thieu", gender: "nam" });
  t2 = await seedTroop(owner, A, { name: "Thiếu Chung", branch: "thieu", gender: "chung" });
  tDong = await seedTroop(owner, A, { name: "Oanh Vũ", branch: "dong", gender: "chung" });
  sDoi = await seedSquad(owner, A, t2, "Sen", "doi");
  sChung = await seedSquad(owner, A, t2, "Mai", "chung");
  sDan = await seedSquad(owner, A, tDong, "Bồ Câu", "dan");
  await seedLeader(owner, A, SECRETARY, { positions: ["secretary"] });
  const chief = await seedLeader(owner, A, CHIEF);
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, chief, t1],
  );
  const chief2 = await seedLeader(owner, A, OTHER_CHIEF);
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, chief2, t2],
  );
  const temp = await seedLeader(owner, A, TEMP);
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
    [A, temp, t1],
  );
  await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, B, SECRETARY, { positions: ["secretary"] });
  const tb = await seedTroop(owner, B, { name: "Đoàn B" });
  ids.inB = await seedDoanSinh(owner, B, tb, { name: "Người B" });
  ids.an = await seedDoanSinh(owner, A, t1, { name: "Nguyễn Văn An" });
  ids.lan = await seedDoanSinh(owner, A, t2, { name: "Lê Lan", gender: "nu" });
  for (const e of [SECRETARY, CHIEF, TEMP, OTHER_CHIEF, PLAIN]) cookie[e] = await login(e);
});

describe("add (T4)", () => {
  it("L6, E9: a manager adds; name tidied, smallest bậc of the ngành, shows on list and detail", async () => {
    const res = await post(u("/doan-sinh/them"), cookie[SECRETARY] as string, valid());
    expect(res.status).toBe(303);
    const [row] = await rowsNamed("Trần Văn Mới");
    expect(row.current_level).toBe("huong_thien");
    expect(row.kind).toBe("doan_sinh");
    expect(row.status).toBe("active");
    expect(row.guardian_phone).toBe("0901 234 567");
    const detail = await (await get(res.headers.get("location") ?? "", cookie[PLAIN])).text();
    expect(detail).toContain("Trần Văn Mới");
    expect(detail).toContain("Thiện Tâm");
    expect(await (await get(u("/doan-sinh"), cookie[PLAIN])).text()).toContain("Trần Văn Mới");
    // The smallest bậc of the other ngành too.
    await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ doan: tDong, name: "Bé Đồng", birth: "2018-01-01" }),
    );
    expect((await rowsNamed("Bé Đồng"))[0].current_level).toBe("mo_mat");
  });

  it("the form: a picker when there are several Đoàn, straight to the form for one", async () => {
    const picker = await (await get(u("/doan-sinh/them"), cookie[SECRETARY])).text();
    expect(picker).toContain("Thêm vào Đoàn nào?");
    expect(picker).toContain("Thiếu Nam");
    const form = await (await get(u(`/doan-sinh/them?doan=${t2}`), cookie[SECRETARY])).text();
    expect(form).toContain('placeholder="dd/mm/yyyy"');
    expect(form).toContain("Đội Sen");
    expect(form).toContain("Chúng Mai");
    expect(form).not.toContain("Bồ Câu");
    await owner.query(`delete from member where kind = 'doan_sinh'`);
    await owner.query(`delete from troop where id in ($1, $2)`, [t2, tDong]);
    expect(await (await get(u("/doan-sinh/them"), cookie[SECRETARY])).text()).toContain(
      'name="name"',
    );
  });

  it("E1: a missing required field is named and nothing is saved", async () => {
    const res = await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ name: "", birth: "", gender: "" }),
    );
    expect(res.status).toBe(422);
    const html = await res.text();
    for (const m of ["Hãy nhập họ và tên", "Hãy chọn ngày sinh", "Hãy chọn giới tính"])
      expect(html).toContain(m);
    expect(await rowsNamed("")).toHaveLength(0);
    expect(html).toContain('value="Thiện Tâm"'); // what was typed is kept
  });

  it("E2, E3: future dates, a vow before joining, joining before birth are refused", async () => {
    const tryIt = async (o: Form, msg: RegExp) => {
      const res = await post(
        u("/doan-sinh/them"),
        cookie[SECRETARY] as string,
        valid({ name: "Thử Ngày", ...o }),
      );
      expect(res.status).toBe(422);
      expect(await res.text()).toMatch(msg);
      expect(await rowsNamed("Thử Ngày")).toHaveLength(0);
    };
    await tryIt({ birth: "2999-01-01" }, /không thể ở tương lai/);
    await tryIt({ joined: "2999-01-01" }, /không thể ở tương lai/);
    await tryIt({ joined: "2020-05-01", vow: "2020-04-01" }, /trước ngày gia nhập/);
    await tryIt({ joined: "2010-01-01" }, /trước ngày sinh/);
    await tryIt({ birth: "30/02/2019" }, /dd\/mm\/yyyy/);
    await tryIt({ birth: "2019" }, /dd\/mm\/yyyy/);
    await tryIt({ phone: "abc" }, /chữ số/);
  });

  it("E7, E8: warnings do not block; the detail page shows them", async () => {
    const res = await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ name: "Nữ ở Nam", gender: "nu", birth: "2000-01-01" }),
    );
    expect(res.status).toBe(303);
    const html = await (await get(res.headers.get("location") ?? "", cookie[PLAIN])).text();
    expect(html).toContain("Là nữ nhưng ở Đoàn Nam");
    expect(html).toContain("ngoài độ tuổi");
  });

  it("E10: Đội only for nam, Chúng only for nữ, Đàn for anyone; the group must be the Đoàn's own", async () => {
    const add = (o: Form) =>
      post(u("/doan-sinh/them"), cookie[SECRETARY] as string, valid({ doan: t2, ...o }));
    const girl = await add({ name: "Bé Gái", gender: "nu", squad: sDoi });
    expect(girl.status).toBe(422);
    expect(await girl.text()).toContain("Đội chỉ dành cho nam");
    const boy = await add({ name: "Bé Trai", gender: "nam", squad: sChung });
    expect(await boy.text()).toContain("Chúng chỉ dành cho nữ");
    expect((await add({ name: "Bé Gái 2", gender: "nu", squad: sChung })).status).toBe(303);
    expect((await add({ name: "Bé Trai 2", gender: "nam", squad: sDoi })).status).toBe(303);
    for (const gender of ["nam", "nu"])
      expect(
        (
          await add({
            doan: tDong,
            name: `Đàn ${gender}`,
            gender,
            squad: sDan,
            birth: "2018-01-01",
          })
        ).status,
      ).toBe(303);
    const wrongTroop = await add({ name: "Sai Đoàn", squad: sDan });
    expect(wrongTroop.status).toBe(422);
    expect(await rowsNamed("Sai Đoàn")).toHaveLength(0);
  });

  it("E13: a second trưởng of a group is refused naming the holder; phó are unlimited", async () => {
    const add = (name: string, role: string) =>
      post(
        u("/doan-sinh/them"),
        cookie[SECRETARY] as string,
        valid({ doan: t2, name, squad: sDoi, role }),
      );
    expect((await add("Đội Trưởng", "leader")).status).toBe(303);
    const second = await add("Muốn Làm Trưởng", "leader");
    expect(second.status).toBe(422);
    expect(await second.text()).toContain("đã có trưởng: Đội Trưởng");
    for (const n of ["Phó 1", "Phó 2", "Phó 3"])
      expect((await add(n, "assistant")).status).toBe(303);
    const noGroup = await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ name: "Vai Trò Mồ Côi", role: "leader" }),
    );
    expect(noGroup.status).toBe(422);
  });

  it("A3: Đoàn leader/giao tạm adds to their own Đoàn only; another Đoàn, plain leaders and revoked giao tạm are refused (403)", async () => {
    // Plain leader (no troop) sees no add button and cannot open or post /doan-sinh/them.
    expect(await (await get(u("/doan-sinh"), cookie[PLAIN])).text()).not.toContain(
      "/doan-sinh/them",
    );
    expect((await get(u("/doan-sinh/them"), cookie[PLAIN])).status).toBe(403);
    expect(
      (await post(u("/doan-sinh/them"), cookie[PLAIN] as string, valid({ name: "Từ PLAIN" })))
        .status,
    ).toBe(403);
    expect(await rowsNamed("Từ PLAIN")).toHaveLength(0);

    // CHIEF & TEMP (in charge of t1 only) see the add button and can add to t1, but get 403 for t2.
    for (const who of [CHIEF, TEMP]) {
      expect(await (await get(u("/doan-sinh"), cookie[who])).text(), who).toContain(
        "/doan-sinh/them",
      );
      expect((await get(u(`/doan-sinh/them?doan=${t2}`), cookie[who])).status, who).toBe(403);
      expect(
        (
          await post(
            u("/doan-sinh/them"),
            cookie[who] as string,
            valid({ doan: t2, name: `Sai Đoàn ${who}` }),
          )
        ).status,
        who,
      ).toBe(403);
      expect(await rowsNamed(`Sai Đoàn ${who}`)).toHaveLength(0);

      expect((await get(u("/doan-sinh/them"), cookie[who])).status, who).toBe(200);
      expect(
        (
          await post(
            u("/doan-sinh/them"),
            cookie[who] as string,
            valid({ doan: t1, name: `Đúng Đoàn ${who}` }),
          )
        ).status,
        who,
      ).toBe(303);
      expect(await rowsNamed(`Đúng Đoàn ${who}`)).toHaveLength(1);
    }

    // Revoking giao tạm immediately removes add rights.
    await owner.query(`delete from troop_assignment`);
    expect((await get(u("/doan-sinh/them"), cookie[TEMP])).status).toBe(403);
    expect(
      (await post(u("/doan-sinh/them"), cookie[TEMP] as string, valid({ name: "Hết giao tạm" })))
        .status,
    ).toBe(403);
    expect(await rowsNamed("Hết giao tạm")).toHaveLength(0);
  });

  it("A2: a Đoàn or squad of unit B under A's URL is like a missing one; nothing is created", async () => {
    const tb = (await owner.query(`select id from troop where unit_id = $1`, [B])).rows[0].id;
    const res = await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ doan: tb, name: "Vào B" }),
    );
    expect(res.status).toBe(404);
    expect(await rowsNamed("Vào B")).toHaveLength(0);
    const sb = await seedSquad(owner, B, tb, "Đội B");
    const viaGroup = await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ name: "Qua Đội B", squad: sb }),
    );
    expect(viaGroup.status).toBe(422);
    expect(await rowsNamed("Qua Đội B")).toHaveLength(0);
  });
});

describe("dates are typed and shown as dd/mm/yyyy", () => {
  it("accepts d/m/yyyy, stores the date, shows it back as dd/mm/yyyy; joining defaults to today", async () => {
    const res = await post(
      u("/doan-sinh/them"),
      cookie[SECRETARY] as string,
      valid({ name: "Ngày Ta", birth: "5/8/2012", joined: "15-08-2020" }),
    );
    expect(res.status).toBe(303);
    const [row] = await rowsNamed("Ngày Ta");
    expect(String(row.birth_date.toISOString?.().slice(0, 10) ?? row.birth_date)).toBe(
      "2012-08-05",
    );
    const form = await (await get(u(`/doan-sinh/them?doan=${t1}`), cookie[SECRETARY])).text();
    expect(form).toContain('placeholder="dd/mm/yyyy"');
    expect(form).toContain("data-pick"); // calendar button, shown by script
    expect(form).toContain('type="date"'); // the hidden native picker that fills the text field
    const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }).format(
      new Date(),
    );
    expect(form).toContain(`value="${today}"`);
  });
});

describe("edit (T5)", () => {
  const edit = (id: number, who: string, o: Form = {}) =>
    post(u(`/doan-sinh/${id}/sua`), cookie[who] as string, {
      name: "Nguyễn Văn An",
      dharma: "",
      birth: "2012-05-01",
      gender: "nam",
      squad: "",
      role: "",
      joined: "",
      vow: "",
      guardian: "",
      phone: "",
      level: "huong_thien",
      ...o,
    });
  const state = async (id: number) =>
    (await owner.query(`select * from member where id = $1`, [id])).rows[0];

  it("E9, E4: a manager edits; the form shows the stored dates; the detail shows the change", async () => {
    await owner.query(
      `update member set birth_date = '2012-05-01', joined_on = '2020-01-02' where id = $1`,
      [ids.an],
    );
    const form = await (await get(u(`/doan-sinh/${ids.an}/sua`), cookie[SECRETARY])).text();
    expect(form).toContain('value="01/05/2012"');
    expect(form).toContain('value="02/01/2020"');
    expect(form).not.toContain(`name="doan" value="${t2}`);
    const res = await edit(ids.an, SECRETARY, {
      name: "Nguyễn An Khang",
      joined: "2020-01-02",
      level: "so_thien",
    });
    expect(res.status).toBe(303);
    const page = await (await get(u(`/doan-sinh/${ids.an}`), cookie[PLAIN])).text();
    expect(page).toContain("Nguyễn An Khang");
    expect(page).toContain("Sơ Thiện");
    expect(page).toContain("02/01/2020");
  });

  it("the Đoàn cannot be changed by editing", async () => {
    await edit(ids.an, SECRETARY, { doan: t2 });
    expect((await state(ids.an)).troop_id).toBe(t1);
  });

  it("E1–E3 apply to edits too, and nothing changes", async () => {
    const res = await edit(ids.an, SECRETARY, { name: "", birth: "2999-01-01" });
    expect(res.status).toBe(422);
    expect((await state(ids.an)).full_name).toBe("Nguyễn Văn An");
  });

  it("A6: in charge of the Đoàn (position or giao tạm) edits its members, not another Đoàn's", async () => {
    for (const who of [CHIEF, TEMP]) {
      expect((await get(u(`/doan-sinh/${ids.an}/sua`), cookie[who])).status, who).toBe(200);
      expect((await edit(ids.an, who, { dharma: `bởi ${who}` })).status, who).toBe(303);
      expect((await state(ids.an)).dharma_name).toBe(`bởi ${who}`);
      expect((await get(u(`/doan-sinh/${ids.lan}/sua`), cookie[who])).status, who).toBe(403);
      expect((await edit(ids.lan, who, { name: "Hack", gender: "nu" })).status, who).toBe(403);
      expect((await state(ids.lan)).full_name).toBe("Lê Lan");
    }
    for (const who of [PLAIN, OTHER_CHIEF]) {
      expect((await get(u(`/doan-sinh/${ids.an}/sua`), cookie[who])).status, who).toBe(403);
      expect((await edit(ids.an, who, { name: "Hack" })).status, who).toBe(403);
    }
    expect((await state(ids.an)).full_name).toBe("Nguyễn Văn An");
  });

  it("A7: when the position or giao tạm ends, the right ends with the next request", async () => {
    expect((await edit(ids.an, CHIEF)).status).toBe(303);
    await owner.query(`delete from "position" where troop_id = $1`, [t1]);
    expect((await edit(ids.an, CHIEF, { name: "Sau Khi Gỡ" })).status).toBe(403);
    await owner.query(`delete from troop_assignment where troop_id = $1`, [t1]);
    expect((await edit(ids.an, TEMP, { name: "Sau Khi Gỡ" })).status).toBe(403);
    expect((await state(ids.an)).full_name).toBe("Nguyễn Văn An");
  });

  it("A2: B's Đoàn sinh under A's URL is missing, also for a leader of both; a Huynh trưởng id too", async () => {
    const lead = (
      await owner.query(
        `select id from member where kind = 'huynh_truong' and unit_id = $1 limit 1`,
        [A],
      )
    ).rows[0].id;
    for (const id of [ids.inB, lead, "00000000-0000-4000-8000-000000000000", "x"]) {
      expect((await get(u(`/doan-sinh/${id}/sua`), cookie[SECRETARY])).status, id).toBe(404);
      expect((await edit(id, SECRETARY, { name: "Hack" })).status, id).toBe(404);
    }
    expect((await state(ids.inB)).full_name).toBe("Người B");
  });

  it("E12: moving to another group drops the old role", async () => {
    const lead = await seedDoanSinh(owner, A, t2, {
      name: "Đang Trưởng",
      squadId: sDoi,
      squadRole: "leader",
    });
    const other = await seedSquad(owner, A, t2, "Cúc", "doi");
    const body = {
      name: "Đang Trưởng",
      gender: "nam",
      birth: "2012-05-01",
      squad: other,
      role: "leader",
      level: "huong_thien",
    };
    expect((await edit(lead, SECRETARY, body)).status).toBe(303);
    const row = await state(lead);
    expect(row.squad_id).toBe(other);
    expect(row.squad_role).toBeNull();
    // A role picked afresh together with the new group is kept.
    const third = await seedSquad(owner, A, t2, "Lan", "doi");
    expect((await edit(lead, SECRETARY, { ...body, squad: third, role: "assistant" })).status).toBe(
      303,
    );
    expect((await state(lead)).squad_role).toBe("assistant");
    // Same group: the role is kept and can change.
    expect((await edit(lead, SECRETARY, { ...body, squad: third, role: "leader" })).status).toBe(
      303,
    );
    expect((await state(lead)).squad_role).toBe("leader");
  });

  it("E13: making someone trưởng of a group that has one is refused; editing the holder is fine", async () => {
    const holder = await seedDoanSinh(owner, A, t2, {
      name: "Trưởng Cũ",
      squadId: sDoi,
      squadRole: "leader",
    });
    const wannabe = await seedDoanSinh(owner, A, t2, { name: "Muốn Trưởng", squadId: sDoi });
    const res = await edit(wannabe, SECRETARY, {
      name: "Muốn Trưởng",
      squad: sDoi,
      role: "leader",
    });
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("đã có trưởng: Trưởng Cũ");
    expect(
      (
        await edit(holder, SECRETARY, {
          name: "Trưởng Cũ",
          squad: sDoi,
          role: "leader",
          dharma: "mới",
        })
      ).status,
    ).toBe(303);
  });

  it("E11: changing gender while in an Đội asks first; confirmed → Chưa xếp, role gone", async () => {
    const boy = await seedDoanSinh(owner, A, t2, {
      name: "Bé Đội",
      squadId: sDoi,
      squadRole: "assistant",
    });
    const body = {
      name: "Bé Đội",
      gender: "nu",
      birth: "2012-05-01",
      squad: sDoi,
      role: "assistant",
      level: "huong_thien",
    };
    const ask = await edit(boy, SECRETARY, body);
    expect(ask.status).toBe(200);
    const html = await ask.text();
    expect(html).toContain("Chưa xếp");
    expect(html).toContain("Vẫn lưu");
    expect((await state(boy)).gender).toBe("nam");
    expect((await edit(boy, SECRETARY, { ...body, "xac-nhan": "1" })).status).toBe(303);
    const row = await state(boy);
    expect([row.gender, row.squad_id, row.squad_role]).toEqual(["nu", null, null]);
  });

  it("E11: a Đàn keeps its member when gender changes, and a member with no group is not asked", async () => {
    const d = await seedDoanSinh(owner, A, tDong, {
      name: "Bé Đàn",
      squadId: sDan,
      birth: "2018-01-01",
    });
    expect(
      (await edit(d, SECRETARY, { name: "Bé Đàn", birth: "2018-01-01", squad: sDan, gender: "nu" }))
        .status,
    ).toBe(303);
    expect((await state(d)).squad_id).toBe(sDan);
    expect((await edit(ids.an, SECRETARY, { gender: "nu" })).status).toBe(303);
  });
});

describe("every POST route as a view-only leader (A3)", () => {
  it("is refused (403), or changes nothing for the person's own affairs", async () => {
    const lead = (
      await owner.query(
        `select id from member where kind = 'huynh_truong' and unit_id = $1 and full_name = $2`,
        [A, SECRETARY],
      )
    ).rows[0].id;
    const sub: Record<string, string> = { unit: String(A), action: "duyet" };
    const routes = [
      ...new Set(app.routes.filter((r) => r.method === "POST").map((r) => r.path)),
    ].filter((p) => p.startsWith("/don-vi/:unit"));
    expect(routes.length).toBeGreaterThan(15);
    const before = (await owner.query(`select count(*) from member`)).rows[0].count;
    const beforeTroops = (await owner.query(`select count(*) from troop`)).rows[0].count;
    // Anyone may leave a unit; every Huynh trưởng may save sĩ số gia đình (spec 007, PO) and create,
    // edit and record hoạt động (spec 012, PO); only deleting one is for managers. Every Huynh trưởng
    // makes a folder and uploads in Tệp (spec 013, AC 8, 10).
    const allowed = new Set([
      "/don-vi/:unit/roi",
      "/don-vi/:unit/si-so/ghi",
      "/don-vi/:unit/hoat-dong/them",
      "/don-vi/:unit/hoat-dong/:id/sua",
      "/don-vi/:unit/hoat-dong/:id/diem-danh",
      "/don-vi/:unit/tep/:folderId/thu-muc",
      "/don-vi/:unit/tep/:folderId/bat-dau",
      "/don-vi/:unit/tep/:folderId/xong",
      // Rename and delete are refused per folder or file (spec 013, AC 19: test/drive-manage.test.ts);
      // this loop sends no real id, so they answer 404 here.
      "/don-vi/:unit/tep/:folderId/doi-ten",
      "/don-vi/:unit/tep/:folderId/xoa",
      "/don-vi/:unit/tep/file/:id/doi-ten",
      "/don-vi/:unit/tep/file/:id/xoa",
      "/don-vi/:unit/tep/file/:id/go",
    ]);
    for (const route of routes) {
      if (allowed.has(route)) continue;
      const kind = route.includes("/doan-sinh/")
        ? ids.an
        : route.includes("/huynh-truong/")
          ? lead
          : route.includes("/nhom/")
            ? sDoi
            : route.includes("/doan/")
              ? t1
              : MISSING_ID;
      const path = route
        .replace(":unit", sub.unit as string)
        .replace(/:action\{[^}]*\}/, "duyet")
        .replace(":id", String(kind));
      const res = await post(path, cookie[PLAIN] as string, valid({ name: "Hack", gender: "nam" }));
      expect(res.status, path).toBe(403);
    }
    expect((await owner.query(`select count(*) from member`)).rows[0].count).toBe(before);
    expect((await owner.query(`select count(*) from troop`)).rows[0].count).toBe(beforeTroops);
    expect(
      (await owner.query(`select full_name from member where id = $1`, [ids.an])).rows[0].full_name,
    ).toBe("Nguyễn Văn An");
  });
});
