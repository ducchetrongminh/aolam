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
const post = (path: string, form: Form, cookie = "") =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });

let A: number;
let B: number;
let TA: string; // A's join token
let TB: string;
const MANAGER = "manager@example.com";
const PLAIN = "plain@example.com";
const NEWBIE = "newbie@example.com";

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  TA = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0].join_token;
  TB = (await owner.query(`select join_token from unit where id = $1`, [B])).rows[0].join_token;
  await seedLeader(owner, A, MANAGER, { admin: true });
  await seedLeader(owner, A, PLAIN); // an active leader without any manager right
});

const requests = async (unit = A) =>
  (
    await owner.query(`select email, full_name, dharma_name from join_request where unit_id = $1`, [
      unit,
    ])
  ).rows;

describe("join link page (J2–J7)", () => {
  it("J2: a stranger sees the unit's name and place and the login button, nothing else", async () => {
    const html = await (await get(`/tham-gia/${TA}`)).text();
    expect(html).toContain("Đơn vị A");
    expect(html).toContain("Phường Ba Đình");
    expect(html).toContain(`/dang-nhap?next=${encodeURIComponent(`/tham-gia/${TA}`)}`);
    expect(html).toContain("Bạn được mời tham gia");
    expect(html).toContain("Ứng dụng cộng đồng, không phải sản phẩm chính thức");
    for (const secret of ["Chùa Test", "1 Test", MANAGER, "Đơn vị B"])
      expect(html).not.toContain(secret);
  });

  it("J2: a changed or wrong link says it cannot be used, without the unit's name", async () => {
    for (const t of ["does-not-exist-123", "x"]) {
      const res = await get(`/tham-gia/${t}`);
      expect(res.status).toBe(404);
      const html = await res.text();
      expect(html).toContain("Link không dùng được");
      expect(html).toContain("Hãy xin link mới từ Huynh trưởng trong đơn vị của bạn.");
    }
  });

  describe("in Zalo or Facebook (J2)", () => {
    const ua = {
      android:
        "Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit Chrome/120 Mobile Safari/537.36 Zalo",
      ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Mobile/15E148 [FBAN/FBIOS;FBAV/430]",
      chrome: "Mozilla/5.0 (Linux; Android 13) AppleWebKit Chrome/120 Mobile Safari/537.36",
    };
    const open = async (u: string) =>
      (await call(`/tham-gia/${TA}`, { headers: { "user-agent": u } })).text();

    it("Android: no Google button, Chrome intent and copy link; unit name and footer stay", async () => {
      const html = await open(ua.android);
      expect(html).toContain("Hãy mở link này bằng Chrome");
      expect(html).toContain("Google không cho đăng nhập ngay trong Zalo hay Facebook.");
      expect(html).toContain(
        `intent://localhost/tham-gia/${TA}#Intent;scheme=http;package=com.android.chrome`,
      );
      expect(html).toContain(`data-copy="http://localhost/tham-gia/${TA}"`);
      expect(html).toContain("Sao chép link");
      expect(html).not.toContain("Đăng nhập bằng Google");
      expect(html).not.toContain("/dang-nhap?next");
      expect(html).toContain("Đơn vị A");
      expect(html).toContain("Ứng dụng cộng đồng, không phải sản phẩm chính thức");
    });

    it("iPhone: Safari title with two steps and copy link, no intent", async () => {
      const html = await open(ua.ios);
      expect(html).toContain("Hãy mở link này bằng Safari");
      expect(html).toContain("Chọn “Mở bằng Safari”");
      expect(html).toContain("Sao chép link");
      expect(html).not.toContain("intent://");
      expect(html).not.toContain("Đăng nhập bằng Google");
    });

    it("a normal browser still gets the Google button", async () => {
      const html = await open(ua.chrome);
      expect(html).toContain("Đăng nhập bằng Google");
      expect(html).not.toContain("Hãy mở link này bằng");
    });

    it("someone already logged in is not told to switch browser", async () => {
      const cookie = await login(NEWBIE);
      const html = await (
        await call(`/tham-gia/${TA}`, { headers: { cookie, "user-agent": ua.android } })
      ).text();
      expect(html).not.toContain("Hãy mở link này bằng");
      expect(html).toContain("Gửi yêu cầu");
    });
  });

  it("J4: another email gives a name and leaves a request; the page then says pending (J5)", async () => {
    const cookie = await login(NEWBIE);
    const form = await (await get(`/tham-gia/${TA}`, cookie)).text();
    expect(form).toContain("Gửi yêu cầu");
    expect(form).toContain("Pháp danh");
    expect(form).toContain("(không bắt buộc)");
    expect(form).toContain(
      `Tài khoản: <b class="break-all font-semibold text-stone-800">${NEWBIE}</b>`,
    );
    expect(form).toContain("Đổi tài khoản");
    expect(form).toContain(`name="next" value="/tham-gia/${TA}"`);
    expect(form).toContain("Người quản lý của đơn vị sẽ duyệt yêu cầu.");
    expect(form).not.toContain("Ứng dụng cộng đồng");
    const res = await post(
      `/tham-gia/${TA}`,
      { fullName: "  Nguyễn  Văn Mới ", dharmaName: "" },
      cookie,
    );
    expect(res.status).toBe(303);
    expect(await requests()).toEqual([
      { email: NEWBIE, full_name: "Nguyễn Văn Mới", dharma_name: null },
    ]);
    expect(await (await get(`/tham-gia/${TA}`, cookie)).text()).toContain("Đang chờ duyệt");
    // They see nothing of the unit, and no second request is made.
    expect((await get(`/don-vi/${A}/`, cookie)).status).toBe(302);
    await post(`/tham-gia/${TA}`, { fullName: "Lần hai" }, cookie);
    expect(await requests()).toHaveLength(1);
  });

  it("J3: an email on the list joins at once as a leader without positions; the email leaves the list", async () => {
    await owner.query(`insert into allowed_email (unit_id, email) values ($1, $2)`, [A, NEWBIE]);
    const cookie = await login(NEWBIE);
    const form = await (await get(`/tham-gia/${TA}`, cookie)).text();
    expect(form).toContain("Vào đơn vị");
    expect(form).toContain("Bạn đã được mời, không cần chờ duyệt.");
    expect(form).not.toContain("Gửi yêu cầu");
    const res = await post(
      `/tham-gia/${TA}`,
      { fullName: "Vào Thẳng", dharmaName: "Thiện Tâm" },
      cookie,
    );
    expect(res.status).toBe(303);
    const l = (
      await owner.query(
        `select m.*, a.is_admin from member m join account a on a.member_id = m.id where m.unit_id = $1 and a.email = $2`,
        [A, NEWBIE],
      )
    ).rows;
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({
      full_name: "Vào Thẳng",
      dharma_name: "Thiện Tâm",
      status: "active",
      is_admin: false,
    });
    expect(
      (await owner.query(`select 1 from "position" where member_id = $1`, [l[0].id])).rowCount,
    ).toBe(0);
    expect(
      (await owner.query(`select 1 from allowed_email where unit_id = $1`, [A])).rowCount,
    ).toBe(0);
    expect(await requests()).toEqual([]);
    // Opening the link again just enters the unit.
    expect((await get(`/tham-gia/${TA}`, cookie)).headers.get("location")).toBe(`/don-vi/${A}/`);
  });

  it("the list matches the session's email without regard to case", async () => {
    await owner.query(`insert into allowed_email (unit_id, email) values ($1, $2)`, [
      A,
      "mixed@example.com",
    ]);
    const cookie = await login("Mixed@Example.com");
    await post(`/tham-gia/${TA}`, { fullName: "Chữ Hoa" }, cookie);
    expect(
      (
        await owner.query(
          `select 1 from account where unit_id = $1 and email = 'mixed@example.com'`,
          [A],
        )
      ).rowCount,
    ).toBe(1);
  });

  it("J6: a leader who is Đã nghỉ gets no request and is told to ask a manager", async () => {
    await seedLeader(owner, A, NEWBIE, { status: "inactive" });
    const cookie = await login(NEWBIE);
    const html = await (await get(`/tham-gia/${TA}`, cookie)).text();
    expect(html).toContain("Hồ sơ của bạn đang ở trạng thái “Đã nghỉ”");
    expect(html).toContain("rồi mở lại link này");
    expect(html).not.toContain('name="fullName"');
    await post(`/tham-gia/${TA}`, { fullName: "Thử" }, cookie);
    expect(await requests()).toEqual([]);
  });

  it("J7: active in A opens A's link → enters A; opens B's link → asks to join B; A is unaffected", async () => {
    const cookie = await login(PLAIN);
    expect((await get(`/tham-gia/${TA}`, cookie)).headers.get("location")).toBe(`/don-vi/${A}/`);
    expect(await (await get(`/tham-gia/${TB}`, cookie)).text()).toContain("Gửi yêu cầu");
    await post(`/tham-gia/${TB}`, { fullName: "Sang B" }, cookie);
    expect(await requests(B)).toHaveLength(1);
    expect(
      (await owner.query(`select 1 from account where unit_id = $1 and email = $2`, [A, PLAIN]))
        .rowCount,
    ).toBe(1);
  });

  it("asks for a name before anything is saved", async () => {
    const cookie = await login(NEWBIE);
    const res = await post(`/tham-gia/${TA}`, { fullName: "   " }, cookie);
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Hãy nhập họ và tên của bạn.");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("autofocus");
    expect(await requests()).toEqual([]);
  });

  it("posting while logged out goes to login", async () => {
    const res = await post(`/tham-gia/${TA}`, { fullName: "Ai đó" });
    expect(res.headers.get("location")).toContain("/dang-nhap?next=");
    expect(await requests()).toEqual([]);
  });
});

