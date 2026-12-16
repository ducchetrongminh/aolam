import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, cookie = "") =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});
beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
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

describe("donate by QR (spec 018)", () => {
  it("home page shows the QR block, with alt text", async () => {
    for (const cookie of ["", await loggedIn()]) {
      const h = await (await call("/", cookie)).text();
      expect(h).toContain("Ủng hộ Áo Lam");
      expect(h).toMatch(/<img [^>]*src="\/img\/ung-ho-qr\.jpg"[^>]*alt="Mã QR VietQR[^"]*"/);
    }
  });

  it("/ung-ho is public: QR, voluntary and unofficial wording, no cookie, nothing from outside", async () => {
    const res = await call("/ung-ho");
    const h = await res.text();
    expect(res.status).toBe(200);
    expect(h).toContain('src="/img/ung-ho-qr.jpg"');
    expect(h).toContain("Hoàn toàn tự nguyện");
    expect(h).toContain("không phải sản phẩm chính thức");
    expect(res.headers.getSetCookie()).toEqual([]);
    expect([...h.matchAll(/(?:href|src|srcset)="(https?:[^"]+)"/g)]).toEqual([]);
  });

  it("the QR image is a file of the app", async () => {
    const { statSync } = await import("node:fs");
    expect(statSync("public/img/ung-ho-qr.jpg").size).toBeGreaterThan(1000);
  });

  it("logged-in menu 'Khác' links to /ung-ho; logged out has no menu", async () => {
    const h = await (await call("/ung-ho", await loggedIn())).text();
    expect(h).toMatch(/<a href="\/ung-ho"[^>]*>\s*Ủng hộ\s*<\/a>/);
    expect(await (await call("/dieu-khoan")).text()).not.toContain('id="more-menu"');
  });

  it("footer of pages with a footer links to /ung-ho", async () => {
    expect(await (await call("/dang-nhap")).text()).toContain('href="/ung-ho"');
    expect(await (await call("/")).text()).toContain('href="/ung-ho"');
  });

  it("no nag: a unit page has no donate block", async () => {
    const unit = await seedUnit(owner, "Đơn vị thử");
    await seedLeader(owner, unit, "ht2@example.com");
    const h = await (await call(`/don-vi/${unit}`, await login("ht2@example.com"))).text();
    expect(h).not.toContain("ung-ho-qr.jpg");
    expect(h).not.toContain("Hoàn toàn tự nguyện");
  });

  async function loggedIn() {
    const unit = await seedUnit(owner, "Đơn vị thử");
    await seedLeader(owner, unit, "ht@example.com");
    return login("ht@example.com");
  }
});
