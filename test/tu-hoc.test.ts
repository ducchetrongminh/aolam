import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 021: Chương trình tu học theo Đoàn — RLS isolation, role permissions, branch-level rules,
// CRUD, quick status cycle, two-step delete, filters/search, List/Table cookie toggle, troop delete
// warning + cascade, and saved_by SET NULL on leader deletion.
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

const MGR = "mgr-th@example.com";
const CHIEF = "chief-th@example.com"; // Đoàn trưởng of tOanh
const TEMP = "temp-th@example.com"; // giao tạm of tOanh
const OTHER_CHIEF = "chief2-th@example.com"; // Đoàn trưởng of tThieu
const PLAIN = "plain-th@example.com"; // no troop, not manager
const UNIT_B = "unitb-th@example.com"; // manager of unit B

let A: number;
let B: number;
let tOanh: number;
let tThieu: number;
let tB: number;
let chiefLeaderId: number;
const cookie: Record<string, string> = {};

const u = (p: string) => `/don-vi/${A}${p}`;
const valid = (over: Form = {}): Form => ({
  troopId: tOanh,
  level: "mo_mat",
  subject: "phat_phap",
  title: "Bài 1 – Lược sử Đức Phật",
  scheduledOn: "18/12/2026",
  instructor: "Nguyễn Văn An",
  status: "planned",
  note: "Chuẩn bị tranh ảnh",
  ...over,
});

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị Tu Học A");
  B = await seedUnit(owner, "Đơn vị Tu Học B");
  tOanh = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  tThieu = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });
  tB = await seedTroop(owner, B, { name: "Oanh Vũ B", branch: "dong", gender: "nam" });

  await seedLeader(owner, A, MGR, { name: "Thư Ký A", positions: ["secretary"] });
  chiefLeaderId = await seedLeader(owner, A, CHIEF, { name: "Đoàn Trưởng Oanh" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, chiefLeaderId, tOanh],
  );
  const tempId = await seedLeader(owner, A, TEMP, { name: "Giao Tạm Oanh" });
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
    [A, tempId, tOanh],
  );
  const otherChiefId = await seedLeader(owner, A, OTHER_CHIEF, { name: "Đoàn Trưởng Thiếu" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, otherChiefId, tThieu],
  );
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng Xem" });
  await seedLeader(owner, B, UNIT_B, { name: "Quản Lý B", admin: true });

  for (const email of [MGR, CHIEF, TEMP, OTHER_CHIEF, PLAIN, UNIT_B]) {
    cookie[email] = await login(email);
  }
});

async function lessonRows(unitId = A) {
  return (
    await owner.query(
      `select id, troop_id, level, subject, title, scheduled_on::text as scheduled_on,
              instructor, status, note, saved_by
       from study_lesson where unit_id = $1 order by id`,
      [unitId],
    )
  ).rows;
}