describe("pending requests in Đơn vị của tôi (L3, J9)", () => {
  it("lists the caller's own pending requests with a cancel button; cancelling deletes only that", async () => {
    const cookie = await login(NEWBIE);
    await post(`/tham-gia/${TA}`, { fullName: "Một" }, cookie);
    const other = await login("other@example.com");
    await post(`/tham-gia/${TA}`, { fullName: "Hai" }, other);
    const html = await (await get("/don-vi-cua-toi", cookie)).text();
    expect(html).toContain("Đang chờ duyệt");
    expect(html).toContain("Đơn vị A");
    expect(html).toContain("Chờ duyệt");
    expect(html).toContain("Hủy yêu cầu");
    expect(html).toMatch(/action="\/yeu-cau\/[^"]+\/huy"/);
    expect(html).not.toContain(NEWBIE);
    const id = (
      await owner.query(`select id from join_request where email = $1`, ["other@example.com"])
    ).rows[0].id;
    // Someone else's request id does nothing.
    await post(`/yeu-cau/${id}/huy`, {}, cookie);
    expect(await requests()).toHaveLength(2);
    const mine = (await owner.query(`select id from join_request where email = $1`, [NEWBIE]))
      .rows[0].id;
    const res = await post(`/yeu-cau/${mine}/huy`, {}, cookie);
    expect(res.headers.get("location")).toBe("/don-vi-cua-toi");
    expect((await requests()).map((r) => r.email)).toEqual(["other@example.com"]);
    // The unit does not enter the person's units.
    expect(await (await get("/don-vi-cua-toi", cookie)).text()).not.toContain("Hủy yêu cầu");
  });
});

