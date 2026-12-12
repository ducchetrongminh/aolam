import { expect, type Page, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 008 through the browser: the header link, shrinking images on the page, the bug-report
// data shown before sending and stored, refusals, layout, camera input.
async function setup(testInfo: { project: { name: string } }) {
  const p = testInfo.project.name;
  const email = `e2e-fb-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Góp ý ${p}`, crypto.randomUUID().replaceAll("-", ""), email],
  );
  await seedLeaders(db, id, [{ email, name: "Lê Góp Ý", admin: true }]);
  await db.query(`delete from feedback where unit_id = $1`, [id]);
  return { db, id, email };
}

/** A 4000×3000 photo-like JPEG made in the browser (several MB, far past 1280 px). */
async function bigJpeg(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 4000;
    c.height = 3000;
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    for (let i = 0; i < 6000; i++) {
      g.fillStyle = `hsl(${(i * 7) % 360} 70% ${20 + (i % 60)}%)`;
      g.fillRect((i * 97) % 4000, (i * 61) % 3000, 80 + (i % 90), 60 + (i % 70));
    }
    return c.toDataURL("image/jpeg", 0.95).split(",")[1] ?? "";
  });
  return Buffer.from(b64, "base64");
}

/** Width and height from the JPEG's start-of-frame marker. */
function jpegSize(b: Buffer): { w: number; h: number } {
  let i = 2;
  while (i < b.length) {
    const m = b[i + 1] ?? 0;
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
      return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error("no SOF");
}

test("góp ý with a big photo: shrunk, saved, thanks shown", async ({ page }, testInfo) => {
  const { db, id, email } = await setup(testInfo);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${email}`);
    await page.goto(`/don-vi/${id}`);
    await page.getByText("Khác").click();
    await page.getByRole("link", { name: "Góp ý", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/gop-y\\?tu=%2Fdon-vi%2F${id}$`));
    await expect(page.getByRole("heading", { name: "Góp ý / Báo lỗi" })).toBeVisible();
    // Camera and several files on phones.
    const file = page.locator("input[type=file]");
    await expect(file).toHaveAttribute("accept", "image/*");
    await expect(file).toHaveAttribute("multiple", "");
    await expect(page.getByText("+ Thêm hình")).toBeVisible();
    if (testInfo.project.name === "phone") await checkPhoneLayout(page);

    const photo = await bigJpeg(page);
    expect(photo.length).toBeGreaterThan(500_000);
    await page.getByLabel("Nội dung").fill("Mong có xuất theo tháng");
    await file.setInputFiles({ name: "man-hinh.jpg", mimeType: "image/jpeg", buffer: photo });
    await expect(page.getByText(/→ \d+ KB/)).toBeVisible();
    await expect(page.getByText("+ Thêm hình (còn 2)")).toBeVisible();
    if (testInfo.project.name === "phone") await checkPhoneLayout(page); // with a photo row
    await page.getByRole("button", { name: "Gửi góp ý" }).click();

    await expect(page).toHaveURL(new RegExp(`/don-vi/${id}$`));
    await expect(page.getByRole("status").filter({ hasText: "Đã gửi, cảm ơn" })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Đã gửi, cảm ơn")).toHaveCount(0);

    const f = (await db.query(`select * from feedback where unit_id = $1`, [id])).rows;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ kind: "gop_y", body: "Mong có xuất theo tháng", debug: null });
    const imgs = (
      await db.query(`select bytes from feedback_image where feedback_id = $1`, [f[0].id])
    ).rows;
    expect(imgs).toHaveLength(1);
    const bytes = imgs[0].bytes as Buffer;
    expect(bytes.length).toBeLessThan(photo.length);
    expect(bytes.length).toBeLessThanOrEqual(400_000);
    expect(bytes[0]).toBe(0xff);
    const { w, h } = jpegSize(bytes);
    expect(Math.max(w, h)).toBeLessThanOrEqual(1280);
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});