describe("spec 021: Chương trình tu học theo Đoàn", () => {
  it("shows Tu học tile on unit home and defaults Đoàn trưởng to their own Đoàn with branch-only levels", async () => {
    const home = await (await get(`/don-vi/${A}/`, cookie[PLAIN])).text();
    expect(home).toContain(`/don-vi/${A}/tu-hoc`);
    expect(home).toContain("Lịch học các bậc");

    const oanhHtml = await (await get(u("/tu-hoc"), cookie[CHIEF])).text();
    expect(oanhHtml).toContain("Oanh Vũ Nam");
    expect(oanhHtml).toContain("Tất cả các bậc");
    expect(oanhHtml).toContain("Bậc Mở Mắt");
    expect(oanhHtml).toContain("Bậc Tung Bay");
    expect(oanhHtml).not.toContain("Bậc Hướng Thiện");
    expect(oanhHtml).toContain("/tu-hoc/them");

    const thieuHtml = await (await get(u("/tu-hoc"), cookie[OTHER_CHIEF])).text();
    expect(thieuHtml).toContain("Bậc Hướng Thiện");
    expect(thieuHtml).toContain("Bậc Chánh Thiện");
    expect(thieuHtml).not.toContain("Bậc Mở Mắt");
  });

  it("refuses a level from another ngành (400) and validates required fields", async () => {
    const wrongLevel = await post(
      u("/tu-hoc/them"),
      cookie[CHIEF] as string,
      valid({ troopId: tOanh, level: "huong_thien" }),
    );
    expect(wrongLevel.status).toBe(400);
    expect(await wrongLevel.text()).toContain("thuộc ngành của Đoàn");
    expect(await lessonRows()).toHaveLength(0);

    const badDate = await post(
      u("/tu-hoc/them"),
      cookie[CHIEF] as string,
      valid({ scheduledOn: "99/99/2026", title: "" }),
    );
    expect(badDate.status).toBe(400);
    const html = await badDate.text();
    expect(html).toContain("Hãy nhập tên bài học.");
    expect(html).toContain("Ngày học chưa đúng");
  });

  it("enforces permissions: manager any Đoàn, Đoàn leader/giao tạm own Đoàn only, plain leader read-only (403)", async () => {
    // Plain leader sees no edit buttons and is refused on GET/POST.
    expect(await (await get(u("/tu-hoc"), cookie[PLAIN])).text()).not.toContain("/tu-hoc/them");
    expect((await get(u("/tu-hoc/them"), cookie[PLAIN])).status).toBe(403);
    expect((await post(u("/tu-hoc/them"), cookie[PLAIN] as string, valid())).status).toBe(403);

    // CHIEF & TEMP can add to tOanh, but get 403 for tThieu.
    for (const who of [CHIEF, TEMP]) {
      expect((await get(u(`/tu-hoc/them?doan=${tThieu}`), cookie[who])).status, who).toBe(403);
      expect(
        (
          await post(
            u("/tu-hoc/them"),
            cookie[who] as string,
            valid({ troopId: tThieu, level: "huong_thien" }),
          )
        ).status,
        who,
      ).toBe(403);
      expect(
        (await post(u("/tu-hoc/them"), cookie[who] as string, valid({ title: `Bài từ ${who}` })))
          .status,
        who,
      ).toBe(303);
    }

    // Manager can add to any Đoàn.
    expect(
      (
        await post(
          u("/tu-hoc/them"),
          cookie[MGR] as string,
          valid({ troopId: tThieu, level: "so_thien", title: "Bài Thiếu Nữ" }),
        )
      ).status,
    ).toBe(303);

    const rows = await lessonRows();
    expect(rows).toHaveLength(3);
    const oanhLessonId = rows[0].id as number;

    // OTHER_CHIEF and PLAIN cannot edit, toggle status, or delete tOanh's lesson.
    for (const who of [OTHER_CHIEF, PLAIN]) {
      expect((await get(u(`/tu-hoc/${oanhLessonId}/sua`), cookie[who])).status, who).toBe(403);
      expect(
        (await post(u(`/tu-hoc/${oanhLessonId}/sua`), cookie[who] as string, valid())).status,
        who,
      ).toBe(403);
      expect(
        (
          await post(u(`/tu-hoc/${oanhLessonId}/trang-thai`), cookie[who] as string, {
            status: "done",
          })
        ).status,
        who,
      ).toBe(403);
      expect((await get(u(`/tu-hoc/${oanhLessonId}/xoa`), cookie[who])).status, who).toBe(403);
      expect(
        (await post(u(`/tu-hoc/${oanhLessonId}/xoa`), cookie[who] as string)).status,
        who,
      ).toBe(403);
    }

    // Revoking giao tạm immediately removes write access.
    await owner.query(`delete from troop_assignment`);
    expect((await get(u("/tu-hoc/them"), cookie[TEMP])).status).toBe(403);
    expect(
      (
        await post(u(`/tu-hoc/${oanhLessonId}/trang-thai`), cookie[TEMP] as string, {
          status: "done",
        })
      ).status,
    ).toBe(403);
  });

  it("supports edit, quick status cycle, two-step delete, filters, search, and List/Table cookie toggle", async () => {
    await post(
      u("/tu-hoc/them"),
      cookie[CHIEF] as string,
      valid({
        level: "mo_mat",
        subject: "phat_phap",
        title: "Bài 1 – Lược sử Đức Phật",
        instructor: "Trần Nhật Minh",
      }),
    );
    await post(
      u("/tu-hoc/them"),
      cookie[CHIEF] as string,
      valid({
        level: "canh_mem",
        subject: "chuyen_mon",
        title: "Nút dây thợ dệt",
        instructor: "Lê Bảo",
        status: "done",
      }),
    );
    const [first, second] = await lessonRows();

    // Quick status toggle planned -> done, preserving validated back URL.
    const toggleRes = await post(u(`/tu-hoc/${first.id}/trang-thai`), cookie[CHIEF] as string, {
      status: "done",
      back: `${u("/tu-hoc")}?doan=${tOanh}&bac=mo_mat`,
    });
    expect(toggleRes.status).toBe(303);
    expect(toggleRes.headers.get("location")).toBe(`${u("/tu-hoc")}?doan=${tOanh}&bac=mo_mat`);
    expect((await lessonRows())[0].status).toBe("done");

    // Edit lesson title and status -> postponed.
    const editRes = await post(
      u(`/tu-hoc/${first.id}/sua`),
      cookie[CHIEF] as string,
      valid({ title: "Bài 1 – Cập nhật", status: "postponed" }),
    );
    expect(editRes.status).toBe(303);
    expect((await lessonRows())[0]).toMatchObject({
      title: "Bài 1 – Cập nhật",
      status: "postponed",
    });

    // Search (accent-insensitive), level filter, status filter.
    const searched = await (await get(u(`/tu-hoc?doan=${tOanh}&q=tho det`), cookie[PLAIN])).text();
    expect(searched).toContain("Nút dây thợ dệt");
    expect(searched).not.toContain("Bài 1 – Cập nhật");

    const byStatus = await (
      await get(u(`/tu-hoc?doan=${tOanh}&tt=postponed`), cookie[PLAIN])
    ).text();
    expect(byStatus).toContain("Bài 1 – Cập nhật");
    expect(byStatus).not.toContain("Nút dây thợ dệt");

    // Default desktop view includes both desktop table and mobile list; ?dang=ds sets cookie and shows list only.
    const defaultHtml = await (await get(u(`/tu-hoc?doan=${tOanh}`), cookie[PLAIN])).text();
    expect(defaultHtml).toContain("<table");
    expect(defaultHtml).toContain('class="md:hidden"');

    const dsRes = await get(u(`/tu-hoc?doan=${tOanh}&dang=ds`), cookie[PLAIN]);
    const dsCookie = dsRes.headers.getSetCookie().find((c) => c.startsWith("th-dang=ds"));
    expect(dsCookie).toBeDefined();
    expect(await dsRes.text()).not.toContain("<table");

    // Remembered in cookie on next request.
    const remembered = await (
      await get(u(`/tu-hoc?doan=${tOanh}`), `${cookie[PLAIN]}; th-dang=ds`)
    ).text();
    expect(remembered).not.toContain("<table");

    // Two-step delete confirmation: GET does not delete, POST deletes.
    const confirm = await get(u(`/tu-hoc/${second.id}/xoa`), cookie[CHIEF]);
    expect(confirm.status).toBe(200);
    expect(await confirm.text()).toContain("Xóa bài học?");
    expect(await lessonRows()).toHaveLength(2);

    const del = await post(u(`/tu-hoc/${second.id}/xoa`), cookie[CHIEF] as string);
    expect(del.status).toBe(303);
    expect(await lessonRows()).toHaveLength(1);
  });

  it("isolates unit B lessons under unit A URL (RLS -> 404)", async () => {
    await post(
      `/don-vi/${B}/tu-hoc/them`,
      cookie[UNIT_B] as string,
      valid({ troopId: tB, title: "Bài Bí Mật Đơn Vị B" }),
    );
    const [bRow] = await lessonRows(B);
    expect(bRow).toBeDefined();

    const listA = await (await get(u("/tu-hoc"), cookie[MGR])).text();
    expect(listA).not.toContain("Bài Bí Mật Đơn Vị B");

    expect((await get(u(`/tu-hoc/${bRow.id}/sua`), cookie[MGR])).status).toBe(404);
    expect((await post(u(`/tu-hoc/${bRow.id}/sua`), cookie[MGR] as string, valid())).status).toBe(
      404,
    );
    expect((await get(u(`/tu-hoc/${bRow.id}/xoa`), cookie[MGR])).status).toBe(404);
    expect((await post(u(`/tu-hoc/${bRow.id}/xoa`), cookie[MGR] as string)).status).toBe(404);
    expect(await lessonRows(B)).toHaveLength(1);
  });

  it("warns about cascading study lessons when deleting a Đoàn, and keeps lessons when saver leader is deleted", async () => {
    await post(u("/tu-hoc/them"), cookie[CHIEF] as string, valid({ title: "Bài 1 Oanh Vũ" }));
    await post(u("/tu-hoc/them"), cookie[CHIEF] as string, valid({ title: "Bài 2 Oanh Vũ" }));

    // Deleting the leader who saved the lessons keeps the lessons with saved_by = null.
    await owner.query(`delete from member where id = $1`, [chiefLeaderId]);
    const afterLeaderDel = await lessonRows();
    expect(afterLeaderDel).toHaveLength(2);
    expect(afterLeaderDel.every((r) => r.saved_by === null)).toBe(true);

    // Đoàn delete confirmation warns about the 2 lessons, and confirming cascades them cleanly.
    const warnHtml = await (await get(u(`/doan/${tOanh}/xoa`), cookie[MGR])).text();
    expect(warnHtml).toContain("Đoàn có 2 bài học trong chương trình tu học");
    expect((await post(u(`/doan/${tOanh}/xoa`), cookie[MGR] as string)).status).toBe(303);
    expect(await lessonRows()).toHaveLength(0);
  });
});
