import { readFileSync } from "node:fs";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { GUIDE } from "../src/guide-content";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, cookie = "") =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);
const SLUGS = [
  "bat-dau",
  "huynh-truong",
  "doan-sinh",
  "ho-so",
  "nhap-excel",
  "sinh-hoat",
  "tro-ly-ai",
  "xuat-va-xoa-du-lieu",
  "tro-ly-ai",
  "gop-y-bao-loi",
  "hoi-dap",
];
const pages = ["/huong-dan", ...GUIDE.map((a) => `/huong-dan/${a.slug}`)];

let owner: pg.Client;
let cookie = "";
beforeAll(async () => {
  owner = await connect(OWNER_URL);
  await resetUnits(owner);
  await seedLeader(owner, await seedUnit(owner, "Đơn vị Thử"), "hd@example.com");
  const res = await call("/dang-nhap-thu-nghiem?email=hd@example.com");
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

const html = async (path: string, ck = "") => (await call(path, ck)).text();
const hrefs = (h: string) => [...h.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1] as string);

describe("user guide (spec 010)", () => {
  it("A1: logged out, index and every article are 200 without redirect", async () => {
    for (const p of pages) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(res.headers.get("location"), p).toBeNull();
    }
  });

  it("A1: unknown slug is a 404 page with a way back", async () => {
    const res = await call("/huong-dan/khong-co");
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('href="/huong-dan"');
  });

  it("A2: logged in, the header of every kind of page has Hướng dẫn, logged out has no menu", async () => {
    for (const p of ["/", "/don-vi-cua-toi", "/gop-y", "/huong-dan"]) {
      const h = await html(p, cookie);
      expect(h, p).toMatch(/<a href="\/huong-dan"[^>]*>\s*Hướng dẫn\s*<\/a>/);
      expect(h, p).toContain("Khác");
    }
    expect(await html("/huong-dan")).not.toContain('id="more-menu"');
  });

  it("A2: Góp ý and Đăng xuất are in the Khác menu, and a click outside closes it", async () => {
    const h = await html("/huong-dan", cookie);
    const menu = h.slice(h.indexOf('<details id="more-menu"'), h.indexOf("</details>"));
    expect(menu).toContain('id="feedback-link"');
    expect(menu).toContain(">Đăng xuất<");
    expect(h).toContain("d.contains(e.target)"); // the closing script
  });

  it("A3: the intro page links to the guide, logged out and in", async () => {
    for (const ck of ["", cookie]) expect(hrefs(await html("/", ck))).toContain("/huong-dan");
  });

  it("A4: index has one link per article with its title and summary", async () => {
    const h = await html("/huong-dan");
    for (const a of GUIDE) {
      expect(h).toContain(`href="/huong-dan/${a.slug}"`);
      expect(h).toContain(a.title);
      expect(h).toContain(a.summary);
    }
    expect(h).toContain('aria-label="Tìm bài hướng dẫn"');
    expect(h).toContain("Tìm bài hướng dẫn, ví dụ: Excel");
  });

  it("A6: every article links to the index; neighbours are the right ones", async () => {
    for (const [i, a] of GUIDE.entries()) {
      const h = await html(`/huong-dan/${a.slug}`);
      expect(h).toContain("Về mục lục");
      const prev = GUIDE[i - 1];
      const next = GUIDE[i + 1];
      expect(h.includes("Bài trước")).toBe(!!prev);
      expect(h.includes("Bài sau")).toBe(!!next);
      if (prev) expect(h).toContain(`href="/huong-dan/${prev.slug}"`);
      if (next) expect(h).toContain(`href="/huong-dan/${next.slug}"`);
    }
  });

  it("A7: the articles exist (the eight of the spec, plus ho-so from spec 009), each with at least one step", () => {
    expect(GUIDE.map((a) => a.slug)).toEqual(SLUGS);
    for (const a of GUIDE) expect(a.steps.length, a.slug).toBeGreaterThan(0);
  });

  it("A7: each article page shows its steps as a numbered list", async () => {
    for (const a of GUIDE) {
      const h = await html(`/huong-dan/${a.slug}`);
      expect(h.match(/<li>/g)?.length, a.slug).toBeGreaterThanOrEqual(a.steps.length);
    }
  });

  it("A8: every actor label is in actors.md; each article says who can do it", async () => {
    const actors = readFileSync("docs/domain/actors.md", "utf8");
    for (const a of GUIDE) {
      if (a.who !== "all") for (const w of a.who) expect(actors, `${a.slug}: ${w}`).toContain(w);
      expect(await html(`/huong-dan/${a.slug}`), a.slug).toContain("Ai làm được");
    }
  });

  it("A9: Vietnamese page, no English UI words", async () => {
    for (const p of pages) {
      const h = await html(p);
      expect(h, p).toContain('<html lang="vi">');
      const text = h
        .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
        .replace(/<[^>]+>/g, " ")
        .toLowerCase();
      for (const w of ["login", "logout", "submit", "cancel", "dashboard", "settings", "click"])
        expect(text, `${p}: ${w}`).not.toMatch(new RegExp(`\\b${w}\\b`));
    }
  });

  it("A10: every page says it is not an official product", async () => {
    for (const p of [...pages, "/huong-dan/khong-co"])
      expect(await html(p), p).toContain("không phải sản phẩm chính thức");
  });

  it("A11: images have alt, lazy, size, own path; text has no email, phone or real name", async () => {
    let seen = 0;
    for (const p of pages) {
      const h = await html(p);
      for (const img of h.match(/<img [^>]*>/g) ?? []) {
        seen++;
        expect(img).toMatch(/src="\/img\/huong-dan\/[\w.-]+\.jpg"/);
        expect(img).toMatch(/alt="[^"]{10,}"/);
        expect(img).toContain('loading="lazy"');
        expect(img).toMatch(/width="\d+"/);
        expect(img).toMatch(/height="\d+"/);
      }
      const text = h.replace(/<[^>]+>/g, " ");
      expect(text, p).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
      expect(text, p).not.toMatch(/(?<!\d)0\d{9,10}(?!\d)/);
    }
    expect(seen).toBeGreaterThanOrEqual(4);
  });

  it("A14: every link is a fragment with its id or an existing route", async () => {
    const seen = new Set<string>();
    for (const p of pages) {
      const h = await html(p);
      for (const href of hrefs(h)) {
        if (href.startsWith("#")) {
          expect(h, `${p} ${href}`).toContain(`id="${href.slice(1)}"`);
          continue;
        }
        if (href.startsWith("http") || seen.has(href)) continue;
        seen.add(href);
        const res = await call(href.split("?")[0] as string);
        // Google login answers 503 here (no Google settings in tests): exists, just not configured.
        expect(res.status, `${p} -> ${href}`).not.toBe(404);
        expect(res.status, `${p} -> ${href}`).toBeLessThan(
          href === "/dang-nhap/google" ? 600 : 400,
        );
      }
    }
  });
});
