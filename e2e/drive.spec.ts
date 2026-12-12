import { expect, type Page, test } from "@playwright/test";
import pg from "pg";
import { connectDrive, fakeDrive, newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 013 through the browser, against the fake Drive (e2e/fake-drive-server.ts): browse, new
// folder, upload a photo (compressed) and a scan PDF (compressed, then "Giữ bản gốc"), view,
// rename, delete, backup. Layout at 360 and 1280 on every page. The Google sign-in dance is not
// run here (tests/drive-connect covers it); the unit is seeded as connected. Fake data only.

type Sent = { id: string; size: number };

async function setup(
  browser: import("@playwright/test").Browser,
  testInfo: import("@playwright/test").TestInfo,
  tag: string,
) {
  const p = testInfo.project.name;
  const MGR = `e2e-drv-${tag}-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Tệp ${tag} ${p}`, crypto.randomUUID(), MGR],
  );
  await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
  const member = (await db.query(`select member_id from account where email = $1`, [MGR])).rows[0]
    ?.member_id as number;
  await connectDrive(db, id, member);
  const page = await (await browser.newContext(testInfo.project.use)).newPage();
  const sent: Sent[] = [];
  // The browser's upload goes to Google: answer it here and tell the fake the file is complete.
  await page.route("https://upload.fake/**", async (r) => {
    const sessionId = new URL(r.request().url()).pathname.split("/").pop() ?? "";
    const size = r.request().postDataBuffer()?.length ?? 0;
    await fakeDrive("finish", { id: sessionId, size });
    sent.push({ id: sessionId, size });
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ id: sessionId }),
    });
  });
  await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
  return {
    page,
    db,
    id,
    sent,
    done: () => db.query(`delete from unit where id = $1`, [id]).then(() => db.end()),
  };
}

const noisyPhoto = (page: Page, name: string) =>
  page.evaluate(async (n) => {
    const c = document.createElement("canvas");
    c.width = 3000;
    c.height = 2000;
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    for (let i = 0; i < 600; i++) {
      g.fillStyle = `hsl(${i * 7},70%,50%)`;
      g.fillRect(Math.random() * 3000, Math.random() * 2000, 300, 300);
    }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.98));
    const dt = new DataTransfer();
    dt.items.add(new File([blob as Blob], n, { type: "image/jpeg" }));
    const input = document.getElementById("du-file") as HTMLInputElement;
    input.files = dt.files;
    input.dispatchEvent(new Event("change"));
    return (blob as Blob).size;
  }, name);

