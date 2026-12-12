import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { DEFAULT_INTRO } from "../src/unit-home-rules";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedLeader,
  seedUnit,
} from "./helpers";

// Spec 015 through the app: intro line, home numbers, chart, Sắp tới, tiles, Quản lý đơn vị.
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

const MGR = "mgr@example.com"; // Thư ký: a manager
const PLAIN = "plain@example.com"; // Huynh trưởng, no position
const OTHER = "other@example.com"; // Gia trưởng of unit B
let A: number;
let B: number;

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MGR, { name: "Nguyễn Văn An", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN, { name: "Lê Thị Bình" });
  await seedLeader(owner, B, OTHER, { positions: ["unit_head"] });
});

/** The Thông tin đơn vị form as a browser would send it, with `over` changed. */
async function infoForm(cookie: string, over: Form = {}): Promise<Form> {
  const html = await text(`/don-vi/${A}/thong-tin`, cookie);
  const val = (n: string) => html.match(new RegExp(`name="${n}"[^>]*value="([^"]*)"`))?.[1] ?? "";
  return {
    name: val("name"),
    templeName: val("templeName"),
    address: val("address"),
    meetingWeekday: "7",
    intro: "",
    ...over,
  };
}
const introOnDb = async (id = A) =>
  (await owner.query(`select intro from unit where id = $1`, [id])).rows[0]?.intro as string | null;
const introField = (html: string) =>
  html.match(/<textarea[^>]*name="intro"[^>]*>([\s\S]*?)<\/textarea>/)?.[1];

describe("T1: Giới thiệu đơn vị on Thông tin đơn vị", () => {
  it("a unit that never set it shows the default in the field; the database holds null", async () => {
    const cookie = await login(MGR);
    expect(introField(await text(`/don-vi/${A}/thong-tin`, cookie))).toBe(DEFAULT_INTRO);
    expect(await introOnDb()).toBeNull();
  });

  it("the field has its label, the helper line and a character counter", async () => {
    const html = await text(`/don-vi/${A}/thong-tin`, await login(MGR));
    expect(html).toContain("Giới thiệu đơn vị");
    expect(html).toContain("Hiện ở đầu trang chủ đơn vị.");
    expect(html).toContain("/120");
    expect(html).not.toContain("Xóa hết"); // PO: no explanation of the empty case
  });

  it("a manager saves it through the app role (column grant) and it comes back", async () => {
    const cookie = await login(MGR);
    const res = await post(
      `/don-vi/${A}/thong-tin`,
      cookie,
      await infoForm(cookie, { intro: "Tu học và vui chơi" }),
    );
    expect(res.status).toBe(303);
    expect(await introOnDb()).toBe("Tu học và vui chơi");
    expect(introField(await text(`/don-vi/${A}/thong-tin`, cookie))).toBe("Tu học và vui chơi");
  });

  it("markup is shown as text, never run", async () => {
    const cookie = await login(MGR);
    await post(`/don-vi/${A}/thong-tin`, cookie, await infoForm(cookie, { intro: "<b>đậm</b>" }));
    const html = await text(`/don-vi/${A}/thong-tin`, cookie);
    expect(introField(html)).toBe("&lt;b&gt;đậm&lt;/b&gt;");
    expect(html).not.toContain("<b>đậm</b>");
  });

  it("emptied and saved stores '' (not null) and stays empty", async () => {
    const cookie = await login(MGR);
    await post(`/don-vi/${A}/thong-tin`, cookie, await infoForm(cookie, { intro: "  \n " }));
    expect(await introOnDb()).toBe("");
    expect(introField(await text(`/don-vi/${A}/thong-tin`, cookie))).toBe("");
  });

  it("120 characters save, 121 are refused with the typed text kept", async () => {
    const cookie = await login(MGR);
    const ok = await post(
      `/don-vi/${A}/thong-tin`,
      cookie,
      await infoForm(cookie, { intro: "ễ".repeat(120) }),
    );
    expect(ok.status).toBe(303);
    const long = "ế".repeat(121);
    const bad = await post(
      `/don-vi/${A}/thong-tin`,
      cookie,
      await infoForm(cookie, { intro: long }),
    );
    expect(bad.status).toBe(400);
    const html = await bad.text();
    expect(html).toContain("Giới thiệu dài quá 120 ký tự");
    expect(introField(html)).toBe(long);
    expect(await introOnDb()).toBe("ễ".repeat(120)); // the refused one did not overwrite
  });

  it("the database itself refuses more than 120 characters", async () => {
    await expect(
      owner.query(`update unit set intro = $1 where id = $2`, ["a".repeat(121), A]),
    ).rejects.toThrow();
  });

  it("a Huynh trưởng who is not a manager cannot open or post it", async () => {
    const mgr = await login(MGR);
    const form = await infoForm(mgr, { intro: "Của người lạ" });
    const plain = await login(PLAIN);
    expect((await get(`/don-vi/${A}/thong-tin`, plain)).status).not.toBe(200);
    const res = await post(`/don-vi/${A}/thong-tin`, plain, form);
    expect(res.status).not.toBe(303);
    expect(await introOnDb()).toBeNull();
  });

  it("another unit's manager cannot write it", async () => {
    const other = await login(OTHER);
    const res = await post(`/don-vi/${A}/thong-tin`, other, {
      name: "x",
      templeName: "x",
      address: "x",
      meetingWeekday: "7",
      intro: "hack",
    });
    expect(res.status).not.toBe(200);
    expect(await introOnDb()).toBeNull();
  });
});
