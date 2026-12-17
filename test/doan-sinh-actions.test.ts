import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";

// Dates as the `YYYY-MM-DD` the app stores, not JS Dates (this test file's own client).
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

// Spec 001 T6 (tu học), T7 (status, delete), T8 (chuyển Đoàn). Fake names only.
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
const get = (path: string, who: string) => call(path, { headers: { cookie: cookie[who] ?? "" } });
const post = (path: string, who: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie: cookie[who] ?? "", "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
    redirect: "manual",
  });

const SECRETARY = "secretary@example.com"; // also a secretary of unit B
const CHIEF = "chief@example.com"; // Đoàn trưởng of t1
const TEMP = "temp@example.com"; // giao tạm for t1
const OTHER_CHIEF = "chief2@example.com"; // Đoàn trưởng of t2
const PLAIN = "plain@example.com";
const HEAD = "head@example.com"; // Gia trưởng
const LDT = "ldt@example.com"; // Liên Đoàn trưởng
const LDP = "ldp@example.com"; // Liên Đoàn phó
const TREASURER = "treasurer@example.com";
const ADMIN = "admin@example.com";
let A: number;
let B: number;
let t1: number; // Thiếu Nam
let t2: number; // Thiếu Chung
let tNu: number; // Thiếu Nữ
let tDong: number; // Oanh Vũ Chung
let tThanh: number; // Thanh Nam
let tB: number;
let sDoi: number;
let sChung: number;
let sSen: number; // an Đội in t1
const ids = {} as { an: number; lan: number; inB: number; leader: number };
const cookie: Record<string, string> = {};
const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;
const row = async (id: number) =>
  (await owner.query(`select * from member where id = $1`, [id])).rows[0];

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  t1 = await seedTroop(owner, A, { name: "Thiếu Nam", branch: "thieu", gender: "nam" });
  t2 = await seedTroop(owner, A, { name: "Thiếu Chung", branch: "thieu", gender: "chung" });
  tNu = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
  tDong = await seedTroop(owner, A, { name: "Oanh Vũ", branch: "dong", gender: "chung" });
  tThanh = await seedTroop(owner, A, { name: "Thanh Nam", branch: "thanh", gender: "nam" });
  sDoi = await seedSquad(owner, A, t2, "Tùng", "doi");
  sChung = await seedSquad(owner, A, t2, "Mai", "chung");
  sSen = await seedSquad(owner, A, t1, "Sen", "doi");
  await seedLeader(owner, A, SECRETARY, { positions: ["secretary"] });
  await seedLeader(owner, A, HEAD, { positions: ["unit_head"] });
  await seedLeader(owner, A, LDT, { positions: ["head_leader"] });
  await seedLeader(owner, A, LDP, { positions: ["deputy_head_leader"] });
  await seedLeader(owner, A, TREASURER, { positions: ["treasurer"] });
  await seedLeader(owner, A, ADMIN, { admin: true });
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
  ids.leader = await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, B, SECRETARY, { positions: ["secretary"] });
  tB = await seedTroop(owner, B, { name: "Đoàn B", gender: "nam" });
  ids.inB = await seedDoanSinh(owner, B, tB, { name: "Người B" });
  ids.an = await seedDoanSinh(owner, A, t1, {
    name: "Nguyễn Văn An",
    birth: "2012-08-15",
    squadId: sSen,
    squadRole: "leader",
  });
  ids.lan = await seedDoanSinh(owner, A, t2, { name: "Lê Lan", gender: "nu" });
  for (const e of [SECRETARY, CHIEF, TEMP, OTHER_CHIEF, PLAIN, HEAD, LDT, LDP, TREASURER, ADMIN])
    cookie[e] = await login(e);
});

// ---- T6 ----

/** Every field of the tu học page, empty, with some filled in. */
const tuHoc = (o: Record<string, string> = {}) => {
  const f: Record<string, string> = {};
  for (const l of [
    "mo_mat",
    "canh_mem",
    "chan_cung",
    "tung_bay",
    "huong_thien",
    "so_thien",
    "trung_thien",
    "chanh_thien",
    "hoa",
    "minh",
    "kien",
    "truc",
  ]) {
    f[`${l}_on`] = "";
    f[`${l}_exam`] = "";
    f[`${l}_dec`] = "";
  }
  for (const k of ["tuyet_son", "anoma_ni_lien", "tu_dat_da_ty_xa_khu"]) {
    f[`${k}_on`] = "";
    f[`${k}_dec`] = "";
  }
  return { ...f, ...o };
};

