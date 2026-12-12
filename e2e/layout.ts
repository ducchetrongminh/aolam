import { expect, type Page } from "@playwright/test";

/** G1: no horizontal scroll; every link and button at least 44×44px. */
export async function checkPhoneLayout(page: Page) {
  // A link can be "visible" before the stylesheet has applied (seen on slow CI: a 17px logo).
  await page.waitForLoadState("load");
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(scrolls, "horizontal scroll").toBe(false);
  for (const el of await page
    .locator("a, button, input:not([type=hidden]), select, textarea")
    .all()) {
    if (!(await el.isVisible())) continue; // e.g. the Share button where the browser cannot share
    // A checkbox, a radio or a styled file field is tapped through its label, so the label's box
    // is the tap target.
    const type = await el.getAttribute("type");
    const target =
      type === "checkbox" || type === "radio" || type === "file"
        ? el.locator("xpath=ancestor::label")
        : el;
    const box = await target.boundingBox();
    const what = await el.evaluate((n) => n.outerHTML.slice(0, 100));
    expect(box?.width, what).toBeGreaterThanOrEqual(44);
    expect(box?.height, what).toBeGreaterThanOrEqual(44);
  }
}

/** From the unit home to "Quản lý đơn vị" (spec 015): the rarely used pages live there. */
export async function openManage(page: Page) {
  await page.getByRole("link", { name: "Quản lý đơn vị" }).click();
  await expect(page.getByRole("heading", { name: "Quản lý đơn vị" })).toBeVisible();
}
