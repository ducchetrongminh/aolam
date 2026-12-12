import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { cleanDebug } from "../src/feedback-debug";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";
import { unzipStored } from "./xlsx-helpers";

// Spec 013 AC 5: the Drive refresh token (and what comes with it) never leaves in the Excel export
// or in the debug info of a bug report.

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const SECRET = "REFRESH-SECRET-XYZ-123";
let owner: pg.Client;
let A: number;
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
  A = await seedUnit(owner, "Đơn vị A");
  const m = await seedLeader(owner, A, "mgr@example.com", {
    admin: true,
    positions: ["unit_head"],
  });
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, root_folder_id, connected_by)
     values ($1, 'shared-drive@gmail.com', $2, 'ROOT-FOLDER-ID-777', $3)`,
    [A, Buffer.from(SECRET), m],
  );
  await owner.query(
    `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id)
     values ($1, 'unit', 'khac', 'Khác', 'DRIVE-FOLDER-ID-888', 'ROOT-FOLDER-ID-777')`,
    [A],
  );
});

describe("export carries nothing of Drive (AC 5)", () => {
  it("no token, Google account, folder id in any part of the workbook", async () => {
    const login = await app.request(
      "http://localhost/dang-nhap-thu-nghiem?email=mgr@example.com",
      {},
      env,
    );
    const cookie =
      login.headers
        .getSetCookie()
        .find((c) => c.startsWith("session="))
        ?.split(";")[0] ?? "";
    const res = await app.request(
      `http://localhost/don-vi/${A}/xuat-du-lieu/tep`,
      { headers: { cookie } },
      env,
    );
    expect(res.status).toBe(200);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const text = [...unzipStored(bytes).values()]
      .map((p) => new TextDecoder().decode(p))
      .join("\n");
    for (const s of [SECRET, "shared-drive@gmail.com", "ROOT-FOLDER-ID-777", "DRIVE-FOLDER-ID-888"])
      expect(text).not.toContain(s);
  });
});

describe("bug report debug info carries nothing of Drive (AC 5)", () => {
  it("drops tokens, query strings of Drive calls and unknown keys", () => {
    const out = cleanDebug(
      JSON.stringify({
        trang: "/don-vi/1/tep/3?access_token=T",
        refresh_token: SECRET,
        drive_token: SECRET,
        yeu_cau_gan_day: [
          { duong_dan: "/drive/callback?code=C&state=S", ma: 302, ms: 5 },
          { duong_dan: "https://upload.example/session?upload_id=U-SECRET", ma: 200, ms: 5 },
        ],
      }),
    );
    const text = JSON.stringify(out);
    for (const s of [SECRET, "access_token", "code=C", "state=S", "upload_id", "U-SECRET"])
      expect(text).not.toContain(s);
  });
});
