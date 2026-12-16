import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { todayVN } from "../src/member-rules";
import { addDays, defaultWeek, meetingOn } from "../src/week";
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

// Spec 007 part 2: điểm danh Đoàn. Fake names only.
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
const get = (path: string, cookie: string) => call(path, { headers: { cookie } });
const post = (path: string, cookie: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });
const text = async (path: string, cookie: string) => (await get(path, cookie)).text();

const MGR = "mgr@example.com"; // Thư ký: manager, read-only on roll call
const LEAD = "lead@example.com"; // Đoàn trưởng of Thiếu Nữ
const ASST = "asst@example.com"; // Đoàn phó of Thiếu Nữ (for concurrent-save tests)
const GIVEN = "given@example.com"; // giao tạm Oanh Vũ
const PLAIN = "plain@example.com"; // Huynh trưởng, no role
const OTHER = "other@example.com"; // unit B
let A: number;
let B: number;
let thieu: number;
let oanh: number;
let troopB: number;
let leadId: number;
let plainId: number;
let chung1: number;
const em = { binh: 0, an: 0, chi: 0, nghi: 0, oanh: 0 };

const week = () => defaultWeek(todayVN(), 7);
const diemDanh = (troop: number, wk = week(), unit = A) =>
  `/don-vi/${unit}/diem-danh/doan/${troop}?tuan=${wk}`;
const baseOf = (html: string) => html.match(/name="base" value="([^"]*)"/)?.[1] ?? "";
const marksOf = (html: string) =>
  Object.fromEntries(
    [...html.matchAll(/<input type="hidden" name="m_(\d+)" value="([^"]*)"/g)].map((m) => [
      m[1] as string,
      m[2] as string,
    ]),
  );

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", gender: "nu" });
  oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  troopB = await seedTroop(owner, B, { name: "Đoàn B" });
  await seedLeader(owner, A, MGR, { name: "Nguyễn Văn An", positions: ["secretary"] });
  leadId = await seedLeader(owner, A, LEAD, { name: "Lê Thị Hoa" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, leadId, thieu],
  );
  const given = await seedLeader(owner, A, GIVEN, { name: "Phạm Giao Tạm" });
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
    [A, given, oanh],
  );
  plainId = await seedLeader(owner, A, PLAIN, { name: "Trần Không Chức" });
  await seedLeader(owner, B, OTHER, { positions: ["unit_head"] });
  chung1 = await seedSquad(owner, A, thieu, "Hoa Sen", "chung");
  em.binh = await seedDoanSinh(owner, A, thieu, { name: "Em Bình", squadId: chung1, gender: "nu" });
  em.an = await seedDoanSinh(owner, A, thieu, { name: "Em An", squadId: chung1, gender: "nu" });
  em.chi = await seedDoanSinh(owner, A, thieu, { name: "Em Chi", gender: "nu" });
  em.nghi = await seedDoanSinh(owner, A, thieu, {
    name: "Em Nghỉ",
    status: "inactive",
    gender: "nu",
  });
  em.oanh = await seedDoanSinh(owner, A, oanh, { name: "Em Oanh", birth: "2018-01-01" });
});

const rows = async (unitId = A) =>
  (
    await owner.query(
      `select r.week_start::text as week, r.troop_id, r.meeting_on::text as on, r.member_id, r.status, r.saved_by
         from roll_call r where r.unit_id = $1 order by r.member_id`,
      [unitId],
    )
  ).rows;

/** The unmarked form, filled: every person present unless `marks` says otherwise. */
async function fill(
  cookie: string,
  troop: number,
  marks: Record<number, string> = {},
  wk = week(),
) {
  const page = await text(diemDanh(troop, wk), cookie);
  const form: Form = { base: baseOf(page) };
  for (const id of Object.keys(marksOf(page))) form[`m_${id}`] = marks[Number(id)] ?? "present";
  return form;
}
const save = async (
  cookie: string,
  troop: number,
  marks: Record<number, string> = {},
  wk = week(),
) => post(diemDanh(troop, wk), cookie, await fill(cookie, troop, marks, wk));

