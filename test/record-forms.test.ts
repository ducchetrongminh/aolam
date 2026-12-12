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
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 009: số danh bộ (N1–N6), the new fields of both forms (S1–S3) and "Xuất hồ sơ" (X5–X7, X11).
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
const PLAIN = "plain@example.com";
const OTHER = "other@example.com";
const B_SECRETARY = "bsec@example.com";
let A: number;
let B: number;
let t1: number;
const ids = {} as { an: number; binh: number; plain: number; inB: number; sec: number };
const cookie: Record<string, string> = {};
const u = (p: string, unit = A) => `/don-vi/${unit}${p}`;
const row = async (id: number) =>
  (await owner.query(`select * from member where id = $1`, [id])).rows[0];
const setFormat = (prefix: string, digits: number, next: number, unit = A) =>
  owner.query(
    `update register_sequence set prefix = $2, digits = $3, next_no = $4 where unit_id = $1`,
    [unit, prefix, digits, next],
  );

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await setFormat("ĐS-", 3, 1);
  t1 = await seedTroop(owner, A, { name: "Thiếu Nam", branch: "thieu", gender: "nam" });
  ids.sec = await seedLeader(owner, A, SECRETARY, { positions: ["secretary"], name: "Thư Ký" });
  ids.plain = await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng Thường" });
  ids.binh = await seedLeader(owner, A, OTHER, { name: "Phạm Thị Bình" });
  await seedLeader(owner, B, B_SECRETARY, { positions: ["secretary"] });
  const tb = await seedTroop(owner, B, { name: "Đoàn B" });
  ids.inB = await seedDoanSinh(owner, B, tb, { name: "Người B" });
  ids.an = await seedDoanSinh(owner, A, t1, { name: "Nguyễn Văn An" });
  for (const e of [SECRETARY, PLAIN, OTHER, B_SECRETARY]) cookie[e] = await login(e);
});

const dsForm = (o: Form = {}): Form => ({
  doan: t1,
  name: "Nguyễn Văn An",
  birth: "01/05/2012",
  gender: "nam",
  ...o,
});
const editDs = (o: Form = {}, id = ids.an) =>
  post(u(`/doan-sinh/${id}/sua`), cookie[SECRETARY] as string, dsForm(o));
const addDs = (name: string, o: Form = {}) =>
  post(u("/doan-sinh/them"), cookie[SECRETARY] as string, dsForm({ name, ...o }));
const editLeader = (id: number, o: Form = {}, who = SECRETARY) =>
  post(u(`/huynh-truong/${id}/ly-lich`), cookie[who] as string, o);

describe("số danh bộ: automatic (N1–N2)", () => {
  it("N1: a vow date and no number takes the next of one sequence; no vow date, no number", async () => {
    expect((await addDs("Người Một", { vow: "15/08/2022" })).status).toBe(303);
    expect((await addDs("Người Hai", { vow: "16/08/2022" })).status).toBe(303);
    expect((await addDs("Chưa Phát Nguyện")).status).toBe(303);
    const no = async (name: string) =>
      (await owner.query(`select family_register_no n from member where full_name = $1`, [name]))
        .rows[0].n;
    expect(await no("Người Một")).toBe("ĐS-001");
    expect(await no("Người Hai")).toBe("ĐS-002");
    expect(await no("Chưa Phát Nguyện")).toBeNull();
    // A Huynh trưởng takes from the same sequence.
    expect((await editLeader(ids.binh, { vow: "01/01/2010" })).status).toBe(303);
    expect((await row(ids.binh)).family_register_no).toBe("ĐS-003");
    // Adding the vow date later gives the number; removing it keeps the number.
    expect((await editDs({ vow: "01/02/2023" })).status).toBe(303);
    expect((await row(ids.an)).family_register_no).toBe("ĐS-004");
    expect((await editDs({ vow: "", familyNo: "ĐS-004" })).status).toBe(303);
    expect((await row(ids.an)).vow_on).toBeNull();
    expect((await row(ids.an)).family_register_no).toBe("ĐS-004");
  });

  it("N2: a hand-edited number is kept and leaves the sequence alone", async () => {
    await editDs({ familyNo: "X-9" });
    expect((await row(ids.an)).family_register_no).toBe("X-9");
    await addDs("Người Một", { vow: "15/08/2022" });
    const r = await owner.query(
      `select family_register_no n from member where full_name = 'Người Một'`,
    );
    expect(r.rows[0].n).toBe("ĐS-001");
  });
});

