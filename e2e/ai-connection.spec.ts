import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 016 G1, spec 017 G1: the "Kết nối AI" page and the consent screen with group toggles at
// 360 / 320 / 1280, then revoke. Targets are 44 px (checkPhoneLayout).
async function seed(tag: string) {
  const MGR = `e2e-ai-mgr-${tag}@example.com`;
  const PLAIN = `e2e-ai-plain-${tag}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, 'GĐPT Thử Kết Nối AI', '00004', 'Chùa Test', '1 Test', $2, 'draft', now(), $3)`,
    [id, crypto.randomUUID(), MGR],
  );
  await seedLeaders(db, id, [
    { email: MGR, name: "Nguyễn Văn Thử", admin: true },
    { email: PLAIN, name: "Lê Thị Thử" },
  ]);
  const mid = (
    await db.query(`select id from member where unit_id = $1 and full_name = 'Nguyễn Văn Thử'`, [
      id,
    ])
  ).rows[0].id;
  const client = `e2e-ai-${tag}-${crypto.randomUUID()}`;
  await db.query(
    `insert into ai_client (client_id, name, redirect_uris) values ($1, 'Claude', array['https://fake-ai.example/cb'])`,
    [client],
  );
  const h = () => createHash("sha256").update(crypto.randomUUID()).digest("hex");
  const conn = async (days: number, revoked = false) =>
    db.query(
      `insert into ai_connection (unit_id, member_id, client_id, client_name, access_hash, access_expires_at, refresh_hash, expires_at, idle_until, revoked_at, revoked_reason)
       values ($1, $2, $3, 'Claude', $4, now() + interval '1 hour', $5, now() + make_interval(days => $6), now() + interval '20 days', $7, $8)`,
      [id, mid, client, h(), h(), days, revoked ? new Date() : null, revoked ? "user" : null],
    );
  await conn(60);
  await db.query(`update ai_connection set scope = '{"members":"write","attendance":"read"}'`);
  await conn(3);
  await conn(60, true);
  await db.query(
    `insert into ai_audit (unit_id, grantor_id, client_name, tool, outcome, affected) values ($1, $2, 'Claude', 'confirm_import', 'ok', 42)`,
    [id, mid],
  );
  return { db, id, MGR, PLAIN, client };
}

const sizes = [
  { w: 360, h: 740 },
  { w: 320, h: 700 },
  { w: 1280, h: 800 },
];

for (const s of sizes) {
  test(`ket-noi-ai page at ${s.w}px`, async ({ page }, testInfo) => {
    const { db, id, MGR } = await seed(`${testInfo.project.name}-${s.w}`);
    try {
      await page.setViewportSize({ width: s.w, height: s.h });
      await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
      await page.goto(`/don-vi/${id}/quan-ly`);
      await page.getByRole("link", { name: /Kết nối AI/ }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Kết nối AI" })).toBeVisible();
      await expect(page.getByText("Nhập 42 Đoàn sinh")).toBeVisible();
      await expect(page.getByText("Đang dùng").first()).toBeVisible();
      await expect(page.getByText("Đoàn sinh: đọc và ghi").first()).toBeVisible();
      await expect(page.getByLabel("Lọc theo nhóm")).toBeVisible();
      await checkPhoneLayout(page);
    } finally {
      await db.end();
    }
  });
}

test("consent screen at 360 and 1280", async ({ page }, testInfo) => {
  const { db, id, MGR, client } = await seed(`${testInfo.project.name}-consent`);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    const challenge = createHash("sha256").update("v".repeat(60)).digest("base64url");
    const q = new URLSearchParams({
      response_type: "code",
      client_id: client,
      redirect_uri: "https://fake-ai.example/cb",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: "s",
      unit: String(id),
    });
    for (const w of [360, 1280]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(`/oauth/authorize?${q}`);
      const allow = page.getByRole("button", { name: /Đồng ý/ });
      await expect(allow).toBeVisible();
      // Every group is off at first, so the button is blocked and the page says why.
      await expect(allow).toBeDisabled();
      await expect(page.getByText(/Bật ít nhất một nhóm/)).toBeVisible();
      await expect(page.getByText("Đoàn sinh", { exact: true }).first()).toBeVisible();
      await checkPhoneLayout(page);
    }
    // Turning one group on frees the button; turning it off blocks it again.
    const box = page.getByRole("radiogroup", { name: "Đoàn sinh" });
    await box.getByText("Chỉ đọc").click();
    await expect(page.getByRole("button", { name: /Đồng ý/ })).toBeEnabled();
    await box.getByText("Tắt").click();
    await expect(page.getByRole("button", { name: /Đồng ý/ })).toBeDisabled();
  } finally {
    await db.end();
  }
});

test("revoke: confirm page, then the connection shows Đã thu hồi; a plain Huynh trưởng sees only their own", async ({
  page,
}, testInfo) => {
  const { db, id, MGR, PLAIN } = await seed(`${testInfo.project.name}-revoke`);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.goto(`/don-vi/${id}/ket-noi-ai`);
    await page.getByRole("link", { name: "Thu hồi" }).first().click();
    await page.getByRole("button", { name: "Thu hồi kết nối" }).click();
    await expect(page.getByText("Đã thu hồi kết nối")).toBeVisible();
    // Any Huynh trưởng may open the page (ADR 0033); they see only their own connections.
    await page.context().clearCookies();
    await page.goto(`/dang-nhap-thu-nghiem?email=${PLAIN}`);
    const res = await page.goto(`/don-vi/${id}/ket-noi-ai`);
    expect(res?.status()).toBe(200);
    await expect(page.getByText("Kết nối của bạn")).toBeVisible();
    await expect(page.getByText("Nguyễn Văn Thử")).toHaveCount(0);
  } finally {
    await db.end();
  }
});