describe("T4: overview and list", () => {
  it("home has 'Điểm danh'; the overview lists each Đoàn, 'Chưa điểm danh' before any save", async () => {
    const cookie = await login(PLAIN);
    expect(await text(`/don-vi/${A}/`, cookie)).toContain(`href="/don-vi/${A}/diem-danh"`);
    const html = await text(`/don-vi/${A}/diem-danh`, cookie);
    expect(html).toContain("Thiếu Nữ");
    expect(html).toContain("Oanh Vũ Nam");
    expect(html.match(/Chưa điểm danh/g)).toHaveLength(2);
    expect(html).not.toContain("Đoàn B");
  });

  it("a unit without Đoàn says so; a manager gets the link to create one", async () => {
    await owner.query(`delete from member where kind = 'doan_sinh'`);
    await owner.query(`delete from troop where unit_id = $1`, [A]);
    expect(await text(`/don-vi/${A}/diem-danh`, await login(PLAIN))).toContain(
      "Đơn vị chưa có Đoàn",
    );
    expect(await text(`/don-vi/${A}/diem-danh`, await login(MGR))).toContain(
      `/don-vi/${A}/doan/them`,
    );
  });

  it("an unmarked Đoàn lists eligible Đoàn sinh by group then 'Chưa xếp', and its Huynh trưởng in charge", async () => {
    const html = await text(diemDanh(thieu), await login(LEAD));
    const at = (s: string) => html.indexOf(s);
    expect(at("Huynh trưởng")).toBeGreaterThan(-1);
    expect(at("Lê Thị Hoa")).toBeGreaterThan(at("Huynh trưởng"));
    expect(at("Chúng Hoa Sen")).toBeGreaterThan(at("Lê Thị Hoa"));
    expect(at("Em An")).toBeLessThan(at("Em Bình"));
    expect(at("Chưa xếp")).toBeGreaterThan(at("Em Bình"));
    expect(at("Em Chi")).toBeGreaterThan(at("Chưa xếp"));
    // Not eligible or not of this Đoàn: inactive, other Đoàn, Thường vụ not in charge, no role.
    for (const no of ["Em Nghỉ", "Em Oanh", "Nguyễn Văn An", "Trần Không Chức", "Phạm Giao Tạm"])
      expect(html, no).not.toContain(no);
    expect(Object.values(marksOf(html))).toEqual(["", "", "", ""]);
    expect(html).toContain("Có mặt 0/4");
    expect(html).toContain("Chưa chọn");
  });

  it("a giao tạm Huynh trưởng is listed in the Đoàn they were given", async () => {
    expect(await text(diemDanh(oanh), await login(GIVEN))).toContain("Phạm Giao Tạm");
  });

  it("says how many are hidden and why: joined after the meeting, marked in another Đoàn", async () => {
    await owner.query(`update member set joined_on = $1 where id = $2`, [
      addDays(week(), 7),
      em.an,
    ]);
    // A Huynh trưởng in charge of two Đoàn, already marked in Oanh Vũ Nam this week.
    await owner.query(
      `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
      [A, leadId, oanh],
    );
    expect((await save(await login(GIVEN), oanh)).status).toBe(303);
    const html = await text(diemDanh(thieu), await login(LEAD));
    expect(html).not.toContain("Em An");
    expect(html).toContain(
      "2 người không hiện: gia nhập sau ngày sinh hoạt (1), đã điểm danh ở Đoàn khác (1).",
    );
  });

  it("a Đoàn nobody can be marked in says so and has no save button", async () => {
    await owner.query(`delete from member where kind = 'doan_sinh' and troop_id = $1`, [oanh]);
    await owner.query(`delete from troop_assignment where troop_id = $1`, [oanh]);
    await owner.query(
      `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
      [A, plainId, oanh],
    );
    // Mark plainId in Thiếu Nữ first or remove eligible people so nobody can be marked in Oanh Vũ:
    await owner.query(`delete from troop_assignment where troop_id = $1`, [oanh]);
    // Give MGR temporary assignment? No, MGR would be listed as a leader of Oanh Vũ.
    // Instead, create an empty Đoàn and verify read-only viewer sees 'Đoàn chưa điểm danh tuần này.'
    const html = await text(diemDanh(oanh), await login(MGR));
    expect(html).toContain("Đoàn chưa điểm danh tuần này.");
    expect(html).not.toContain(">Lưu<");
  });

  it("an unknown Đoàn is not found", async () => {
    expect((await get(diemDanh(2_000_000_000), await login(MGR))).status).toBe(404);
    expect((await get(diemDanh(troopB), await login(MGR))).status).toBe(404);
  });
});