describe("số danh bộ: no duplicates (N3)", () => {
  it("refuses a number held by anyone, case and spaces ignored, naming the holder", async () => {
    const other = await seedDoanSinh(owner, A, t1, { name: "Lê Lan", status: "inactive" });
    await owner.query(`update member set family_register_no = 'ĐS-050' where id = $1`, [other]);
    await owner.query(`update member set family_register_no = 'HT-7' where id = $1`, [ids.binh]);
    for (const [no, holder] of [
      [" ĐS-050 ", "Lê Lan"],
      ["ht-7", "Phạm Thị Bình"],
    ] as const) {
      const res = await editDs({ familyNo: no });
      expect(res.status).toBe(422);
      expect(await res.text()).toContain(`Số này đã có người giữ: ${holder}.`);
    }
    expect((await row(ids.an)).family_register_no).toBeNull();
    expect((await editLeader(ids.plain, { familyNo: "đs-050" })).status).toBe(422);
    // The same person keeps their own number when saving again.
    await editDs({ familyNo: "ĐS-051" });
    expect((await editDs({ familyNo: "ĐS-051" })).status).toBe(303);
  });

  it("the database refuses a duplicate too, and the auto fill skips taken numbers", async () => {
    await owner.query(`update member set family_register_no = 'ĐS-001' where id = $1`, [ids.binh]);
    await expect(
      owner.query(`update member set family_register_no = ' đs-001 ' where id = $1`, [ids.an]),
    ).rejects.toThrow(/member_family_register_no/);
    await addDs("Người Một", { vow: "15/08/2022" });
    const r = await owner.query(
      `select family_register_no n from member where full_name = 'Người Một'`,
    );
    expect(r.rows[0].n).toBe("ĐS-002");
  });
});