test("Tệp: browse, new folder, upload photo, view, rename, delete", async ({
  browser,
}, testInfo) => {
  const t = await setup(browser, testInfo, "a");
  const { page, id } = t;
  try {
    await page.goto(`/don-vi/${id}/tep`);
    await expect(page.getByRole("heading", { name: "Tệp" })).toBeVisible();
    await checkPhoneLayout(page);

    // Open Khác (made on Drive on first visit), make a folder inside.
    await page.goto(`/don-vi/${id}/tep/di/unit/khac`);
    await expect(page.getByRole("heading", { name: "Khác" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Tạo thư mục" }).click();
    await page.getByLabel("Tên thư mục").fill("Họp năm 2026");
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Tạo thư mục" }).click();
    await page.getByRole("link", { name: "Họp năm 2026" }).click(); // back in Khác, open it
    await expect(page.getByRole("heading", { name: "Họp năm 2026" })).toBeVisible();

    // Upload a big photo: it shrinks in the browser before it leaves.
    await page.getByRole("link", { name: "Tải lên" }).first().click();
    await checkPhoneLayout(page);
    const original = await noisyPhoto(page, "IMG_2031.jpg");
    await expect(page.locator('[data-act="upload"]')).toBeVisible();
    await checkPhoneLayout(page);
    await page.locator('[data-act="upload"]').click();
    await expect(page.locator('[data-s="done"]:not([hidden])')).toBeVisible();
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]?.size).toBeLessThan(original);
    await checkPhoneLayout(page);

    // It is in the folder; open it.
    await page.goto(`/don-vi/${id}/tep/di/unit/khac`);
    await page.getByRole("link", { name: "Họp năm 2026" }).click();
    await expect(page.locator("a:visible", { hasText: /IMG_2031/ })).toBeVisible();
    await checkPhoneLayout(page);
    await page
      .getByRole("link", { name: /IMG_2031/ })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: /IMG_2031/ })).toBeVisible();
    await checkPhoneLayout(page);

    // Rename, then delete the file.
    await page.getByRole("link", { name: "Đổi tên" }).click();
    await page.getByLabel("Tên file").fill("Ảnh buổi họp");
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Đổi tên" }).click();
    await expect(page.getByRole("heading", { name: /Ảnh buổi họp/ })).toBeVisible();
    await page.getByRole("link", { name: "Xóa", exact: true }).click();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Xóa file" }).click();
    await expect(page.locator("a:visible", { hasText: /Ảnh buổi họp/ })).toHaveCount(0);

    // A folder with something inside: the delete confirm needs a tick.
    await page.getByRole("link", { name: "Tạo thư mục" }).first().click();
    await page.getByLabel("Tên thư mục").fill("Phụ lục");
    await page.getByRole("button", { name: "Tạo thư mục" }).click();
    await page.getByRole("link", { name: "Xóa thư mục" }).click();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Xóa thư mục" }).click();
    await expect(page.getByRole("heading", { name: "Xóa thư mục?" })).toBeVisible(); // not ticked: stays
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Xóa thư mục" }).click();
    await expect(page.getByRole("heading", { name: "Khác" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Họp năm 2026" })).toHaveCount(0);
  } finally {
    await t.done();
  }
});

test("Tệp: scan PDF is compressed, 'Giữ bản gốc' sends the original", async ({
  browser,
}, testInfo) => {
  const t = await setup(browser, testInfo, "b");
  const { page, id } = t;
  try {
    const make = () =>
      page.evaluate(async () => {
        const url = "/pdf-assemble.js";
        const { photosToPdf } = await import(/* @vite-ignore */ url);
        const page1 = async () => {
          const c = document.createElement("canvas");
          c.width = 1700;
          c.height = 2200;
          const g = c.getContext("2d") as CanvasRenderingContext2D;
          for (let i = 0; i < 500; i++) {
            g.fillStyle = `hsl(${i * 11},60%,${40 + (i % 30)}%)`;
            g.fillRect(Math.random() * 1700, Math.random() * 2200, 200, 200);
          }
          const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.98));
          return { blob: blob as Blob, width: 1700, height: 2200 };
        };
        const pdf = await photosToPdf([1, 2], page1, "Giay-to.pdf");
        const dt = new DataTransfer();
        dt.items.add(pdf);
        const input = document.getElementById("du-file") as HTMLInputElement;
        input.files = dt.files;
        input.dispatchEvent(new Event("change"));
        return pdf.size;
      });

    await page.goto(`/don-vi/${id}/tep/di/unit/khac`);
    await page.getByRole("link", { name: "Tải lên" }).first().click();
    const original = await make();
    await expect(page.getByText(/Đã nén/)).toBeVisible({ timeout: 60_000 });
    await checkPhoneLayout(page);
    await page.locator('[data-act="upload"]').click();
    await expect(page.locator('[data-s="done"]:not([hidden])')).toBeVisible();
    expect(t.sent[0]?.size).toBeLessThan(original);

    // Again, but keep the original.
    await page.locator('[data-act="more"]').click();
    const original2 = await make();
    await expect(page.getByText(/Đã nén/)).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: /^Giữ bản gốc/ }).click();
    await expect(page.locator('[data-f="pdf-state"]')).toHaveText("Giữ bản gốc.");
    await page.locator('[data-act="upload"]').click();
    await expect(page.locator('[data-s="done"]:not([hidden])')).toBeVisible();
    expect(t.sent[1]?.size).toBe(original2);
  } finally {
    await t.done();
  }
});

test("Tệp: backup to Drive from the export page", async ({ browser }, testInfo) => {
  const t = await setup(browser, testInfo, "c");
  const { page, id } = t;
  try {
    await page.goto(`/don-vi/${id}/xuat-du-lieu`);
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Lưu bản sao lưu lên Drive" }).click();
    await expect(page.getByText("✓ Đã lưu lên Drive")).toBeVisible();
    await checkPhoneLayout(page);
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]?.size).toBeGreaterThan(0);
    await expect(page.getByRole("link", { name: "Mở tệp" })).toHaveAttribute(
      "href",
      /^https:\/\/drive\.google\.com\/file\/d\//,
    );
    // It sits in Hành chính › Sao lưu.
    await page.goto(`/don-vi/${id}/tep/di/unit/sao_luu`);
    await expect(page.getByRole("link", { name: /^Sao-luu-/ }).first()).toBeVisible();
  } finally {
    await t.done();
  }
});