test("báo lỗi: data shown before sending equals what is stored; no typed text in it", async ({
  page,
}, testInfo) => {
  const { db, id, email } = await setup(testInfo);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${email}`);
    await page.goto(`/don-vi/${id}`);
    // A script error on a unit page, then the report from the next page.
    await page.evaluate(() => {
      setTimeout(() => {
        throw new TypeError("boom-e2e");
      }, 0);
    });
    await page.waitForTimeout(300);
    await page.getByRole("link", { name: "Huynh trưởng", exact: true }).click();
    await page.waitForLoadState("load");
    await page.waitForTimeout(300); // the collector saves the page's requests after load
    await page.getByText("Khác").click();
    await page.getByRole("link", { name: "Góp ý", exact: true }).click();
    await page.getByLabel(/Báo lỗi/).check();
    await expect(page.getByRole("button", { name: "Gửi báo lỗi" })).toBeVisible();
    await expect(page.getByLabel("Mô tả lỗi")).toBeVisible();
    await page.getByLabel("Mô tả lỗi").fill("Nguyễn Thị Bí Mật bấm Lưu không được");
    await page.getByText("Thông tin kèm theo").click();
    const shown = JSON.parse((await page.locator("#debug-view").textContent()) ?? "{}");
    expect(shown.loi_gan_nhat).toMatchObject({
      ten: "TypeError",
      thong_bao: expect.stringContaining("boom-e2e"),
    });
    expect(shown.loi_gan_nhat.stack).toContain("boom-e2e");
    expect(shown.trinh_duyet).toContain("Mozilla");
    expect(shown.yeu_cau_gan_day.length).toBeGreaterThan(0);
    expect(shown.yeu_cau_gan_day.length).toBeLessThanOrEqual(5);
    expect(page.url()).toContain("tu=");
    if (testInfo.project.name === "phone") await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Gửi báo lỗi" }).click();
    await expect(page.getByText("Đã gửi, cảm ơn")).toBeVisible();

    const f = (await db.query(`select * from feedback where unit_id = $1`, [id])).rows[0];
    expect(f.kind).toBe("bao_loi");
    const { phien, ...rest } = f.debug;
    expect(phien).toMatch(/^[0-9a-f]{12}$/);
    expect({ ...rest, gio: undefined }).toEqual({ ...shown, gio: undefined });
    expect(JSON.stringify(f.debug)).not.toContain("Bí Mật");
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});

test("refusals in Vietnamese: 10 MB, a 4th photo, a file that is not a photo; empty text", async ({
  page,
}, testInfo) => {
  const { db, id, email } = await setup(testInfo);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${email}`);
    await page.goto(`/gop-y?tu=/don-vi/${id}`);
    const file = page.locator("input[type=file]");
    await file.setInputFiles({
      name: "to.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(11 * 1024 * 1024, 1),
    });
    await expect(page.getByText("Hình to.jpg quá lớn, tối đa 10 MB.")).toBeVisible();
    await file.setInputFiles({
      name: "ds.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1"),
    });
    await expect(page.getByText("Tệp ds.pdf không phải hình")).toBeVisible();
    const photo = await bigJpeg(page);
    for (const n of ["a", "b", "c"]) {
      await file.setInputFiles({ name: `${n}.jpg`, mimeType: "image/jpeg", buffer: photo });
      await expect(page.getByText(`${n}.jpg`)).toBeVisible();
    }
    await expect(page.getByText("Đã đủ 3 hình")).toBeVisible();
    await expect(page.getByText(/→ \d+ KB/)).toHaveCount(3);
    await page.getByRole("button", { name: "Bỏ hình c.jpg" }).click();
    await expect(page.getByText("+ Thêm hình (còn 1)")).toBeVisible();

    // Nothing typed and no photo (after removing all): refused by the server, in Vietnamese.
    for (const n of ["a.jpg", "b.jpg"])
      await page.getByRole("button", { name: `Bỏ hình ${n}` }).click();
    await page.getByRole("button", { name: "Gửi góp ý" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Chưa gửi được" })).toBeVisible();
    await expect(page.getByText("Nhập nội dung hoặc đính kèm hình.").first()).toBeVisible();
    if (testInfo.project.name === "phone") await checkPhoneLayout(page);
    expect((await db.query(`select 1 from feedback where unit_id = $1`, [id])).rows).toHaveLength(
      0,
    );
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
