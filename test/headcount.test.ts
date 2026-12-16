import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { todayVN } from "../src/member-rules";
import { addDays, dayLabel, defaultWeek, meetingOn, type Weekday } from "../src/week";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 007 part 1 (T1–T3): meeting day, sĩ số gia đình, history. Weeks are computed from the
// real today in Việt Nam, the same way the app does.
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

const MGR = "mgr@example.com"; // Thư ký and Liên Đoàn trưởng: one Thường vụ, counted once
const TRAINEE = "tapsu@example.com";
const OTHER = "other@example.com"; // Thường vụ of unit B only
let A: number;
let B: number;
let oanh: number;
let thieu: number;
let troopB: number;
let mgrId: number;

const week = (d: Weekday = 7) => defaultWeek(todayVN(), d);

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  oanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  thieu = await seedTroop(owner, A, { name: "Thiếu Nữ", gender: "nu" });
  troopB = await seedTroop(owner, B, { name: "Đoàn B" });
  mgrId = await seedLeader(owner, A, MGR, {
    name: "Nguyễn Văn An",
    positions: ["secretary", "head_leader"],
  });
  await seedLeader(owner, A, "gt@example.com", { positions: ["unit_head"] });
  await seedLeader(owner, A, "nghi@example.com", { status: "inactive", positions: ["treasurer"] });
  await seedLeader(owner, A, "admin@example.com", { admin: true }); // admin, no position
  await seedLeader(owner, A, TRAINEE, { name: "Trần Tập Sự", positions: ["trainee_leader"] });
  await seedLeader(owner, B, OTHER, { positions: ["unit_head"] });
  for (const n of ["Một", "Hai", "Ba"]) await seedDoanSinh(owner, A, oanh, { name: `Em ${n}` });
  await seedDoanSinh(owner, A, oanh, { name: "Em Nghỉ", status: "inactive" });
  await seedDoanSinh(owner, A, thieu, { name: "Em Tư", gender: "nu" });
});

const rows = async (unitId: number) =>
  (
    await owner.query(
      `select week_start::text as week, troop_id, meeting_on::text as on, enrolled, returning_present as cu,
              new_present as moi, huynh_truong_present as ht, saved_by
         from headcount where unit_id = $1 order by week_start, troop_id nulls last`,
      [unitId],
    )
  ).rows;

/** The form's hidden `base` (the stamp the page was loaded with). */
const baseOf = (html: string) => html.match(/name="base" value="([^"]*)"/)?.[1] ?? "";
const fieldValue = (html: string, name: string) =>
  html.match(new RegExp(`name="${name}"[^>]*value="([^"]*)"`))?.[1];

/** Every field of a form page as the browser would send it. */
const fieldsOf = (html: string): Form =>
  Object.fromEntries(
    [...html.matchAll(/<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"/g)].map((m) => [
      m[1] as string,
      m[2] as string,
    ]),
  );

/** Opens the form, changes `form`'s fields, and saves, like a user would. */
async function save(cookie: string, wk: string, form: Form, unitId = A) {
  const page = await text(`/don-vi/${unitId}/si-so/ghi?tuan=${wk}`, cookie);
  return post(`/don-vi/${unitId}/si-so/ghi?tuan=${wk}`, cookie, { ...fieldsOf(page), ...form });
}

