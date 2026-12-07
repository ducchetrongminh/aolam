import { expect, test } from "@playwright/test";

// G1: phone layout. Add each new screen's path here as it is built.
const screens = ["/", "/dang-nhap"];

for (const path of screens) {
  test(`phone layout of ${path}`, async ({ page }) => {
    await page.goto(path);
    const scrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(scrolls, "horizontal scroll").toBe(false);
    for (const el of await page.locator("a, button, input, select, textarea").all()) {
      const box = await el.boundingBox();
      expect(box?.width, (await el.textContent()) ?? "").toBeGreaterThanOrEqual(44);
      expect(box?.height, (await el.textContent()) ?? "").toBeGreaterThanOrEqual(44);
    }
  });
}