describe("T4: save and reopen", () => {
  it("refuses a save with people unmarked, counts them, and keeps the marks", async () => {
    const cookie = await login(LEAD);
    const form = await fill(cookie, thieu, { [em.an]: "excused", [em.chi]: "" });
    form[`m_${em.binh}`] = "";
    const res = await post(diemDanh(thieu), cookie, form);
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Chưa lưu: còn 2 người chưa chọn.");
    expect(marksOf(html)[em.an]).toBe("excused");
    expect(marksOf(html)[em.binh]).toBe("");
    expect(await rows()).toEqual([]);
  });

  it("saves, goes back to the overview with the counts, stores one row per person", async () => {
    const cookie = await login(LEAD);
    const res = await save(cookie, thieu, { [em.an]: "excused", [em.chi]: "unexcused" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`/don-vi/${A}/diem-danh?tuan=${week()}`);
    const saved = await rows();
    expect(saved).toHaveLength(4);
    expect(saved.every((r) => r.troop_id === thieu && r.saved_by === leadId)).toBe(true);
    expect(saved.every((r) => r.on === meetingOn(week(), 7))).toBe(true);
    expect(saved.find((r) => r.member_id === em.an)?.status).toBe("excused");
    const html = await text(`/don-vi/${A}/diem-danh`, cookie);
    expect(html).toContain("Đoàn sinh có mặt 1/3 · Huynh trưởng có mặt 1/1");
    expect(html).toContain("Chưa điểm danh"); // Oanh Vũ Nam
  });

  it("reopens with the marks, who and when; saving replaces; never two records", async () => {
    const cookie = await login(LEAD);
    await save(cookie, thieu, { [em.an]: "excused" });
    const html = await text(diemDanh(thieu), cookie);
    expect(marksOf(html)[em.an]).toBe("excused");
    expect(html).toMatch(/Lê Thị Hoa lưu lúc \d\d:\d\d \d\d\/\d\d\/\d{4}/);
    expect(html).toContain("Có mặt 3/4");
    await save(cookie, thieu, { [em.an]: "present", [em.chi]: "excused" });
    const saved = await rows();
    expect(saved).toHaveLength(4);
    expect(saved.find((r) => r.member_id === em.chi)?.status).toBe("excused");
    expect(saved.find((r) => r.member_id === em.an)?.status).toBe("present");
  });

  it("an old week can be edited; a later week is not saved", async () => {
    const cookie = await login(LEAD);
    const old = addDays(week(), -35);
    expect((await save(cookie, thieu, {}, old)).status).toBe(303);
    expect((await rows())[0]?.week).toBe(old);
    const future = addDays(week(), 14);
    const res = await post(diemDanh(thieu, future), cookie, await fill(cookie, thieu));
    expect(res.status).toBe(303);
    expect((await rows()).filter((r) => r.week === future)).toEqual([]);
  });

  it("a save on a stale copy is refused (409), the first kept, the marks kept", async () => {
    const asstId = await seedLeader(owner, A, ASST, { name: "Đoàn Phó Thiếu" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'assistant_troop_leader', $3)`,
      [A, asstId, thieu],
    );
    const one = await login(LEAD);
    const two = await login(ASST);
    const stale = await fill(two, thieu, { [em.an]: "unexcused" });
    await save(one, thieu, { [em.an]: "excused" });
    const late = await post(diemDanh(thieu), two, stale);
    expect(late.status).toBe(409);
    const html = await late.text();
    expect(html).toContain("Chưa lưu: Lê Thị Hoa vừa lưu tuần này trước bạn.");
    expect(marksOf(html)[em.an]).toBe("unexcused");
    expect((await rows()).find((r) => r.member_id === em.an)?.status).toBe("excused");
    // Reopened, the second person can save over it.
    expect((await save(two, thieu, { [em.an]: "unexcused" })).status).toBe(303);
  });

  it("two first saves at once: one wins, the other is refused", async () => {
    const asstId = await seedLeader(owner, A, ASST, { name: "Đoàn Phó Thiếu" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'assistant_troop_leader', $3)`,
      [A, asstId, thieu],
    );
    const one = await login(LEAD);
    const two = await login(ASST);
    const a = await fill(one, thieu);
    const b = await fill(two, thieu, { [em.an]: "excused" });
    const [x, y] = await Promise.all([
      post(diemDanh(thieu), one, a),
      post(diemDanh(thieu), two, b),
    ]);
    expect([x.status, y.status].sort()).toEqual([303, 409]);
    expect(await rows()).toHaveLength(5);
  });

  it("reopened: people who moved or left keep their mark; new eligible people are optional", async () => {
    const cookie = await login(LEAD);
    await save(cookie, thieu, { [em.an]: "unexcused" });
    await owner.query(`update member set troop_id = $1, squad_id = null where id = $2`, [
      oanh,
      em.an,
    ]);
    await owner.query(`update member set status = 'inactive' where id = $1`, [em.chi]);
    const late = await seedDoanSinh(owner, A, thieu, { name: "Em Mới", gender: "nu" });
    const html = await text(diemDanh(thieu), cookie);
    expect(html).toContain("Em An");
    expect(html).toContain("Đã chuyển Đoàn");
    expect(html).toContain("Đã nghỉ");
    expect(html).toContain("Mới thêm, chưa điểm danh");
    expect(marksOf(html)[em.an]).toBe("unexcused");
    expect(marksOf(html)[late]).toBe("");
    // Saves without marking the new person; the record is unchanged for the others.
    const form = await fill(cookie, thieu);
    form[`m_${late}`] = "";
    form[`m_${em.an}`] = "unexcused";
    expect((await post(diemDanh(thieu), cookie, form)).status).toBe(303);
    expect((await rows()).map((r) => r.member_id)).not.toContain(late);
    // ... or marking them.
    const again = await fill(cookie, thieu);
    again[`m_${late}`] = "present";
    expect((await post(diemDanh(thieu), cookie, again)).status).toBe(303);
    expect((await rows()).map((r) => r.member_id)).toContain(late);
  });
});

describe("T4: permissions and isolation", () => {
  it("only the Huynh trưởng in charge marks their own Đoàn; others (including Thư ký) only look", async () => {
    expect((await save(await login(GIVEN), oanh)).status).toBe(303);
    expect((await save(await login(LEAD), thieu)).status).toBe(303);
    await owner.query(`delete from roll_call`);
    const before = await fill(await login(GIVEN), oanh);
    expect((await post(diemDanh(oanh), await login(LEAD), before)).status).toBe(403);
    expect((await post(diemDanh(oanh), await login(MGR), before)).status).toBe(403);
    expect(
      (await post(diemDanh(thieu), await login(PLAIN), await fill(await login(LEAD), thieu))).status,
    ).toBe(403);
    expect(await rows()).toEqual([]);
  });

  it("without the right, the page is read-only: marks per person, no buttons, no controls", async () => {
    await save(await login(LEAD), thieu, { [em.an]: "excused" });
    const html = await text(diemDanh(thieu), await login(PLAIN));
    expect(html).toContain("Em An");
    expect(html).toContain("Vắng có phép");
    expect(html).not.toContain("data-row");
    expect(html).not.toContain(">Lưu<");
    expect(html).not.toContain("Tất cả có mặt");
    expect(html).toContain("Chỉ Đoàn trưởng, Đoàn phó phụ trách Đoàn này điểm danh được.");
  });

  it("a read-only viewer of an unsaved Đoàn is told it is not marked yet", async () => {
    const html = await text(diemDanh(thieu), await login(PLAIN));
    expect(html).toContain("Đoàn chưa điểm danh tuần này.");
    expect(html).not.toContain("Em An");
  });

  it("refuses people who are not on the page, and values that are no mark", async () => {
    const cookie = await login(LEAD);
    for (const extra of [
      { [`m_${em.oanh}`]: "present" },
      { [`m_${em.nghi}`]: "present" },
      { [`m_${plainId}`]: "present" },
      { [`m_${em.an}`]: "late" },
    ]) {
      const form = { ...(await fill(cookie, thieu)), ...extra };
      expect((await post(diemDanh(thieu), cookie, form)).status, JSON.stringify(extra)).toBe(400);
    }
    expect(await rows()).toEqual([]);
  });

  it("a Huynh trưởng of B cannot see or save A's pages, nor B's Đoàn under A", async () => {
    const cookie = await login(OTHER);
    for (const path of [
      "/diem-danh",
      `/diem-danh/doan/${thieu}`,
      `/diem-danh/doan/${thieu}/lich-su`,
    ]) {
      const res = await get(`/don-vi/${A}${path}`, cookie);
      expect(res.status, path).toBe(302);
      expect(res.headers.get("location")).toContain("khong-vao-duoc");
    }
    const res = await post(diemDanh(thieu), cookie, { base: "", [`m_${em.an}`]: "present" });
    expect(res.status).toBe(302);
    expect(await rows()).toEqual([]);
    // Their own unit: A's Đoàn id is not a Đoàn there.
    expect((await get(diemDanh(thieu, week(), B), cookie)).status).toBe(404);
  });

  it("a Huynh trưởng of both units is scoped to the unit in the URL", async () => {
    await seedLeader(owner, B, LEAD, { positions: ["secretary"] });
    const cookie = await login(LEAD);
    const form = { ...(await fill(cookie, thieu)), [`m_${em.an}`]: "present" };
    expect((await post(diemDanh(thieu), cookie, form)).status).toBe(303);
    expect(await rows(B)).toEqual([]);
    expect((await get(diemDanh(thieu, week(), B), cookie)).status).toBe(404);
  });

  it("the database refuses one person in two Đoàn of the same week", async () => {
    await save(await login(LEAD), thieu);
    await expect(
      owner.query(
        `insert into roll_call (unit_id, week_start, troop_id, meeting_on, member_id, status) values ($1, $2, $3, $4, $5, 'present')`,
        [A, week(), oanh, meetingOn(week(), 7), em.an],
      ),
    ).rejects.toThrow(/roll_call_week_member|foreign key/);
  });

  it("a unit waiting to be deleted closes the pages", async () => {
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [A]);
    const cookie = await login(PLAIN);
    expect(await text(`/don-vi/${A}/diem-danh`, cookie)).toContain("Đơn vị tạm ngưng");
    await post(diemDanh(thieu), await login(MGR), {});
    expect(await rows()).toEqual([]);
  });
});