describe("Mời Huynh trưởng (J1, J12, J13, P11)", () => {
  const moi = (u = A) => `/don-vi/${u}/moi`;

  it("J1: a manager sees the unit's link", async () => {
    const cookie = await login(MANAGER);
    const html = await (await get(moi(), cookie)).text();
    expect(html).toContain(`http://localhost/tham-gia/${TA}`);
    expect(html).toContain("Đổi link");
    expect(html).toContain("Chưa có email nào.");
    expect(html).not.toContain("Đã đổi link");
    expect(await (await get(`/don-vi/${A}/quan-ly`, cookie)).text()).toContain("Mời Huynh trưởng");
    expect(await (await get(`/don-vi/${A}/`, cookie)).text()).not.toContain(`/don-vi/${A}/moi"`);
  });

  it("P11: a leader with no manager right is denied every page and post, and sees no button", async () => {
    const cookie = await login(PLAIN);
    expect(await (await get(`/don-vi/${A}/quan-ly`, cookie)).text()).not.toContain(
      "Mời Huynh trưởng",
    );
    await owner.query(
      `insert into allowed_email (unit_id, email) values ($1, 'keep@example.com')`,
      [A],
    );
    const id = (await owner.query(`select id from allowed_email`)).rows[0].id;
    for (const res of [
      await get(moi(), cookie),
      await get(`${moi()}/doi-link`, cookie),
      await post(`${moi()}/email`, { email: "x@example.com" }, cookie),
      await post(`${moi()}/email/${id}/xoa`, {}, cookie),
      await post(`${moi()}/doi-link`, {}, cookie),
    ]) {
      expect(res.status).toBe(403);
      expect(await res.text()).toContain("Thường vụ và Quản trị viên");
    }
    expect((await owner.query(`select email from allowed_email`)).rows).toEqual([
      { email: "keep@example.com" },
    ]);
    expect(
      (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0].join_token,
    ).toBe(TA);
  });

  it("a manager of A cannot reach B's page (I1)", async () => {
    const cookie = await login(MANAGER);
    expect((await get(moi(B), cookie)).headers.get("location")).toContain("khong-vao-duoc");
  });

  describe("J12 list of emails", () => {
    const add = (email: string, cookie: string) => post(`${moi()}/email`, { email }, cookie);

    it("adds a valid email in lower case and lists it", async () => {
      const cookie = await login(MANAGER);
      const res = await add("  New.Person@Gmail.com ", cookie);
      expect(res.status).toBe(303);
      expect(res.headers.get("location")).toContain("/moi#email");
      expect((await owner.query(`select email from allowed_email`)).rows).toEqual([
        { email: "new.person@gmail.com" },
      ]);
      expect(await (await get(moi(), cookie)).text()).toContain("new.person@gmail.com");
    });

    const bad: [string, () => Promise<void>, string][] = [
      ["not an email", async () => {}, "chưa đúng dạng"],
      ["an active leader", async () => {}, "đã là Huynh trưởng của đơn vị"],
      [
        "an inactive leader",
        async () => {
          await seedLeader(owner, A, "old@example.com", { status: "inactive" });
        },
        "đã nghỉ",
      ],
      [
        "a pending request",
        async () => {
          await owner.query(
            `insert into join_request (unit_id, email, full_name) values ($1, 'wait@example.com', 'W')`,
            [A],
          );
        },
        "yêu cầu chờ duyệt",
      ],
      [
        "already listed",
        async () => {
          await owner.query(
            `insert into allowed_email (unit_id, email) values ($1, 'dup@example.com')`,
            [A],
          );
        },
        "đã có trong danh sách",
      ],
    ];
    const emails = [
      "abc",
      PLAIN.toUpperCase(),
      "old@example.com",
      "WAIT@example.com",
      "Dup@Example.com",
    ];
    bad.forEach(([label, setup, message], i) => {
      it(`refuses ${label} with the right hint, case-insensitively`, async () => {
        await setup();
        const cookie = await login(MANAGER);
        const res = await add(emails[i] as string, cookie);
        expect(res.status).toBe(400);
        expect(await res.text()).toContain(message);
        expect((await owner.query(`select count(*)::int n from allowed_email`)).rows[0].n).toBe(
          label === "already listed" ? 1 : 0,
        );
      });
    });

    it("removes an email that has not joined; another unit's id deletes nothing (I1)", async () => {
      await owner.query(
        `insert into allowed_email (unit_id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')`,
        [A, B],
      );
      const rows = (await owner.query(`select id, email from allowed_email`)).rows;
      const idOf = (e: string) => rows.find((r) => r.email === e).id;
      const cookie = await login(MANAGER);
      await post(`${moi()}/email/${idOf("b@example.com")}/xoa`, {}, cookie);
      expect((await owner.query(`select count(*)::int n from allowed_email`)).rows[0].n).toBe(2);
      await post(`${moi()}/email/${idOf("a@example.com")}/xoa`, {}, cookie);
      expect((await owner.query(`select email from allowed_email`)).rows).toEqual([
        { email: "b@example.com" },
      ]);
    });

    it("the unit's own list is not shown in another unit (I4)", async () => {
      await owner.query(
        `insert into allowed_email (unit_id, email) values ($1, 'b-only@example.com')`,
        [B],
      );
      expect(await (await get(moi(), await login(MANAGER))).text()).not.toContain(
        "b-only@example.com",
      );
    });
  });

  it("J13: Đổi link kills the old link and keeps requests and the list", async () => {
    await owner.query(
      `insert into allowed_email (unit_id, email) values ($1, 'keep@example.com')`,
      [A],
    );
    const asker = await login(NEWBIE);
    await post(`/tham-gia/${TA}`, { fullName: "Chờ" }, asker);
    const cookie = await login(MANAGER);
    expect(await (await get(`${moi()}/doi-link`, cookie)).text()).toContain(
      "Link cũ sẽ không mở được nữa",
    );
    const reset = await post(`${moi()}/doi-link`, {}, cookie);
    expect(reset.status).toBe(303);
    expect(reset.headers.get("location")).toContain("/moi?da-doi=1");
    expect(await (await get(`${moi()}?da-doi=1`, cookie)).text()).toContain("Đã đổi link");
    const now = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0]
      .join_token;
    expect(now).not.toBe(TA);
    expect(now).toMatch(/^[0-9a-f]{32}$/);
    expect((await get(`/tham-gia/${TA}`)).status).toBe(404);
    expect((await get(`/tham-gia/${now}`)).status).toBe(200);
    expect(await requests()).toHaveLength(1);
    expect((await owner.query(`select 1 from allowed_email`)).rowCount).toBe(1);
  });
});

