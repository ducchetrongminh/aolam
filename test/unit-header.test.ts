import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// gh #112: inside a unit the header shows the unit's name (to its home) and "Về dự án".
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, cookie = "") =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);

let owner: pg.Client;
let cookie = "";
let unitId = 0;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Đơn vị Header");
  await seedLeader(owner, unitId, "hdr@example.com");
  const res = await call("/dang-nhap-thu-nghiem?email=hdr@example.com");
  cookie =
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? "";
});
afterAll(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  await owner.end();
});

const header = async (path: string) => {
  const h = await (await call(path, cookie)).text();
  return h.slice(h.indexOf("<header"), h.indexOf("</header>"));
};

describe("unit header (gh #112)", () => {
  it("unit page: name links to unit home, menu has Về dự án", async () => {
    const h = await header(`/don-vi/${unitId}/thong-tin`);
    expect(h).toContain(`href="/don-vi/${unitId}"`);
    expect(h).toContain("Đơn vị Header");
    expect(h).toContain("Về dự án");
    expect(h).toContain("Hướng dẫn");
    expect(h).not.toContain(">Đơn vị<");
  });

  it("project page: header as before", async () => {
    const h = await header("/huong-dan");
    expect(h).toContain("Áo Lam");
    expect(h).not.toContain("Về dự án");
  });

  it("no dead ends: 404, bad invite link, Tệp page all lead somewhere", async () => {
    const nf = await call("/khong-co-trang-nay", cookie);
    expect(nf.status).toBe(404);
    expect(await nf.text()).toContain("Về trang chính");
    const bad = await call("/tham-gia/khong-co", cookie);
    expect(bad.status).toBe(404);
    expect(await bad.text()).toContain("Về trang chính");
    const tep = await (await call(`/don-vi/${unitId}/tep`, cookie)).text();
    expect(tep).toContain("Về trang đơn vị");
  });
});