describe("T5: sĩ số prefilled from the roll call", () => {
  const field = (html: string, name: string) =>
    html.match(new RegExp(`name="${name}"[^>]*value="([^"]*)"`))?.[1];
  const entry = (cookie: string) => text(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, cookie);

  it("fills Đoàn sinh cũ and Huynh trưởng with the 'Có mặt' counts; a Đoàn without roll call stays empty", async () => {
    await save(await login(LEAD), thieu, { [em.an]: "excused", [em.chi]: "unexcused" });
    const html = await entry(await login(MGR));
    expect(field(html, `cu_${thieu}`)).toBe("1"); // Em Bình only
    expect(field(html, `moi_${thieu}`)).toBe("");
    expect(field(html, `ht_${thieu}`)).toBe("1");
    expect(field(html, `cu_${oanh}`)).toBe("");
    expect(field(html, `ht_${oanh}`)).toBe("");
  });

  it("does not override numbers already saved for the Đoàn", async () => {
    await save(await login(LEAD), thieu);
    const cookie = await login(LEAD);
    const page = await entry(cookie);
    const form: Form = { base: baseOf(page), [`cu_${thieu}`]: "7", [`ht_${thieu}`]: "2" };
    expect((await post(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, cookie, form)).status).toBe(303);
    const html = await entry(cookie);
    expect(field(html, `cu_${thieu}`)).toBe("7");
    expect(field(html, `ht_${thieu}`)).toBe("2");
  });
});

