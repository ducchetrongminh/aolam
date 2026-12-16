import { readFileSync } from "node:fs";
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

const strip = (h: string) =>
  h.replace(
    /<a [^>]*>(?:<svg.*?<\/svg>)?(Đăng nhập bằng Google|Đăng ký tài khoản|Đăng nhập bằng email|Đơn vị của tôi)<\/a>/gs,
    "",
  );

describe("intro page (spec 004)", () => {
  it("A1: logged out sees sections 1–7 and the Google button, not the unit button", async () => {
    const res = await call("/");
    const h = await res.text();
    expect(res.status).toBe(200);
    for (const t of [
      "Sổ sách của đơn vị, để Áo Lam lo",
      "Mọi việc của đơn vị, trong tầm tay",
      "Các em Đoàn sinh và quý phụ huynh không cần đăng nhập",
      "Dữ liệu của đơn vị, chỉ của đơn vị",
      "Bắt đầu thế nào",
      "không phải sản phẩm chính thức",
      "Điều khoản về dữ liệu",
      "Mã nguồn mở",
    ])
      expect(h, t).toContain(t);
    expect(h).toContain('href="/dang-nhap/google"');
    expect(h).toContain(">Đăng nhập bằng Google<");
    expect(h).not.toContain("/vao-don-vi");
    expect(h).toContain('href="/dieu-khoan"'); // A7
  });

  it("A2/A6: logged in sees the same page, no redirect, only the main button differs", async () => {
    const out = await (await call("/")).text();
    await seedLeader(owner, await seedUnit(owner, "Đơn vị Bí Mật"), "ht@example.com", {
      name: "Người Bí Mật",
    });
    const res = await call("/", await login("ht@example.com"));
    const inn = await res.text();
    expect(res.status).toBe(200);
    expect(inn).toContain('href="/vao-don-vi"');
    expect(inn).not.toContain(">Đăng nhập bằng Google<");
    expect(inn).not.toContain("Đơn vị Bí Mật");
    expect(inn).not.toContain("Người Bí Mật");
    // Same body once the header menu and the main button are taken out.
    const body = (h: string) => strip(h.slice(h.indexOf("<main"), h.indexOf("</main>")));
    expect(body(inn)).toBe(body(out));
  });

  it("A5: the unofficial line is above the main button and in the footer", async () => {
    const h = await (await call("/")).text();
    expect(h.indexOf("không phải sản phẩm chính thức")).toBeLessThan(
      h.indexOf("Đăng nhập bằng Google"),
    );
    expect(h.match(/không phải sản phẩm chính thức/g)?.length).toBe(2);
    expect(await (await call("/dang-nhap")).text()).toContain("không phải sản phẩm chính thức");
  });

  it("A9: images are our own files with Vietnamese alt, lazy and sized", async () => {
    const h = await (await call("/")).text();
    const img = h.match(/<img [^>]*>/)?.[0] ?? "";
    expect(img).toMatch(/src="\/img\/[^"]+\.png"/);
    expect(img).toMatch(/alt="[^"]{10,}"/);
    expect(img).toContain('loading="lazy"');
    expect(img).toMatch(/width="\d+"/);
    expect(img).toMatch(/height="\d+"/);
  });

  it("A10: nothing from outside, no new cookie", async () => {
    const res = await call("/");
    const h = await res.text();
    const urls = [...h.matchAll(/(?:href|src|srcset)="(https?:[^"]+)"/g)].map((m) => m[1]);
    expect(urls).toEqual(["https://github.com/ducchetrongminh/aolam"]);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("A12: a card for every feature, no animation or script", async () => {
    const h = await (await call("/")).text();
    for (const t of [
      "Nhờ trợ lý AI làm giúp",
      "Danh sách Đoàn sinh và Huynh trưởng",
      "Nhập từ Excel hoặc CSV",
      "Điểm danh hằng tuần và hoạt động",
      "Khí mãnh của đơn vị",
      "Lưu tệp trên Google Drive",
      "Xuất hồ sơ và dữ liệu",
      "Phân quyền theo chức vụ",
    ])
      expect(h, t).toContain(t);
    expect(h).not.toMatch(/animate-|transition-transform|<script/);
  });

  it("A13: share preview is our own 1200x630 image, Vietnamese title and description", async () => {
    const h = await (await call("/")).text();
    expect(h).toContain('property="og:image" content="http://localhost/img/og-ao-lam.png"');
    expect(h).toContain('property="og:image:width" content="1200"');
    expect(h).toContain('property="og:image:height" content="630"');
    expect(h).toMatch(/property="og:title" content="Áo Lam: [^"]+"/);
    expect(h).toMatch(/property="og:description" content="[^"]{20,}"/);
    const png = readFileSync("public/img/og-ao-lam.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("A11: no word 'nhóm'", async () => {
    expect((await (await call("/")).text()).toLowerCase()).not.toMatch(/\bnhóm\b/);
  });
});