describe("T1: the unit's meeting day", () => {
  it("managers choose it on Thông tin đơn vị; Chủ nhật by default; a bad value is refused", async () => {
    const cookie = await login(MGR);
    const html = await text(`/don-vi/${A}/thong-tin`, cookie);
    expect(html).toContain("Ngày sinh hoạt hằng tuần");
    expect(html).toMatch(/<option value="7" selected="">Chủ nhật<\/option>/);
    const form = { name: "Đơn vị A", templeName: "Chùa", address: "1 Đường" };
    const bad = await post(`/don-vi/${A}/thong-tin`, cookie, { ...form, meetingWeekday: "8" });
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("Hãy chọn ngày sinh hoạt hằng tuần.");
    const ok = await post(`/don-vi/${A}/thong-tin`, cookie, { ...form, meetingWeekday: "6" });
    expect(ok.status).toBe(303);
    expect(
      (await owner.query(`select meeting_weekday from unit where id = $1`, [A])).rows[0],
    ).toEqual({ meeting_weekday: 6 });
    expect(await text(`/don-vi/${A}/thong-tin`, cookie)).toMatch(
      /<option value="6" selected="">Thứ Bảy<\/option>/,
    );
  });

  it("other Huynh trưởng cannot change it, also by a direct post", async () => {
    const cookie = await login(TRAINEE);
    const res = await post(`/don-vi/${A}/thong-tin`, cookie, {
      name: "X",
      templeName: "Y",
      address: "Z",
      meetingWeekday: "3",
    });
    expect(res.status).toBe(403);
    expect(
      (await owner.query(`select meeting_weekday from unit where id = $1`, [A])).rows[0],
    ).toEqual({ meeting_weekday: 7 });
  });

  it("the database accepts only 1 to 7", async () => {
    await expect(
      owner.query(`update unit set meeting_weekday = 0 where id = $1`, [A]),
    ).rejects.toThrow(/unit_meeting_weekday/);
  });
});

describe("T2: the week page", () => {
  it("every Huynh trưởng finds Sĩ số on the unit home", async () => {
    const html = await text(`/don-vi/${A}/`, await login(TRAINEE));
    expect(html).toContain(`href="/don-vi/${A}/si-so"`);
    expect(html).toContain(">Sĩ số tuần này<");
  });

  it("opens the default week, titled with its meeting date; nothing saved yet", async () => {
    const html = await text(`/don-vi/${A}/si-so`, await login(MGR));
    expect(html).toContain(`Sĩ số ${dayLabel(meetingOn(week(), 7))}`);
    expect(html).toContain("Tuần này chưa ghi sĩ số.");
    expect(html).toContain(`href="/don-vi/${A}/si-so/ghi?tuan=${week()}"`);
    expect(html).not.toContain("Tuần sau");
  });

  it("a Thứ Bảy unit opens the week of its last Saturday", async () => {
    await owner.query(`update unit set meeting_weekday = 6 where id = $1`, [A]);
    const html = await text(`/don-vi/${A}/si-so`, await login(TRAINEE));
    expect(html).toContain(`Sĩ số ${dayLabel(meetingOn(week(6), 6))}`);
    expect(dayLabel(meetingOn(week(6), 6))).toMatch(/^Thứ Bảy /);
  });

  it("moves to the previous and next week, never past the default week", async () => {
    const cookie = await login(MGR);
    const prev = addDays(week(), -7);
    const html = await text(`/don-vi/${A}/si-so`, cookie);
    expect(html).toContain(`href="/don-vi/${A}/si-so?tuan=${prev}"`);
    const older = await text(`/don-vi/${A}/si-so?tuan=${prev}`, cookie);
    expect(older).toContain(`Sĩ số ${dayLabel(meetingOn(prev, 7))}`);
    expect(older).toContain(`href="/don-vi/${A}/si-so?tuan=${week()}"`);
    expect(older).toContain("Tuần sau");
    const later = await text(`/don-vi/${A}/si-so?tuan=${addDays(week(), 7)}`, cookie);
    expect(later).toContain(`Sĩ số ${dayLabel(meetingOn(week(), 7))}`);
    // A direct post for a later week saves nothing.
    const res = await post(`/don-vi/${A}/si-so/ghi?tuan=${addDays(week(), 7)}`, cookie, {
      base: "",
      [`cu_${oanh}`]: "1",
    });
    expect(res.status).toBe(303);
    expect(await rows(A)).toEqual([]);
  });
});