describe("database (I4)", () => {
  it("unit_by_token returns only the unit's name and place, plus the caller's own standing", async () => {
    const { withDb } = await import("../src/db/client");
    await withDb(APP_URL, async (db) => {
      const r = await db.execute(`select * from unit_by_token('${TA}', null)`);
      expect(r.rows).toEqual([
        {
          unit_id: A,
          unit_name: "Đơn vị A",
          province_name: "Thành phố Hà Nội",
          commune_name: "Phường Ba Đình",
          status: "anonymous",
        },
      ]);
      expect((await db.execute(`select * from unit_by_token('nope', null)`)).rows).toEqual([]);
    });
  });
});

describe("requests older than 30 days count as absent before the purge runs (J9)", () => {
  const stale = (email: string, unit = A) =>
    owner.query(
      `insert into join_request (unit_id, email, full_name, created_at) values ($1, $2, 'Cũ', now() - interval '31 days')`,
      [unit, email],
    );

  it("Đơn vị của tôi does not list a stale request", async () => {
    await stale(NEWBIE);
    const html = await (await get("/don-vi-cua-toi", await login(NEWBIE))).text();
    expect(html).not.toContain("Đang chờ duyệt");
  });

  it("the link page offers the form again instead of 'pending'", async () => {
    await stale(NEWBIE);
    const html = await (await get(`/tham-gia/${TA}`, await login(NEWBIE))).text();
    expect(html).toContain("Gửi yêu cầu");
    expect(html).not.toContain("Đang chờ duyệt");
  });

  it("sending again replaces the stale request with a new one", async () => {
    await stale(NEWBIE);
    const res = await post(`/tham-gia/${TA}`, { fullName: "Mới" }, await login(NEWBIE));
    expect(res.status).toBe(303);
    const rows = (
      await owner.query(
        `select full_name, created_at > now() - interval '1 day' as fresh from join_request`,
      )
    ).rows;
    expect(rows).toEqual([{ full_name: "Mới", fresh: true }]);
  });

  it("an email with only a stale request can be added to the list, and then joins directly", async () => {
    await stale(NEWBIE);
    const cookie = await login(MANAGER);
    const res = await post(`/don-vi/${A}/moi/email`, { email: NEWBIE }, cookie);
    expect(res.status).toBe(303);
    await post(`/tham-gia/${TA}`, { fullName: "Mới" }, await login(NEWBIE));
    expect(
      (await owner.query(`select 1 from account where email = $1`, [NEWBIE])).rows,
    ).toHaveLength(1);
    expect((await owner.query(`select 1 from join_request`)).rows).toHaveLength(0);
  });
});
