import { expect, type Page } from "@playwright/test";

/** G1: no horizontal scroll; every link and button at least 44×44px. */
export async function checkPhoneLayout(page: Page) {
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(scrolls, "horizontal scroll").toBe(false);
  for (const el of await page.locator("a, button, input, select, textarea").all()) {
    const box = await el.boundingBox();
    expect(box?.width, (await el.textContent()) ?? "").toBeGreaterThanOrEqual(44);
    expect(box?.height, (await el.textContent()) ?? "").toBeGreaterThanOrEqual(44);
  }
}