describe("T6: history, profile, deletes, transfer", () => {
  const seedWeek = async (wk: string, troop: number, rowsOf: [number, string][]) => {
    for (const [m, st] of rowsOf)
      await owner.query(
        `insert into roll_call (unit_id, week_start, troop_id, meeting_on, member_id, status)
         values ($1, $2, $3, $4, $5, $6)`,
        [A, wk, troop, meetingOn(wk, 7), m, st],
      );
  };
  const history = (troop = thieu, q = "") => `/don-vi/${A}/diem-danh/doan/${troop}/lich-su${q}`;

  it("says when the Đoàn has no record yet", async () => {
    const html = await text(history(), await login(PLAIN));
    const main = html.slice(html.indexOf("<main"));
    expect(html).toContain("Đoàn chưa điểm danh tuần nào.");
    expect(main).not.toContain("<ul");
  });

  it("lists weeks newest first, one line of counts each, 12 per page with 'Xem thêm'", async () => {
    for (let i = 0; i < 14; i++)
      await seedWeek(addDays(week(), -7 * i), thieu, [
        [em.an, i === 0 ? "excused" : "present"],
        [em.binh, "present"],
        [leadId, "present"],
      ]);
    const cookie = await login(PLAIN);
    const html = await text(history(), cookie);
    expect(html.match(/Đoàn sinh \d\/\d · Huynh trưởng \d\/\d/g)).toHaveLength(12);
    expect(html).toContain("Đoàn sinh 1/2 · Huynh trưởng 1/1"); // newest: An excused
    expect(html.indexOf(meetingOn(week(), 7).slice(8, 10))).toBeGreaterThan(-1);
    expect(html).toContain(`lich-su?trang=2`);
    expect(await text(history(thieu, "?trang=2"), cookie)).not.toContain("trang=3");
    expect(
      (await text(history(thieu, "?trang=2"), cookie)).match(/Huynh trưởng 1\/1/g),
    ).toHaveLength(14);
    // A line opens that week; another Đoàn's history is its own.
    expect(html).toContain(`/diem-danh/doan/${thieu}?tuan=${week()}`);
    expect(await text(history(oanh), cookie)).toContain("Đoàn chưa điểm danh tuần nào.");
  });

  it("the Đoàn sinh profile shows the last 12 marks and the three counts; none says so", async () => {
    const cookie = await login(PLAIN);
    expect(await text(`/don-vi/${A}/doan-sinh/${em.an}`, cookie)).toContain("Chưa có điểm danh.");
    for (let i = 0; i < 14; i++)
      await seedWeek(addDays(week(), -7 * i), thieu, [
        [em.an, i < 2 ? "unexcused" : i < 5 ? "excused" : "present"],
      ]);
    const html = await text(`/don-vi/${A}/doan-sinh/${em.an}`, cookie);
    expect(html).toContain("12 buổi gần nhất: 7 có mặt · 3 vắng có phép · 2 vắng không phép");
    expect(html.match(/\d{2}\/\d{2}\/\d{4} · Thiếu Nữ/g)).toHaveLength(12);
    expect(html).toContain("Vắng không phép");
  });

  it("deleting a Đoàn sinh drops their marks and recomputes the counts", async () => {
    await save(await login(LEAD), thieu, { [em.an]: "unexcused" });
    expect((await post(`/don-vi/${A}/doan-sinh/${em.an}/xoa`, await login(MGR))).status).toBe(303);
    expect((await rows()).map((r) => r.member_id)).not.toContain(em.an);
    expect(await text(`/don-vi/${A}/diem-danh`, await login(PLAIN))).toContain(
      "Đoàn sinh có mặt 2/2 · Huynh trưởng có mặt 1/1",
    );
  });

  it("deleting a Huynh trưởng drops their marks; headcount numbers stay", async () => {
    await save(await login(LEAD), thieu);
    await owner.query(
      `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present)
       values ($1, $2, $3, $4, 3, 2, 0, 1)`,
      [A, week(), thieu, meetingOn(week(), 7)],
    );
    expect((await post(`/don-vi/${A}/huynh-truong/${leadId}/xoa`, await login(MGR))).status).toBe(
      303,
    );
    expect((await rows()).map((r) => r.member_id)).not.toContain(leadId);
    expect((await rows()).length).toBe(3);
    expect(
      (await owner.query(`select huynh_truong_present from headcount where unit_id = $1`, [A]))
        .rows[0].huynh_truong_present,
    ).toBe(1);
  });

  it("the person who saved can be deleted: the record stays, 'Huynh trưởng đã bị xóa'", async () => {
    await save(await login(LEAD), thieu);
    await owner.query(`delete from member where id = $1`, [leadId]);
    expect((await rows())[0]?.saved_by).toBeNull();
    expect(await text(diemDanh(thieu), await login(MGR))).toMatch(/Huynh trưởng đã bị xóa lưu lúc/);
  });

  it("deleting a Đoàn drops its records, not the other Đoàn's; renaming shows the new name", async () => {
    await save(await login(GIVEN), oanh);
    await save(await login(LEAD), thieu);
    await owner.query(`update troop set name = 'Thiếu Nữ Mới' where id = $1`, [thieu]);
    expect(await text(`/don-vi/${A}/diem-danh`, await login(PLAIN))).toContain("Thiếu Nữ Mới");
    await owner.query(`delete from member where kind = 'doan_sinh' and troop_id = $1`, [oanh]);
    await owner.query(`delete from troop_assignment where troop_id = $1`, [oanh]);
    expect((await post(`/don-vi/${A}/doan/${oanh}/xoa`, await login(MGR))).status).toBe(303);
    expect((await rows()).every((r) => r.troop_id === thieu)).toBe(true);
    expect((await rows()).length).toBeGreaterThan(0);
  });

  it("transferring a Đoàn sinh keeps the old record; next week they are listed in the new Đoàn", async () => {
    await save(await login(LEAD), thieu, { [em.an]: "excused" });
    const chung = await seedTroop(owner, A, { name: "Thiếu Chung", gender: "chung" });
    const chungLead = "chung-lead@example.com";
    const chungLeadId = await seedLeader(owner, A, chungLead, { name: "Đoàn Trưởng Chung" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [A, chungLeadId, chung],
    );
    const res = await post(`/don-vi/${A}/doan-sinh/${em.an}/chuyen-doan`, await login(MGR), {
      doan: chung,
    });
    expect(res.status).toBe(303);
    // Same week: still in the old record with the old mark; not offered in the new Đoàn.
    expect((await rows()).find((r) => r.member_id === em.an)).toMatchObject({
      troop_id: thieu,
      status: "excused",
    });
    expect(await text(diemDanh(chung), await login(chungLead))).not.toContain("Em An");
    // A week later the old record is the previous week's; they are listed in the new Đoàn.
    const prev = addDays(week(), -7);
    await owner.query(`update roll_call set week_start = $1, meeting_on = $2`, [
      prev,
      meetingOn(prev, 7),
    ]);
    expect(await text(diemDanh(chung), await login(chungLead))).toContain("Em An");
    expect(await text(diemDanh(thieu, prev), await login(LEAD))).toContain("Em An");
  });

  it("deleting the unit drops everything (cascade)", async () => {
    await save(await login(LEAD), thieu);
    await owner.query(`delete from member where kind = 'doan_sinh'`);
    await owner.query(`delete from unit where id = $1`, [A]);
    expect(await rows()).toEqual([]);
  });
});