describe("quá trình tu học (T6)", () => {
  it("L1, L2: one page with the 12 bậc and 3 camps, the member's ngành first", async () => {
    const res = await get(u(`/doan-sinh/${ids.an}/tu-hoc`), CHIEF);
    expect(res.status).toBe(200);
    const page = await res.text();
    for (const label of ["Mở Mắt", "Tung Bay", "Hướng Thiện", "Chánh Thiện", "Hòa", "Trực"])
      expect(page).toContain(label);
    for (const camp of ["Tuyết Sơn", "Anoma – Ni Liên", "Tu Đạt Đa – Tỳ Xá Khư"])
      expect(page).toContain(camp);
    expect(page.indexOf("Tu học ngành Thiếu")).toBeLessThan(page.indexOf("Tu học ngành Đồng"));
    expect(page.indexOf("Tu học ngành Đồng")).toBeLessThan(page.indexOf("Tu học ngành Thanh"));
  });

  it("L5: saving records, overwrites, and an emptied field removes; one place per bậc and camp", async () => {
    let res = await post(
      u(`/doan-sinh/${ids.an}/tu-hoc`),
      CHIEF,
      tuHoc({
        mo_mat_on: "01/09/2018",
        mo_mat_exam: "2019-06-01",
        mo_mat_dec: "12/QĐ-2018",
        tuyet_son_on: "10/07/2021",
        tuyet_son_dec: "5/QĐ",
      }),
    );
    // A new exam date of Mở Mắt proposes Cánh Mềm (spec rule); the person may keep the bậc.
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Đổi bậc đang học thành Cánh Mềm?");
    let r = await row(ids.an);
    expect(r.lv_mo_mat_on).toBe("2018-09-01");
    expect(r.lv_mo_mat_exam_on).toBe("2019-06-01");
    expect(r.camp_tuyet_son_on).toBe("2021-07-10");
    expect(r.lv_mo_mat_decision_no).toBe("12/QĐ-2018");
    expect(r.camp_tuyet_son_decision_no).toBe("5/QĐ");
    const page = await (await get(u(`/doan-sinh/${ids.an}/tu-hoc`), CHIEF)).text();
    expect(page).toContain('value="01/09/2018"');
    expect(page).toContain('value="10/07/2021"');
    const detail = await (await get(u(`/doan-sinh/${ids.an}`), PLAIN)).text();
    expect(detail).toContain("trúng cách 01/06/2019");
    expect(detail).toContain("Trại Tuyết Sơn");

    res = await post(
      u(`/doan-sinh/${ids.an}/tu-hoc`),
      CHIEF,
      tuHoc({ mo_mat_on: "02/09/2018", tuyet_son_on: "05/06/2022" }),
    );
    expect(res.status).toBe(200); // saved, with a proposal (Mở Mắt is now the latest bậc)
    r = await row(ids.an);
    expect(r.lv_mo_mat_on).toBe("2018-09-02");
    expect(r.lv_mo_mat_exam_on).toBeNull();
    expect(r.camp_tuyet_son_on).toBe("2022-06-05");
    expect(r.camp_tuyet_son_decision_no).toBeNull();

    expect((await post(u(`/doan-sinh/${ids.an}/tu-hoc`), CHIEF, tuHoc())).status).toBe(303);
    r = await row(ids.an);
    expect(r.lv_mo_mat_on).toBeNull();
    expect(r.camp_tuyet_son_on).toBeNull();
  });

  it("E2, E3, E4: bad, future, out-of-order dates and years are refused; nothing saved", async () => {
    const bads: Record<string, string>[] = [
      { mo_mat_on: "31/02/2019" },
      { mo_mat_on: "01/01/2099" },
      { mo_mat_on: "01/01/2011" }, // before the birth date
      { mo_mat_exam: "01/01/2020" }, // exam without its ngày lên bậc
      { mo_mat_on: "01/05/2021", mo_mat_exam: "30/04/2021" },
      { tuyet_son_on: "01/01/2099" },
      { tuyet_son_on: "14/08/2012" }, // before the birth date
      { tuyet_son_on: "2021" }, // a camp takes a full date now (S2b)
      { tuyet_son_dec: "5/QĐ" }, // a number without its date
      { mo_mat_dec: "1/QĐ" },
      { mo_mat_on: "01/09/2018", mo_mat_dec: "x".repeat(61) },
    ];
    for (const bad of bads) {
      const res = await post(
        u(`/doan-sinh/${ids.an}/tu-hoc`),
        CHIEF,
        tuHoc({ hoa_on: "01/01/2025", ...bad }),
      );
      expect(res.status, JSON.stringify(bad)).toBe(422);
      expect(await res.text()).toContain("Chưa lưu được");
    }
    // A camp on the birth date saves.
    expect(
      (await post(u(`/doan-sinh/${ids.an}/tu-hoc`), CHIEF, tuHoc({ tuyet_son_on: "15/08/2012" })))
        .status,
    ).toBe(303);
    const r = await row(ids.an);
    expect(r.lv_hoa_on).toBeNull();
    expect(r.camp_tuyet_son_on).toBe("2012-08-15");
  });

  it("L4: a new ngày lên bậc or exam date proposes; nothing changes until confirmed", async () => {
    let res = await post(
      u(`/doan-sinh/${ids.an}/tu-hoc`),
      CHIEF,
      tuHoc({ huong_thien_on: "15/08/2023", so_thien_on: "15/08/2023" }),
    );
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(page).toContain("Đổi bậc đang học thành Sơ Thiện?"); // same date → later bậc (E5)
    expect(page).toContain("Giữ Hướng Thiện");
    let r = await row(ids.an);
    expect(r.lv_so_thien_on).toBe("2023-08-15"); // the tu học is saved
    expect(r.current_level).toBe("huong_thien"); // the bậc is not
    res = await post(u(`/doan-sinh/${ids.an}/bac-dang-hoc`), CHIEF, { level: "so_thien" });
    expect(res.status).toBe(303);
    expect((await row(ids.an)).current_level).toBe("so_thien");

    // A new exam date proposes the next bậc.
    res = await post(
      u(`/doan-sinh/${ids.an}/tu-hoc`),
      CHIEF,
      tuHoc({
        huong_thien_on: "15/08/2023",
        so_thien_on: "15/08/2023",
        so_thien_exam: "01/06/2024",
      }),
    );
    expect(await res.text()).toContain("Đổi bậc đang học thành Trung Thiện?");
    r = await row(ids.an);
    expect(r.current_level).toBe("so_thien");
    // A made-up level is ignored.
    await post(u(`/doan-sinh/${ids.an}/bac-dang-hoc`), CHIEF, { level: "xyz" });
    expect((await row(ids.an)).current_level).toBe("so_thien");
  });

  it("A6, A7: own Đoàn only, also via giao tạm; the right ends when it is removed", async () => {
    expect((await get(u(`/doan-sinh/${ids.an}/tu-hoc`), TEMP)).status).toBe(200);
    for (const who of [OTHER_CHIEF, PLAIN]) {
      expect((await get(u(`/doan-sinh/${ids.an}/tu-hoc`), who)).status, who).toBe(403);
      for (const path of ["tu-hoc", "bac-dang-hoc"]) {
        const res = await post(
          u(`/doan-sinh/${ids.an}/${path}`),
          who,
          tuHoc({ mo_mat_on: "01/01/2020", level: "truc" }),
        );
        expect(res.status, `${who} ${path}`).toBe(403);
      }
    }
    expect((await row(ids.an)).lv_mo_mat_on).toBeNull();
    expect((await row(ids.an)).current_level).toBe("huong_thien");
    await owner.query(`delete from troop_assignment`);
    expect(
      (await post(u(`/doan-sinh/${ids.an}/tu-hoc`), TEMP, tuHoc({ mo_mat_on: "01/01/2020" })))
        .status,
    ).toBe(403);
    // The detail page shows "Sửa" for tu học only to those who may edit.
    expect(await (await get(u(`/doan-sinh/${ids.an}`), CHIEF)).text()).toContain("/tu-hoc");
    expect(await (await get(u(`/doan-sinh/${ids.an}`), PLAIN)).text()).not.toContain("/tu-hoc");
  });
});