describe("T2: the entry form", () => {
  it("has three fields per Đoàn, Sĩ số prefilled with active Đoàn sinh, Ban Thường vụ counted once", async () => {
    const html = await text(`/don-vi/${A}/si-so/ghi`, await login(MGR));
    expect(html).toContain(`Ghi sĩ số ${dayLabel(meetingOn(week(), 7))}`);
    for (const t of [oanh, thieu])
      for (const k of ["cu", "moi", "ht"]) {
        expect(fieldValue(html, `${k}_${t}`)).toBe("");
        expect(html).toMatch(new RegExp(`name="${k}_${t}"[^>]*inputmode="numeric"`));
      }
    expect(fieldValue(html, `ss_${oanh}`)).toBe("3");
    expect(fieldValue(html, `ss_${thieu}`)).toBe("1");
    // Thư ký + Liên Đoàn trưởng (one person) and Gia trưởng; not the inactive Thủ quỹ, not the admin.
    expect(fieldValue(html, "btv_ss")).toBe("2");
    expect(html).toContain("Đoàn sinh cũ");
    expect(html).toContain("Đoàn sinh mới");
    expect(html).toContain("Sĩ số Đoàn sinh: 3");
    expect(html).not.toContain(`ss_${troopB}`);
  });

  it("saves; the week shows totals, each Đoàn, Chưa ghi, who and when", async () => {
    const cookie = await login("admin@example.com");
    const res = await save(cookie, week(), {
      [`cu_${oanh}`]: "2",
      [`moi_${oanh}`]: "1",
      [`ht_${oanh}`]: "2",
      [`ss_${oanh}`]: "3",
      [`cu_${thieu}`]: "",
      [`moi_${thieu}`]: "",
      [`ht_${thieu}`]: "",
      [`ss_${thieu}`]: "1",
      btv_ht: "2",
      btv_ss: "2",
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`/don-vi/${A}/si-so?tuan=${week()}&da-luu=1`);
    const saved = await rows(A);
    expect(saved).toHaveLength(2); // Thiếu Nữ left empty: not saved
    expect(saved[0]).toMatchObject({ troop_id: oanh, enrolled: 3, cu: 2, moi: 1, ht: 2 });
    expect(saved[1]).toMatchObject({ troop_id: null, enrolled: 2, cu: null, moi: null, ht: 2 });
    expect(saved[0].on).toBe(meetingOn(week(), 7));
    const html = await text(`/don-vi/${A}/si-so?tuan=${week()}&da-luu=1`, cookie);
    expect(html).toContain("Đã lưu.");
    expect(html).toMatch(/data-total[^>]*>\s*7\s*</); // 2 + 1 + 2 + Ban Thường vụ 2
    expect(html).toContain("Đoàn sinh 3/3 · Huynh trưởng 2 · Ban Thường vụ 2/2");
    expect(html).toContain("Đoàn sinh 3/3 (1 mới) · Huynh trưởng 2");
    expect(html).toMatch(/Thiếu Nữ<\/span><span[^>]*>Chưa ghi/);
    expect(html).toContain("Sĩ số 2"); // Ban Thường vụ line
    expect(html).toContain("Lưu lần cuối:");
    expect(html).toContain("Sửa sĩ số");
  });

  it("Đoàn leader edits only their own Đoàn and cannot alter other Đoàn or Ban Thường vụ; trainee is refused (403)", async () => {
    const oanhLead = "oanh-lead@example.com";
    const oanhLeadId = await seedLeader(owner, A, oanhLead, { name: "Đoàn trưởng Oanh" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [A, oanhLeadId, oanh],
    );
    // Trainee (no troop) is refused 403 on GET/POST /si-so/ghi.
    const traineeCookie = await login(TRAINEE);
    expect((await get(`/don-vi/${A}/si-so/ghi`, traineeCookie)).status).toBe(403);
    expect((await save(traineeCookie, week(), { [`cu_${oanh}`]: "1" })).status).toBe(403);

    // Ban Thường vụ saves both Thiếu Nữ and Ban Thường vụ first.
    await save(await login(MGR), week(), {
      [`cu_${thieu}`]: "4",
      [`ht_${thieu}`]: "1",
      [`ss_${thieu}`]: "5",
      btv_ht: "2",
      btv_ss: "2",
    });

    // Oanh Vũ Nam leader opens /si-so/ghi: sees only Oanh Vũ Nam inputs, not Thiếu Nữ or BTV.
    const leadCookie = await login(oanhLead);
    const formHtml = await text(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, leadCookie);
    expect(formHtml).toContain(`name="cu_${oanh}"`);
    expect(formHtml).not.toContain(`name="cu_${thieu}"`);
    expect(formHtml).not.toContain(`name="btv_ht"`);

    // Even when forging Thiếu Nữ and BTV fields, only Oanh Vũ Nam changes; Thiếu Nữ & BTV stay intact.
    const res = await save(leadCookie, week(), {
      [`cu_${oanh}`]: "3",
      [`ht_${oanh}`]: "2",
      [`ss_${oanh}`]: "3",
      [`cu_${thieu}`]: "99",
      btv_ht: "99",
    });
    expect(res.status).toBe(303);
    const saved = await rows(A);
    expect(saved).toHaveLength(3);
    expect(saved.find((r) => r.troop_id === oanh)).toMatchObject({ cu: 3, ht: 2, enrolled: 3 });
    expect(saved.find((r) => r.troop_id === thieu)).toMatchObject({ cu: 4, ht: 1, enrolled: 5 });
    expect(saved.find((r) => r.troop_id === null)).toMatchObject({ ht: 2, enrolled: 2 });
  });

  it("refuses numbers that are not whole and ≥ 0, names the field, keeps the input", async () => {
    const cookie = await login(MGR);
    const res = await save(cookie, week(), {
      [`cu_${oanh}`]: "-1",
      [`moi_${oanh}`]: "1",
      [`ht_${oanh}`]: "2,5",
      [`ss_${thieu}`]: "abc",
      [`cu_${thieu}`]: "10000",
      btv_ht: "1",
    });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Chưa lưu. Sửa ô báo đỏ ở Đoàn Oanh Vũ Nam, Đoàn Thiếu Nữ.");
    expect(html).toContain("Đoàn sinh cũ: nhập số từ 0 trở lên.");
    expect(html).toContain("Huynh trưởng: nhập số từ 0 trở lên.");
    expect(html).toContain("Sĩ số Đoàn sinh: nhập số từ 0 trở lên.");
    expect(html).toContain("Đoàn sinh cũ: nhập số không quá 9999.");
    expect(fieldValue(html, `cu_${oanh}`)).toBe("-1");
    expect(fieldValue(html, `ht_${oanh}`)).toBe("2,5");
    expect(fieldValue(html, "btv_ht")).toBe("1");
    expect(html).toMatch(new RegExp(`name="cu_${oanh}"[^>]*aria-invalid="true"`));
    expect(html).toMatch(/<details class="mt-1" open="">/); // the Sĩ số field with an error is shown
    expect(await rows(A)).toEqual([]);
  });

  it("a saved week reopens with its numbers; saving again replaces them, one record per week", async () => {
    const cookie = await login(MGR);
    await save(cookie, week(), { [`cu_${oanh}`]: "2", [`moi_${oanh}`]: "0", [`ht_${oanh}`]: "1" });
    const page = await text(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, cookie);
    expect(fieldValue(page, `cu_${oanh}`)).toBe("2");
    expect(fieldValue(page, `ht_${oanh}`)).toBe("1");
    // Clearing a Đoàn's three fields removes its row.
    await save(cookie, week(), {
      [`cu_${oanh}`]: "",
      [`moi_${oanh}`]: "",
      [`ht_${oanh}`]: "",
      [`cu_${thieu}`]: "1",
      btv_ht: "2",
    });
    const saved = await rows(A);
    expect(saved.map((r) => r.troop_id)).toEqual([thieu, null]);
    expect(saved.every((r) => r.saved_by === mgrId)).toBe(true);
    // Empty fields of a filled Đoàn are 0.
    expect(saved[0]).toMatchObject({ cu: 1, moi: 0, ht: 0 });
    // The database keeps one row per Đoàn per week.
    await expect(
      owner.query(
        `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, huynh_truong_present)
         values ($1, $2, null, $3, 1, 1)`,
        [A, week(), meetingOn(week(), 7)],
      ),
    ).rejects.toThrow(/headcount_week_troop/);
  });

  it("a save on a stale copy is refused, the first one kept, the input kept (409)", async () => {
    const one = await login(MGR);
    const two = await login("admin@example.com");
    const stale = await text(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, two);
    await save(one, week(), { [`cu_${oanh}`]: "5" });
    const late = await post(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, two, {
      base: baseOf(stale),
      [`cu_${oanh}`]: "9",
    });
    expect(late.status).toBe(409);
    const html = await late.text();
    expect(html).toContain("Chưa lưu: Nguyễn Văn An vừa lưu tuần này trước bạn.");
    expect(fieldValue(html, `cu_${oanh}`)).toBe("9");
    expect(html).toContain(`href="/don-vi/${A}/si-so?tuan=${week()}"`);
    expect((await rows(A))[0]).toMatchObject({ cu: 5, saved_by: mgrId });
    // Reopened, the second person can save over it.
    expect((await save(two, week(), { [`cu_${oanh}`]: "9" })).status).toBe(303);
    expect((await rows(A))[0]).toMatchObject({ cu: 9 });
  });

  it("two first saves at once: the second meets the unique key and is refused", async () => {
    const one = await login(MGR);
    const two = await login("admin@example.com");
    const [a, b] = await Promise.all([
      post(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, one, { base: "", [`cu_${oanh}`]: "1" }),
      post(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, two, { base: "", [`cu_${oanh}`]: "2" }),
    ]);
    expect([a.status, b.status].sort()).toEqual([303, 409]);
    expect(await rows(A)).toHaveLength(1);
  });

  it("changing the unit's day keeps a saved week's date", async () => {
    const cookie = await login(MGR);
    await save(cookie, week(), { [`cu_${oanh}`]: "1" });
    await owner.query(`update unit set meeting_weekday = 6 where id = $1`, [A]);
    const html = await text(`/don-vi/${A}/si-so?tuan=${week()}`, cookie);
    expect(html).toContain(`Sĩ số ${dayLabel(meetingOn(week(), 7))}`);
    await save(cookie, week(), { [`cu_${oanh}`]: "2" });
    expect((await rows(A))[0].on).toBe(meetingOn(week(), 7));
  });

  it("a unit without Đoàn says so and still saves Ban Thường vụ", async () => {
    await owner.query(`delete from member where kind = 'doan_sinh'`);
    await owner.query(`delete from troop where unit_id = $1`, [A]);
    const cookie = await login(MGR);
    const view = await text(`/don-vi/${A}/si-so`, cookie);
    expect(view).toContain("Đơn vị chưa có Đoàn. Chỉ ghi được Ban Thường vụ.");
    expect(view).toContain(`href="/don-vi/${A}/doan/them"`);
    const trainee = await text(`/don-vi/${A}/si-so`, await login(TRAINEE));
    expect(trainee).toContain("Hãy nhờ Thường vụ tạo Đoàn.");
    expect((await save(cookie, week(), { btv_ht: "2" })).status).toBe(303);
    expect(await rows(A)).toMatchObject([{ troop_id: null, ht: 2, enrolled: 2 }]);
  });

  it("a deleted saver shows as 'Huynh trưởng đã bị xóa'; the week stays", async () => {
    await save(await login("admin@example.com"), week(), { [`cu_${oanh}`]: "1" });
    await owner.query(`delete from member where id in (select member_id from account where email = 'admin@example.com')`);
    expect((await rows(A))[0].saved_by).toBeNull();
    const html = await text(`/don-vi/${A}/si-so`, await login(MGR));
    expect(html).toContain("Lưu lần cuối: Huynh trưởng đã bị xóa,");
  });
});

describe("T2: isolation", () => {
  it("a Huynh trưởng of B cannot open or save A's pages", async () => {
    const cookie = await login(OTHER);
    for (const path of ["/si-so", "/si-so/ghi", "/si-so/lich-su"]) {
      const res = await get(`/don-vi/${A}${path}`, cookie);
      expect(res.status, path).toBe(302);
      expect(res.headers.get("location")).toContain("khong-vao-duoc");
    }
    const res = await post(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, cookie, {
      base: "",
      [`cu_${oanh}`]: "1",
    });
    expect(res.status).toBe(302);
    expect(await rows(A)).toEqual([]);
  });

  it("a Đoàn of B posted under A is ignored, even by a Huynh trưởng of both", async () => {
    await seedLeader(owner, B, MGR, { positions: ["secretary"] });
    const cookie = await login(MGR);
    await save(cookie, week(), { [`cu_${troopB}`]: "4", [`cu_${oanh}`]: "1" });
    expect((await rows(A)).map((r) => r.troop_id)).toEqual([oanh]);
    expect(await rows(B)).toEqual([]);
    expect(await text(`/don-vi/${A}/si-so`, cookie)).not.toContain("Đoàn B");
  });

  it("a unit waiting to be deleted closes the pages", async () => {
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [A]);
    const cookie = await login(TRAINEE);
    expect(await text(`/don-vi/${A}/si-so`, cookie)).toContain("Đơn vị tạm ngưng");
    await post(`/don-vi/${A}/si-so/ghi?tuan=${week()}`, cookie, { base: "", btv_ht: "1" });
    expect(await rows(A)).toEqual([]);
  });
});

describe("T3: history, deletes", () => {
  const seedWeek = (wk: string, troopId: number | null, n: number) =>
    owner.query(
      `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present)
       values ($1, $2, $3, $4, 10, $5, $6, 1)`,
      [A, wk, troopId, meetingOn(wk, 7), troopId ? n : null, troopId ? 1 : null],
    );

  it("says when no week is saved", async () => {
    const html = await text(`/don-vi/${A}/si-so/lich-su`, await login(TRAINEE));
    const main = html.slice(html.indexOf("<main"));
    expect(html).toContain("Lịch sử sinh hoạt");
    expect(html).toContain("Chưa ghi sĩ số tuần nào.");
    expect(main).not.toContain("<ul");
  });

  it("lists saved weeks newest first, 12 at a time, with Xem thêm", async () => {
    for (let i = 0; i < 13; i++) await seedWeek(addDays(week(), -7 * i), oanh, i);
    await seedWeek(week(), null, 0);
    const cookie = await login(TRAINEE);
    const html = await text(`/don-vi/${A}/si-so/lich-su`, cookie);
    const dates = [...html.matchAll(/si-so\?tuan=(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]);
    expect(dates).toHaveLength(12);
    expect(dates[0]).toBe(week());
    expect(dates).toEqual([...dates].sort().reverse());
    // Newest week: Đoàn sinh 0 + 1 mới, 1 Huynh trưởng, Ban Thường vụ 1/10.
    expect(html).toContain(dayLabel(meetingOn(week(), 7)));
    expect(html).toContain("Đoàn sinh 1/10 · Huynh trưởng 1 · Ban Thường vụ 1/10");
    expect(html).toContain("Ban Thường vụ chưa ghi"); // older weeks have no Ban Thường vụ row
    expect(html).toContain(`href="/don-vi/${A}/si-so/lich-su?trang=2"`);
    const all = await text(`/don-vi/${A}/si-so/lich-su?trang=2`, cookie);
    expect([...all.matchAll(/si-so\?tuan=\d/g)]).toHaveLength(13);
    expect(all).not.toContain("Xem thêm");
  });

  it("deleting a Đoàn deletes its rows; totals are recounted; a renamed Đoàn shows its new name", async () => {
    await seedWeek(week(), oanh, 4);
    await seedWeek(week(), thieu, 2);
    await owner.query(`update troop set name = 'Thiếu Nữ Mới' where id = $1`, [thieu]);
    const cookie = await login(MGR);
    expect(await text(`/don-vi/${A}/si-so`, cookie)).toContain("Thiếu Nữ Mới");
    await owner.query(`delete from member where troop_id = $1`, [oanh]);
    await owner.query(`delete from troop where id = $1`, [oanh]);
    expect((await rows(A)).map((r) => r.troop_id)).toEqual([thieu]);
    expect(await text(`/don-vi/${A}/si-so`, cookie)).toMatch(/data-total[^>]*>\s*4\s*</); // 2 + 1 + 1
  });
});
