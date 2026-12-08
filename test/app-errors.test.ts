import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { errorLogLine, onAppError } from "../src/app";
import type { AppEnv } from "../src/auth";
import { withDb } from "../src/db/client";
import { memberImport } from "../src/db/schema";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Plan 003, "Logs and errors": an unexpected error answers a Vietnamese page and logs only the
// error's class, SQL state and constraint, never the query's values (AC C2, M3). Fake data only.

const NAME = "Trần Thị Bí Mật";
let owner: pg.Client;
let unit: string;
let leader: string;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Đơn vị A");
  leader = await seedLeader(owner, unit, "a@example.com");
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});

/** A real failed insert through drizzle, with a personal value among its parameters. */
const failedInsert = () =>
  withDb(APP_URL, (db) =>
    db.transaction(async (tx) => {
      await tx.execute(`select set_config('app.unit_id', '${unit}', true)`);
      await tx
        .insert(memberImport)
        .values({ unitId: unit, memberId: leader, rowsSha256: NAME, previewSha256: NAME });
    }),
  ).then(
    () => {
      throw new Error("insert should fail");
    },
    (e: unknown) => e,
  );

describe("app errors", () => {
  it("the log line keeps class, SQL state and constraint, not the values", async () => {
    const err = await failedInsert();
    expect(String((err as Error).message)).toContain(NAME); // what we must not log
    const line = errorLogLine(err);
    expect(line).toContain("code=23514");
    expect(line).toContain("constraint=member_import_sha256");
    expect(line).not.toContain(NAME);
    expect(line).not.toMatch(/insert|values/i);
  });

  it("a failing request answers 500 in Vietnamese and logs nothing personal", async () => {
    const app = new Hono<AppEnv>();
    app.onError(onAppError);
    app.get("/fail", async () => {
      throw await failedInsert();
    });
    app.get("/teapot", () => {
      throw new HTTPException(418, { message: "short" });
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await app.request("/fail");
      expect(res.status).toBe(500);
      const html = await res.text();
      expect(html).toContain("Có lỗi, chưa có gì được lưu. Hãy thử lại.");
      expect(html).not.toContain(NAME);
      const logged = spy.mock.calls.flat().map(String).join("\n");
      expect(logged).toContain("constraint=member_import_sha256");
      expect(logged).not.toContain(NAME);
      expect((await app.request("/teapot")).status).toBe(418);
    } finally {
      spy.mockRestore();
    }
  });
});