// ---- T7 ----

describe("status and delete (T7)", () => {
  it("S1: Đã nghỉ / Đã chuyển đi leave the active list, stay in the other, come back; role dropped", async () => {
    let res = await post(u(`/doan-sinh/${ids.an}/trang-thai`), CHIEF, { "trang-thai": "nghi" });
    expect(res.status).toBe(303);
    let r = await row(ids.an);
    expect(r.status).toBe("inactive");
    expect(r.squad_id).toBe(sSen); // the group is kept
    expect(r.squad_role).toBeNull(); // the role is not (PO, 08/12/2026)
    expect(await (await get(u("/doan-sinh"), PLAIN)).text()).not.toContain("Nguyễn Văn An");
    const resting = await (await get(u("/doan-sinh?trang-thai=da-nghi"), PLAIN)).text();
    expect(resting).toContain("Nguyễn Văn An");
    expect(resting).toContain("Đã nghỉ");
    expect(await (await get(u(`/doan-sinh/${ids.an}`), CHIEF)).text()).toContain(
      "Đưa lại sinh hoạt",
    );

    await post(u(`/doan-sinh/${ids.an}/trang-thai`), CHIEF, { "trang-thai": "chuyen-di" });
    expect((await row(ids.an)).status).toBe("transferred");
    res = await post(u(`/doan-sinh/${ids.an}/trang-thai`), CHIEF, { "trang-thai": "sinh-hoat" });
    expect(res.status).toBe(303);
    r = await row(ids.an);
    expect(r.status).toBe("active");
    expect(r.squad_role).toBeNull(); // not given back by itself
    expect(await (await get(u("/doan-sinh"), PLAIN)).text()).toContain("Nguyễn Văn An");
    // An unknown status changes nothing.
    await post(u(`/doan-sinh/${ids.an}/trang-thai`), CHIEF, { "trang-thai": "xyz" });
    expect((await row(ids.an)).status).toBe("active");
  });

  it("A6, A7: status by whoever may edit that Đoàn sinh; others refused, buttons hidden", async () => {
    for (const who of [OTHER_CHIEF, PLAIN]) {
      const res = await post(u(`/doan-sinh/${ids.an}/trang-thai`), who, { "trang-thai": "nghi" });
      expect(res.status, who).toBe(403);
      expect(await (await get(u(`/doan-sinh/${ids.an}`), who)).text()).not.toContain(
        "Đánh dấu đã nghỉ",
      );
    }
    expect((await row(ids.an)).status).toBe("active");
    expect(await (await get(u(`/doan-sinh/${ids.an}`), TEMP)).text()).toContain("Đánh dấu đã nghỉ");
    await owner.query(`delete from troop_assignment`);
    expect(
      (await post(u(`/doan-sinh/${ids.an}/trang-thai`), TEMP, { "trang-thai": "nghi" })).status,
    ).toBe(403);
  });

  it("S2, A3: delete for good after a second page, managers and own Đoàn leaders; others refused; nothing of the person left", async () => {
    for (const who of [OTHER_CHIEF, PLAIN]) {
      expect((await get(u(`/doan-sinh/${ids.an}/xoa`), who)).status, who).toBe(403);
      expect((await post(u(`/doan-sinh/${ids.an}/xoa`), who)).status, who).toBe(403);
      expect(await (await get(u(`/doan-sinh/${ids.an}`), who)).text()).not.toContain("/xoa");
    }
    // Own Đoàn trưởng and giao tạm can open the delete confirmation page; revoking giao tạm removes the right.
    for (const who of [CHIEF, TEMP]) {
      expect(await (await get(u(`/doan-sinh/${ids.an}`), who)).text(), who).toContain("/xoa");
      expect((await get(u(`/doan-sinh/${ids.an}/xoa`), who)).status, who).toBe(200);
    }
    await owner.query(`delete from troop_assignment`);
    expect((await get(u(`/doan-sinh/${ids.an}/xoa`), TEMP)).status).toBe(403);
    expect((await post(u(`/doan-sinh/${ids.an}/xoa`), TEMP)).status).toBe(403);

    // Own Đoàn trưởng can permanently delete a Đoàn sinh of their own Đoàn (amendment 17/12/2026).
    const ownMember = await seedDoanSinh(owner, A, t1, { name: "Nhập Nhầm Trong Đoàn" });
    expect((await get(u(`/doan-sinh/${ownMember}/xoa`), CHIEF)).status).toBe(200);
    expect((await post(u(`/doan-sinh/${ownMember}/xoa`), CHIEF)).status).toBe(303);
    expect(await row(ownMember)).toBeUndefined();

    // Manager can still delete any Đoàn sinh; nothing of the person left.
    expect(await (await get(u(`/doan-sinh/${ids.an}`), SECRETARY)).text()).toContain("/xoa");
    const confirm = await get(u(`/doan-sinh/${ids.an}/xoa`), SECRETARY);
    expect(confirm.status).toBe(200);
    expect(await confirm.text()).toContain("Xóa hẳn Đoàn sinh?");
    expect(await row(ids.an)).toBeDefined(); // the page alone deletes nothing
    await owner.query(`update member set lv_mo_mat_on = '2019-01-01' where id = $1`, [ids.an]);
    const res = await post(u(`/doan-sinh/${ids.an}/xoa`), SECRETARY);
    expect(res.status).toBe(303);
    expect(await row(ids.an)).toBeUndefined();
    expect((await get(u(`/doan-sinh/${ids.an}`), SECRETARY)).status).toBe(404);
    // No row of any table still names the person (S2, DB).
    const cols = await owner.query(
      `select table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'member_id'`,
    );
    for (const { table_name } of cols.rows)
      expect(
        (await owner.query(`select count(*) from "${table_name}" where member_id = $1`, [ids.an]))
          .rows[0].count,
        table_name,
      ).toBe("0");
  });

  it("A2: ids of unit B, or of a Huynh trưởng, are missing and nothing changes", async () => {
    for (const id of [ids.inB, ids.leader])
      for (const [path, form] of [
        ["tu-hoc", tuHoc({ mo_mat_on: "01/01/2020" })],
        ["bac-dang-hoc", { level: "truc" }],
        ["trang-thai", { "trang-thai": "nghi" }],
        ["xoa", {}],
        ["chuyen-doan", { doan: t2 }],
      ] as const) {
        expect((await post(u(`/doan-sinh/${id}/${path}`), SECRETARY, form)).status, path).toBe(404);
        expect((await get(u(`/doan-sinh/${id}/${path}`), SECRETARY)).status, path).toBe(404);
      }
    const b = await row(ids.inB);
    expect(b.status).toBe("active");
    expect(b.lv_mo_mat_on).toBeNull();
    expect(b.current_level).toBe("huong_thien");
    expect(b.troop_id).toBe(tB);
    expect((await row(ids.leader)).status).toBe("active");
  });
});

