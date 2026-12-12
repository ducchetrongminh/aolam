import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { sentAgo } from "../src/requests";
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
const MANAGER = "manager@example.com";
const PLAIN = "plain@example.com";
const NEWBIE = "newbie@example.com";

async function request(unit: number, email: string, name = "Người mới", dharma = "Diệu Test") {
  return (
    await owner.query(
      `insert into join_request (unit_id, email, full_name, dharma_name) values ($1, $2, $3, $4) returning id`,
      [unit, email, name, dharma],
    )
  ).rows[0].id as number;
}
const leaders = async (unit = A) =>
  (
    await owner.query(
      `select a.email, m.full_name, m.dharma_name, m.status, a.is_admin,
        (select count(*) from "position" p where p.member_id = m.id)::int as positions
       from member m join account a on a.member_id = m.id where m.unit_id = $1 and a.email = $2`,
      [unit, NEWBIE],
    )
  ).rows;
const count = async (unit = A) =>
  (await owner.query(`select count(*)::int as n from join_request where unit_id = $1`, [unit]))
    .rows[0].n as number;

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MANAGER, { admin: true });
  await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, B, MANAGER, { admin: true });
});

describe("join requests for managers (J8, J10, J11)", () => {
  it("J8: lists name, dharma name, email and time of each request", async () => {
    await request(A, NEWBIE, "Nguyễn Văn Mới", "Diệu Mới");
    await request(B, "other@example.com", "Người Của B");
    const html = await (await get(`/don-vi/${A}/yeu-cau`, await login(MANAGER))).text();
    for (const s of ["Nguyễn Văn Mới", "Diệu Mới", NEWBIE, "Gửi hôm nay", "Duyệt", "Từ chối"])
      expect(html).toContain(s);
    expect(html).not.toContain("Người Của B");
  });

  it("J8: approving makes a leader without positions, deletes the request, shows the unit to them", async () => {
    const id = await request(A, NEWBIE, "Nguyễn Văn Mới", "Diệu Mới");
    const res = await post(`/don-vi/${A}/yeu-cau/${id}/duyet`, await login(MANAGER));
    expect(res.status).toBe(303);
    expect(await leaders()).toEqual([
      {
        email: NEWBIE,
        full_name: "Nguyễn Văn Mới",
        dharma_name: "Diệu Mới",
        status: "active",
        is_admin: false,
        positions: 0,
      },
    ]);
    expect(await count()).toBe(0);
    const mine = await (await get("/don-vi-cua-toi", await login(NEWBIE))).text();
    expect(mine).toContain("Đơn vị A");
  });

  it("J8: after approving the list says who joined; after rejecting it says so, naming no one", async () => {
    const cookie = await login(MANAGER);
    const id = await request(A, NEWBIE, "Nguyễn Văn Mới");
    const ok = await post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie);
    const html = await (await get(ok.headers.get("location") ?? "", cookie)).text();
    expect(html).toContain("Đã duyệt Nguyễn Văn Mới");
    const id2 = await request(A, "khac@example.com", "Người Khác");
    const no = await post(`/don-vi/${A}/yeu-cau/${id2}/tu-choi`, cookie);
    expect(no.headers.get("location")).not.toContain("Khac");
    const html2 = await (await get(no.headers.get("location") ?? "", cookie)).text();
    expect(html2).toContain("Đã từ chối yêu cầu");
    expect(html2).not.toContain("Người Khác");
  });

  it("J8: a da-duyet id from another unit shows nothing (row-level security)", async () => {
    const idB = await seedLeader(owner, B, "bb@example.com", { name: "Người Của B" });
    const html = await (
      await get(`/don-vi/${A}/yeu-cau?da-duyet=${idB}`, await login(MANAGER))
    ).text();
    expect(html).not.toContain("Người Của B");
    expect(html).not.toContain("Đã duyệt");
  });

  it("sentAgo counts calendar days in Vietnam time", () => {
    const now = new Date("2026-12-07T10:00:00+07:00");
    expect(sentAgo(new Date("2026-12-07T00:05:00+07:00"), now)).toBe("Gửi hôm nay");
    expect(sentAgo(new Date("2026-12-06T23:55:00+07:00"), now)).toBe("Gửi hôm qua");
    expect(sentAgo(new Date("2026-12-04T09:00:00+07:00"), now)).toBe("Gửi 3 ngày trước");
  });

  it("empty list explains where requests come from and links to the invite page", async () => {
    const html = await (await get(`/don-vi/${A}/yeu-cau`, await login(MANAGER))).text();
    expect(html).toContain("Chưa có yêu cầu nào");
    expect(html).toContain(`/don-vi/${A}/moi`);
  });

  it("J8: rejecting deletes the request and makes no leader; they can ask again", async () => {
    const id = await request(A, NEWBIE);
    await post(`/don-vi/${A}/yeu-cau/${id}/tu-choi`, await login(MANAGER));
    expect(await count()).toBe(0);
    expect(await leaders()).toEqual([]);
  });

  it("J10: a second approve or reject of the same request changes nothing and says it was handled", async () => {
    const id = await request(A, NEWBIE);
    const cookie = await login(MANAGER);
    await post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie);
    const again = await post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie);
    expect(await (await get(again.headers.get("location") ?? "", cookie)).text()).toContain(
      "Yêu cầu này đã được xử lý",
    );
    const rej = await post(`/don-vi/${A}/yeu-cau/${id}/tu-choi`, cookie);
    expect(await (await get(rej.headers.get("location") ?? "", cookie)).text()).toContain(
      "Yêu cầu này đã được xử lý",
    );
    expect(await leaders()).toHaveLength(1);
  });

  it("J10: two approvals racing give one leader record", async () => {
    const id = await request(A, NEWBIE);
    const cookie = await login(MANAGER);
    await Promise.all([
      post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie),
      post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie),
    ]);
    expect(await leaders()).toHaveLength(1);
  });

  it("J9: a request older than 30 days is not listed and cannot be approved", async () => {
    const id = await request(A, NEWBIE, "Quá Hạn");
    await owner.query(`update join_request set created_at = now() - interval '31 days'`);
    const cookie = await login(MANAGER);
    expect(await (await get(`/don-vi/${A}/yeu-cau`, cookie)).text()).not.toContain("Quá Hạn");
    await post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie);
    expect(await leaders()).toEqual([]);
  });

  it("J11: the pending count shows on Quản lý đơn vị (home row and its Yêu cầu tham gia row), nothing when there is none", async () => {
    const cookie = await login(MANAGER);
    const none = await (await get(`/don-vi/${A}/`, cookie)).text();
    expect(none).not.toContain("chờ duyệt");
    await request(A, NEWBIE);
    await request(A, "n2@example.com");
    await request(B, "n3@example.com");
    const home = await (await get(`/don-vi/${A}/`, cookie)).text();
    expect(home).toMatch(/Quản lý đơn vị[\s\S]*?>2</);
    const manage = await (await get(`/don-vi/${A}/quan-ly`, cookie)).text();
    expect(manage).toMatch(/Yêu cầu tham gia[\s\S]*?2 người đang chờ duyệt[\s\S]*?>2</);
    expect(manage).toContain(`/don-vi/${A}/yeu-cau`);
  });

  it("P11: a leader without a manager right is denied the page and every post; no button", async () => {
    const id = await request(A, NEWBIE);
    const cookie = await login(PLAIN);
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(403);
    expect((await post(`/don-vi/${A}/yeu-cau/${id}/duyet`, cookie)).status).toBe(403);
    expect((await post(`/don-vi/${A}/yeu-cau/${id}/tu-choi`, cookie)).status).toBe(403);
    expect(await count()).toBe(1);
    expect(await (await get(`/don-vi/${A}/`, cookie)).text()).not.toContain("/yeu-cau");
  });

  it("I1: a request id of unit B under A's URL is handled like a missing one, even for a manager of both", async () => {
    const idB = await request(B, NEWBIE);
    const cookie = await login(MANAGER);
    const missing = await post(`/don-vi/${A}/yeu-cau/${crypto.randomUUID()}/duyet`, cookie);
    for (const act of ["duyet", "tu-choi"]) {
      const res = await post(`/don-vi/${A}/yeu-cau/${idB}/${act}`, cookie);
      expect(res.status).toBe(missing.status);
      expect(await res.text()).toBe(await missing.text());
    }
    expect(await count(B)).toBe(1);
    expect(await leaders(B)).toEqual([]);
  });
});

describe("purge_expired (J9)", () => {
  it("deletes requests older than 30 days and expired sessions, in every unit, keeps the rest", async () => {
    await request(A, "old@example.com");
    await request(B, "old2@example.com");
    await request(A, "new@example.com");
    await owner.query(
      `update join_request set created_at = now() - interval '31 days' where email like 'old%'`,
    );
    await owner.query(`select session_create('live', 'a@b.vn'), session_create('dead', 'a@b.vn')`);
    await owner.query(
      `update session set expires_at = now() - interval '1 day' where token_hash = 'dead'`,
    );
    const appDb = await connect(APP_URL);
    try {
      await appDb.query(`select purge_expired()`);
    } finally {
      await appDb.end();
    }
    expect(
      (await owner.query(`select email from join_request order by email`)).rows.map((r) => r.email),
    ).toEqual(["new@example.com"]);
    expect((await owner.query(`select token_hash from session`)).rows).toEqual([
      { token_hash: "live" },
    ]);
  });
});