describe("số danh bộ: unit settings (N4–N6)", () => {
  it("N4: fill the empty ones in vow-date order, asking first; others untouched", async () => {
    const mk = (name: string, vow: string | null) =>
      seedDoanSinh(owner, A, t1, { name, ...(vow ? { vowOn: vow } : {}) });
    const late = await mk("Muộn", "2023-01-01");
    const early = await mk("Sớm", "2020-01-01");
    const never = await mk("Chưa", null);
    await owner.query(`update member set family_register_no = 'ĐS-002' where id = $1`, [ids.an]);
    await owner.query(`update member set vow_on = '2021-01-01' where id = $1`, [ids.an]);
    await owner.query(`update member set vow_on = '2019-01-01' where id = $1`, [ids.binh]);
    const page = await (await get(u("/thong-tin/so-danh-bo/dien"), cookie[SECRETARY])).text();
    expect(page).toContain("3 người");
    expect(page).toContain("ĐS-001");
    const res = await post(u("/thong-tin/so-danh-bo/dien"), cookie[SECRETARY] as string);
    expect(res.status).toBe(303);
    expect((await row(ids.binh)).family_register_no).toBe("ĐS-001"); // 2019, skips taken ĐS-002
    expect((await row(early)).family_register_no).toBe("ĐS-003");
    expect((await row(late)).family_register_no).toBe("ĐS-004");
    expect((await row(never)).family_register_no).toBeNull();
    expect((await row(ids.an)).family_register_no).toBe("ĐS-002");
    expect(await (await get(u("/thong-tin/so-danh-bo/dien"), cookie[SECRETARY])).text()).toContain(
      "Mọi người đã phát nguyện đều có số danh bộ",
    );
  });

  it("N5: a new format keeps old numbers; people added after follow it", async () => {
    await addDs("Người Một", { vow: "15/08/2022" });
    const res = await post(u("/thong-tin/so-danh-bo"), cookie[SECRETARY] as string, {
      prefix: "GD",
      digits: 4,
      nextNo: 20,
    });
    expect(res.status).toBe(303);
    await addDs("Người Hai", { vow: "15/08/2022" });
    const n = async (name: string) =>
      (await owner.query(`select family_register_no n from member where full_name = $1`, [name]))
        .rows[0].n;
    expect(await n("Người Một")).toBe("ĐS-001");
    expect(await n("Người Hai")).toBe("GD0020");
    const page = await (await get(u("/thong-tin"), cookie[SECRETARY])).text();
    expect(page).toContain("GD0021 · GD0022 · GD0023");
  });

  it("the format is checked", async () => {
    for (const bad of [
      { prefix: "x".repeat(11), digits: 3, nextNo: 1 },
      { prefix: "", digits: 0, nextNo: 1 },
      { prefix: "", digits: 3, nextNo: 0 },
    ]) {
      const res = await post(u("/thong-tin/so-danh-bo"), cookie[SECRETARY] as string, bad);
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
  });

  it("N6: only a manager of this unit changes the format", async () => {
    const form = { prefix: "Z", digits: 3, nextNo: 1 };
    expect((await post(u("/thong-tin/so-danh-bo"), cookie[PLAIN] as string, form)).status).toBe(
      403,
    );
    expect((await get(u("/thong-tin/so-danh-bo/dien"), cookie[PLAIN])).status).toBe(403);
    expect((await post(u("/thong-tin/so-danh-bo/dien"), cookie[PLAIN] as string)).status).toBe(403);
    // Unit B's manager asking for unit A's page is not a member there.
    expect(
      (await post(u("/thong-tin/so-danh-bo"), cookie[B_SECRETARY] as string, form)).status,
    ).not.toBe(303);
    const seq = await owner.query(`select prefix from register_sequence where unit_id = $1`, [A]);
    expect(seq.rows[0].prefix).toBe("ĐS-");
  });
});

describe("Đoàn sinh: new fields (S1)", () => {
  it("saves and shows lý lịch; empty saves too", async () => {
    const full = {
      bhdNo: "BHD-12",
      birthPlace: "Huế",
      father: "Nguyễn Văn Bảo",
      mother: "Lê Thị Hoa",
      address: "12 Lê Lợi",
      refuge: "08/04/2015",
      master: "Thầy A",
    };
    expect((await editDs(full)).status).toBe(303);
    const r = await row(ids.an);
    expect(r.bhd_register_no).toBe("BHD-12");
    expect(r.father_name).toBe("Nguyễn Văn Bảo");
    expect(r.refuge_on.toISOString?.().slice(0, 10) ?? String(r.refuge_on)).toContain("2015");
    const page = await (await get(u(`/doan-sinh/${ids.an}`), cookie[PLAIN])).text();
    for (const t of ["BHD-12", "Huế", "Lê Thị Hoa", "12 Lê Lợi", "08/04/2015", "Thầy A"])
      expect(page).toContain(t);
    expect((await editDs()).status).toBe(303);
    expect((await row(ids.an)).birth_place).toBeNull();
  });

  it("a bad Quy y date is refused", async () => {
    for (const refuge of ["31/02/2015", "01/01/2099"]) {
      const res = await editDs({ refuge });
      expect(res.status, refuge).toBe(422);
      expect(await res.text()).toContain("Ngày Quy y");
    }
  });
});

describe("Huynh trưởng: lý lịch and tu học (S2, S3)", () => {
  it("saves personal fields, dates and the training; shows them on the page", async () => {
    const res = await editLeader(ids.binh, {
      birth: "03/02/1990",
      joined: "01/01/2008",
      vow: "15/08/2010",
      birthPlace: "Huế",
      address: "1 Lê Lợi",
      refuge: "01/01/2000",
      master: "Thầy B",
      bhdNo: "B-1",
    });
    expect(res.status).toBe(303);
    const r = await row(ids.binh);
    expect(r.birth_place).toBe("Huế");
    expect(r.family_register_no).toBe("ĐS-001"); // vow date, no number: auto
    const tuHoc = await post(u(`/huynh-truong/${ids.binh}/tu-hoc`), cookie[SECRETARY] as string, {
      so_thien_on: "10/09/2003",
      so_thien_dec: "12/QĐ",
      tuyet_son_on: "15/07/2005",
      hl_kien_on: "20/05/2013",
      hl_kien_dec: "03/QĐ-BHD",
      hc_loc_uyen_on: "01/08/2012",
    });
    expect(tuHoc.status).toBe(303);
    const r2 = await row(ids.binh);
    expect(r2.lv_so_thien_decision_no).toBe("12/QĐ");
    expect(r2.leader_lv_kien_decision_no).toBe("03/QĐ-BHD");
    expect(r2.leader_camp_loc_uyen_on).toBeTruthy();
    const page = await (await get(u(`/huynh-truong/${ids.binh}`), cookie[SECRETARY])).text();
    for (const t of ["Huế", "ĐS-001", "Bậc Kiên", "QĐ số 03/QĐ-BHD", "Trại Lộc Uyển", "Sơ Thiện"])
      expect(page).toContain(t);
    const form = await (await get(u(`/huynh-truong/${ids.binh}/tu-hoc`), cookie[SECRETARY])).text();
    expect(form).toContain('value="20/05/2013"');
  });

  it("S3: dates and decision numbers follow the rules", async () => {
    for (const bad of [
      { joined: "01/01/2099" },
      { birth: "01/01/1990", vow: "01/01/1980" },
      { joined: "01/01/2010", vow: "01/01/2009" },
    ] as Form[])
      expect((await editLeader(ids.binh, bad)).status, JSON.stringify(bad)).toBe(422);
    const tuHoc = (o: Form) =>
      post(u(`/huynh-truong/${ids.binh}/tu-hoc`), cookie[SECRETARY] as string, o);
    expect((await tuHoc({ hl_kien_dec: "3/QĐ" })).status).toBe(422); // number without date
    expect((await tuHoc({ hl_kien_on: "01/01/2099" })).status).toBe(422);
    expect((await tuHoc({ hc_van_hanh_on: "xx" })).status).toBe(422);
  });

  it("the same rule as the name: self yes, another leader no, unit B not found", async () => {
    expect((await get(u(`/huynh-truong/${ids.binh}/ly-lich`), cookie[OTHER])).status).toBe(200);
    expect((await editLeader(ids.binh, { birthPlace: "Tự sửa" }, OTHER)).status).toBe(303);
    expect((await get(u(`/huynh-truong/${ids.binh}/ly-lich`), cookie[PLAIN])).status).toBe(403);
    expect((await get(u(`/huynh-truong/${ids.binh}/tu-hoc`), cookie[PLAIN])).status).toBe(403);
    expect((await editLeader(ids.binh, { birthPlace: "x" }, PLAIN)).status).toBe(403);
    expect((await get(u(`/huynh-truong/${MISSING_ID}/ly-lich`), cookie[SECRETARY])).status).toBe(
      404,
    );
    const bLeader = (
      await owner.query(`select id from member where unit_id = $1 and kind = 'huynh_truong'`, [B])
    ).rows[0].id;
    expect((await get(u(`/huynh-truong/${bLeader}/ly-lich`), cookie[SECRETARY])).status).toBe(404);
  });
});

describe("Xuất hồ sơ (X5–X7, X11)", () => {
  const file = (path: string, who: string) => get(u(path), cookie[who]);

  it("the page warns; the file is a .docx attachment with only this person's data", async () => {
    await editDs({ birthPlace: "Huế", guardian: "Phụ Huynh An" });
    const other = await seedDoanSinh(owner, A, t1, {
      name: "Bạn Cùng Đoàn",
      guardianName: "Người Khác",
    });
    const page = await (await file(`/doan-sinh/${ids.an}/xuat-ho-so`, PLAIN)).text();
    expect(page).toContain("Tệp chứa dữ liệu cá nhân");
    expect(page).toContain("Chỉ gửi cho người có quyền xem hồ sơ này");
    const res = await file(`/doan-sinh/${ids.an}/xuat-ho-so/tep?dinh-dang=docx`, PLAIN);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("wordprocessingml.document");
    expect(res.headers.get("content-disposition")).toMatch(
      /attachment; filename="Nguyen-Van-An-\d{4}-\d{2}-\d{2}\.docx"/,
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(String.fromCharCode(bytes[0] as number, bytes[1] as number)).toBe("PK");
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("word/document.xml");
    expect(text).toContain("Nguyễn Văn An");
    expect(text).toContain("Huế");
    expect(text).not.toContain("Bạn Cùng Đoàn");
    expect(text).not.toContain("Người Khác");
    expect(other).toBeGreaterThan(0);
  });

  it("X1: the PDF is an attachment of one page, with only this person's data", async () => {
    await editDs({ birthPlace: "Huế" });
    await seedDoanSinh(owner, A, t1, { name: "Bạn Cùng Đoàn", guardianName: "Người Khác" });
    const res = await file(`/doan-sinh/${ids.an}/xuat-ho-so/tep?dinh-dang=pdf`, PLAIN);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(
      /attachment; filename="Nguyen-Van-An-\d{4}-\d{2}-\d{2}\.pdf"/,
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = new TextDecoder("latin1").decode(new Uint8Array(await res.arrayBuffer()));
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text.match(/\/Type \/Page /g)).toHaveLength(1);
    expect(text).not.toContain("Bạn Cùng Đoàn");
    expect((await file(`/doan-sinh/${ids.an}/xuat-ho-so`, PLAIN)).status).toBe(200);
    expect(await (await file(`/doan-sinh/${ids.an}/xuat-ho-so`, PLAIN)).text()).toContain(
      "Tải tệp PDF",
    );
  });

  it("X6: a leader's record is for managers and the person; Đoàn sinh for any leader", async () => {
    expect((await file(`/huynh-truong/${ids.binh}/xuat-ho-so/tep`, SECRETARY)).status).toBe(200);
    expect((await file(`/huynh-truong/${ids.binh}/xuat-ho-so/tep`, OTHER)).status).toBe(200);
    expect((await file(`/huynh-truong/${ids.binh}/xuat-ho-so/tep`, PLAIN)).status).toBe(403);
    expect((await file(`/huynh-truong/${ids.binh}/xuat-ho-so`, PLAIN)).status).toBe(403);
    expect((await file(`/doan-sinh/${ids.an}/xuat-ho-so/tep`, PLAIN)).status).toBe(200);
  });

  it("X5, X6b: another unit, no login, an ex-leader: refused", async () => {
    expect((await file(`/doan-sinh/${ids.inB}/xuat-ho-so/tep`, SECRETARY)).status).toBe(404);
    expect((await file(`/doan-sinh/${MISSING_ID}/xuat-ho-so`, SECRETARY)).status).toBe(404);
    expect((await call(u(`/doan-sinh/${ids.an}/xuat-ho-so/tep`))).status).not.toBe(200);
    await owner.query(`update member set status = 'inactive' where id = $1`, [ids.plain]);
    expect((await file(`/doan-sinh/${ids.an}/xuat-ho-so/tep`, PLAIN)).status).not.toBe(200);
  });

  it("X7: an inactive Đoàn sinh and a retired leader can still be exported", async () => {
    await owner.query(`update member set status = 'inactive' where id in ($1, $2)`, [
      ids.an,
      ids.binh,
    ]);
    expect((await file(`/doan-sinh/${ids.an}/xuat-ho-so/tep`, SECRETARY)).status).toBe(200);
    expect((await file(`/huynh-truong/${ids.binh}/xuat-ho-so/tep`, SECRETARY)).status).toBe(200);
  });

  it("the detail pages have the button", async () => {
    expect(await (await file(`/doan-sinh/${ids.an}`, PLAIN)).text()).toContain("Xuất hồ sơ");
    expect(await (await file(`/huynh-truong/${ids.binh}`, SECRETARY)).text()).toContain(
      "Xuất hồ sơ",
    );
  });
});