// ---- T8 ----

describe("chuyển Đoàn (T8)", () => {
  it("A4: Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên only; others refused", async () => {
    for (const who of [LDP, TREASURER, CHIEF, OTHER_CHIEF, TEMP, PLAIN]) {
      expect((await get(u(`/doan-sinh/${ids.an}/chuyen-doan`), who)).status, who).toBe(403);
      expect(
        (await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), who, { doan: t2 })).status,
        who,
      ).toBe(403);
      expect(await (await get(u(`/doan-sinh/${ids.an}`), who)).text()).not.toContain(
        "/chuyen-doan",
      );
    }
    expect((await row(ids.an)).troop_id).toBe(t1);
    for (const who of [HEAD, LDT, SECRETARY, ADMIN]) {
      expect((await get(u(`/doan-sinh/${ids.an}/chuyen-doan`), who)).status, who).toBe(200);
      expect(await (await get(u(`/doan-sinh/${ids.an}`), who)).text()).toContain("/chuyen-doan");
    }
    const res = await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), ADMIN, { doan: t2 });
    expect(res.status).toBe(303);
    expect((await row(ids.an)).troop_id).toBe(t2);
  });

  it("E14: only a Đoàn of the member's gender or Chung is offered; another is refused", async () => {
    const picker = await (await get(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY)).text();
    expect(picker).toContain(`doan=${t2}`);
    expect(picker).toContain(`doan=${tThanh}`);
    expect(picker).toContain(`doan=${tDong}`);
    expect(picker).not.toContain(`doan=${tNu}`);
    expect(picker).not.toContain(`doan=${t1}`); // the current one
    const res = await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: tNu });
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Chỉ chuyển được sang Đoàn Nam hoặc Đoàn Chung.");
    expect((await row(ids.an)).troop_id).toBe(t1);
    // A girl the other way round.
    const girl = await (await get(u(`/doan-sinh/${ids.lan}/chuyen-doan`), SECRETARY)).text();
    expect(girl).toContain(`doan=${tNu}`);
    expect(girl).not.toContain(`doan=${t1}`);
  });

  it("E10, E12, L3: group rules, old role dropped, 'Chưa xếp' unless chosen, history kept", async () => {
    await owner.query(
      `update member set lv_huong_thien_on = '2024-09-01', camp_tuyet_son_on = '2021-07-10', current_level = 'so_thien' where id = $1`,
      [ids.an],
    );
    const form = await (
      await get(u(`/doan-sinh/${ids.an}/chuyen-doan?doan=${t2}`), SECRETARY)
    ).text();
    expect(form).toContain("Đội Tùng");
    expect(form).not.toContain("Chúng Mai"); // a boy is offered no Chúng
    expect(form).toContain("Vai trò trưởng ở Đội/Chúng/Đàn cũ sẽ được bỏ.");
    let res = await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, {
      doan: t2,
      squad: sChung,
    });
    expect(res.status).toBe(422);
    expect((await row(ids.an)).troop_id).toBe(t1);
    res = await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: t2, squad: sDoi });
    expect(res.status).toBe(303);
    let r = await row(ids.an);
    expect(r.troop_id).toBe(t2);
    expect(r.squad_id).toBe(sDoi);
    expect(r.squad_role).toBeNull();
    expect(r.lv_huong_thien_on).toBe("2024-09-01");
    expect(r.camp_tuyet_son_on).toBe("2021-07-10");
    expect(r.current_level).toBe("so_thien");
    // To another ngành without a group: "Chưa xếp".
    res = await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: tThanh });
    expect(res.status).toBe(303);
    r = await row(ids.an);
    expect(r.troop_id).toBe(tThanh);
    expect(r.squad_id).toBeNull();
    expect(r.lv_huong_thien_on).toBe("2024-09-01");
  });

  it("E7: an age outside the new ngành's band warns, and the transfer still saves", async () => {
    const form = await (
      await get(u(`/doan-sinh/${ids.an}/chuyen-doan?doan=${tThanh}`), SECRETARY)
    ).text();
    expect(form).toContain("ngoài độ tuổi của ngành (19–50 tuổi)");
    expect(
      (await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: tThanh })).status,
    ).toBe(303);
    expect(await (await get(u(`/doan-sinh/${ids.an}`), PLAIN)).text()).toContain(
      "ngoài độ tuổi của ngành (19–50 tuổi)",
    );
  });

  it("E10: into a Đồng Đoàn any Đàn is offered and kept; a resting member is not moved", async () => {
    const sDan = await seedSquad(owner, A, tDong, "Bồ Câu", "dan");
    const form = await (
      await get(u(`/doan-sinh/${ids.lan}/chuyen-doan?doan=${tDong}`), SECRETARY)
    ).text();
    expect(form).toContain("Đàn Bồ Câu");
    expect(
      (await post(u(`/doan-sinh/${ids.lan}/chuyen-doan`), SECRETARY, { doan: tDong, squad: sDan }))
        .status,
    ).toBe(303);
    expect((await row(ids.lan)).squad_id).toBe(sDan);
    await owner.query(`update member set status = 'inactive' where id = $1`, [ids.an]);
    expect((await get(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY)).status).toBe(409);
    expect(
      (await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: t2 })).status,
    ).toBe(409);
    expect((await row(ids.an)).troop_id).toBe(t1);
  });

  it("A2: a Đoàn or group of unit B is missing, nothing changes", async () => {
    const sB = await seedSquad(owner, B, tB, "Đội B", "doi");
    expect(
      (await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: tB })).status,
    ).toBe(404);
    expect(
      (await post(u(`/doan-sinh/${ids.an}/chuyen-doan`), SECRETARY, { doan: t2, squad: sB }))
        .status,
    ).toBe(422);
    const r = await row(ids.an);
    expect(r.troop_id).toBe(t1);
    expect(r.squad_id).toBe(sSen);
  });
});
