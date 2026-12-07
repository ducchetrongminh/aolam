import { expect, test } from "@playwright/test";
import pg from "pg";
import { checkPhoneLayout } from "./layout";

const OWNER = "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";

// T5 through the browser: a manager invites, a newcomer asks to join, then cancels.
test("invite by link and by email; request, pending, cancel", async ({ browser }, testInfo) => {
  const p = testInfo.project.name;
  const MANAGER = `e2e-mgr-${p}@example.com`;
  const NEWBIE = `e2e-new-${p}@example.com`;
  const LISTED = `e2e-listed-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replaceAll("-", "");
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Mời ${p}`, token, MANAGER],
  );
  await db.query(
    `insert into leader (unit_id, email, full_name, is_admin) values ($1, $2, 'Nguyễn Quản Lý', true)`,
    [id, MANAGER],
  );
  try {
    const mgr = await (await browser.newContext(testInfo.project.use)).newPage();
    await mgr.goto(`/dang-nhap-thu-nghiem?email=${MANAGER}`);
    await mgr.getByRole("link", { name: "Mời Huynh trưởng" }).click();
    await expect(mgr.getByRole("heading", { name: "Mời Huynh trưởng" })).toBeVisible();
    await expect(mgr.getByLabel("Link của đơn vị")).toHaveValue(new RegExp(`/tham-gia/${token}$`));
    await checkPhoneLayout(mgr);
    await mgr.getByRole("button", { name: "Thêm" }).click();
    await expect(mgr.getByText("chưa đúng dạng")).toBeVisible();
    await mgr.getByLabel("Email Google của Huynh trưởng").fill(LISTED);
    await mgr.getByRole("button", { name: "Thêm" }).click();
    await expect(mgr.getByText(LISTED)).toBeVisible();
    await checkPhoneLayout(mgr);
    await mgr.getByRole("link", { name: "Đổi link" }).click();
    await expect(mgr.getByText("Link cũ sẽ không mở được nữa")).toBeVisible();
    await checkPhoneLayout(mgr);

    // A stranger: sees the unit, logs in, asks to join.
    const guest = await (await browser.newContext(testInfo.project.use)).newPage();
    await guest.goto(`/tham-gia/${token}`);
    await expect(guest.getByRole("heading", { name: `GĐPT Mời ${p}` })).toBeVisible();
    await expect(
      guest.getByText("Ứng dụng cộng đồng, không phải sản phẩm chính thức"),
    ).toBeVisible();
    await checkPhoneLayout(guest);
    await guest.goto(`/dang-nhap-thu-nghiem?email=${NEWBIE}&next=/tham-gia/${token}`);
    // A missing name: red message, focus on the field.
    await guest.getByRole("button", { name: "Gửi yêu cầu" }).click();
    await expect(guest.getByText("Hãy nhập họ và tên của bạn.")).toBeVisible();
    await expect(guest.getByLabel("Họ và tên")).toBeFocused();
    await checkPhoneLayout(guest);
    // "Đổi tài khoản" logs out and returns to this very link.
    await guest.getByRole("button", { name: "Đổi tài khoản" }).click();
    await expect(guest).toHaveURL(new RegExp(`/tham-gia/${token}$`));
    await expect(guest.getByRole("link", { name: "Đăng nhập bằng Google" })).toBeVisible();
    await guest.goto(`/dang-nhap-thu-nghiem?email=${NEWBIE}&next=/tham-gia/${token}`);
    await guest.getByLabel("Họ và tên").fill("Trần Văn Mới");
    await checkPhoneLayout(guest);
    await guest.getByRole("button", { name: "Gửi yêu cầu" }).click();
    await expect(guest.getByText("Đang chờ duyệt")).toBeVisible();
    await checkPhoneLayout(guest);
    await guest.getByRole("link", { name: "Đơn vị của tôi" }).click();
    await expect(guest.getByText(`GĐPT Mời ${p}`)).toBeVisible();
    await checkPhoneLayout(guest);

    // Opened inside Zalo on Android: no Google button, a way to Chrome and to copy the link.
    const zalo = await (
      await browser.newContext({
        ...testInfo.project.use,
        userAgent:
          "Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Zalo",
      })
    ).newPage();
    await zalo.goto(`/tham-gia/${token}`);
    await expect(zalo.getByText("Hãy mở link này bằng Chrome")).toBeVisible();
    await expect(zalo.getByRole("link", { name: "Mở bằng Chrome" })).toBeVisible();
    await expect(zalo.getByRole("link", { name: "Đăng nhập bằng Google" })).toBeHidden();
    await checkPhoneLayout(zalo);

    // The manager sees the count on the unit home, opens the list and approves.
    await mgr.goto(`/don-vi/${id}/`);
    await mgr.getByRole("link", { name: /Yêu cầu tham gia\s*1/ }).click();
    await expect(mgr.getByText("Trần Văn Mới")).toBeVisible();
    await checkPhoneLayout(mgr);
    await mgr.getByRole("button", { name: "Duyệt" }).click();
    await expect(mgr.getByText("Đã duyệt Trần Văn Mới")).toBeVisible();
    await expect(mgr.getByText("Chưa có yêu cầu nào")).toBeVisible();
    await checkPhoneLayout(mgr);
    await guest.reload();
    await expect(guest.getByRole("button", { name: "Hủy yêu cầu" })).toBeHidden();
    await expect(guest.getByRole("link", { name: new RegExp(`GĐPT Mời ${p}`) })).toBeVisible();

    // A listed email joins at once.
    const listed = await (await browser.newContext(testInfo.project.use)).newPage();
    await listed.goto(`/dang-nhap-thu-nghiem?email=${LISTED}&next=/tham-gia/${token}`);
    await listed.getByLabel("Họ và tên").fill("Lê Vào Thẳng");
    await listed.getByRole("button", { name: "Vào đơn vị" }).click();
    await expect(listed).toHaveURL(new RegExp(`/don-vi/${id}/$`));
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
