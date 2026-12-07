import { describe, expect, it } from "vitest";
import { app } from "../src/app";

const env = { DATABASE_URL: "postgres://aolam_app:x@localhost:5432/aolam" };

describe("app", () => {
  it("serves the Vietnamese home page with the unofficial notice", async () => {
    const res = await app.request("/", {}, env);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('<html lang="vi">');
    expect(html).toContain("không phải sản phẩm chính thức");
  });

  it("fails clearly when a binding is missing", async () => {
    const res = await app.request("/", {}, {});
    expect(res.status).toBe(500);
  });
});
