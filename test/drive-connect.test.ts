import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Google login and Drive grants are mocked (spec 013, plan: no real Google in CI).
const g = vi.hoisted(() => ({
  grant: {
    email: "shared@gmail.com",
    emailVerified: true,
    refreshToken: "refresh-1" as string | undefined,
    scope: "openid email https://www.googleapis.com/auth/drive.file",
  },
  fail: false,
  seen: "" as string,
}));
vi.mock("../src/google", () => ({
  DRIVE_SCOPE: "https://www.googleapis.com/auth/drive.file",
  newFlow: () => ({ state: "S", nonce: "N", verifier: "V" }),
  authorizationUrl: async () => "https://google.test/login",
  exchange: async () => ({ email: "x@example.com", emailVerified: true }),
  driveAuthorizationUrl: async (_e: unknown, redirect: string) =>
    `https://google.test/drive?r=${redirect}`,
  exchangeDrive: async (_e: unknown, url: URL) => {
    g.seen = url.href;
    if (g.fail) throw new Error("bad state");
    return g.grant;
  },
}));

import { app } from "../src/app";
import { decryptToken } from "../src/drive-crypto";
import { FakeDrive } from "./fake-drive";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedLeader,
  seedUnit,
} from "./helpers";

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(5)));
const env = {
  DATABASE_URL: APP_URL,
  TEST_LOGIN: "1",
  DRIVE_TOKEN_KEY: KEY,
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "sec",
};
const call = (path: string, init: RequestInit = {}, e: object = env) =>
  app.request(`http://localhost${path}`, init, e);

let owner: pg.Client;
let drive: FakeDrive;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});
afterEach(() => vi.unstubAllGlobals());

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = (path: string, cookie: string, e?: object) => call(path, { headers: { cookie } }, e);
const post = (path: string, cookie: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });
const flowCookie = (res: Response) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith("drive_flow="))
    ?.split(";")[0] ?? "";

const MGR = "mgr@example.com";
const PLAIN = "plain@example.com";
let A: number;
let B: number;
const page = (u = A) => `/don-vi/${u}/drive`;
const conns = async (u = A) =>
  (await owner.query(`select * from drive_connection where unit_id = $1`, [u])).rows;

/** The whole connect dance for `who`: press the button, come back from Google. */
async function connectAs(who: string, unit = A) {
  const cookie = await login(who);
  const start = await post(`${page(unit)}/ket-noi`, cookie);
  const flow = flowCookie(start);
  const back = await get(`/drive/callback?code=c&state=S`, `${cookie}; ${flow}`);
  const to = back.headers.get("location") ?? "";
  const done = await get(to, `${cookie}; ${flow}`);
  return { cookie, flow, start, back, done };
}

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MGR, { name: "Nguyễn Văn An", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN);
  await seedLeader(owner, B, "bmgr@example.com", { positions: ["unit_head"] });
  g.fail = false;
  g.grant = {
    email: "shared@gmail.com",
    emailVerified: true,
    refreshToken: "refresh-1",
    scope: "openid email https://www.googleapis.com/auth/drive.file",
  };
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1", "refresh-2"]);
  vi.stubGlobal("fetch", drive.fetch);
});

describe("status page", () => {
  it("Quản lý đơn vị has the Google Drive row for every Huynh trưởng", async () => {
    for (const e of [MGR, PLAIN]) {
      const html = await (await get(`/don-vi/${A}/quan-ly`, await login(e))).text();
      expect(html).toContain(`href="${page()}"`);
    }
  });

  it("not connected: the manager gets the button", async () => {
    const html = await (await get(page(), await login(MGR))).text();
    expect(html).toContain("Chưa kết nối Drive");
    expect(html).toContain("Kết nối Drive");
    expect(html).toContain(`action="${page()}/ket-noi"`);
  });

  it("not connected: another Huynh trưởng is told whom to ask, with no button (AC 6)", async () => {
    const html = await (await get(page(), await login(PLAIN))).text();
    expect(html).toContain("Đơn vị chưa kết nối Drive");
    expect(html).toContain("Nguyễn Văn An");
    expect(html).not.toContain("/ket-noi");
  });

  it("without the key or the Google client it says Drive is not configured", async () => {
    const cookie = await login(MGR);
    for (const e of [
      { ...env, DRIVE_TOKEN_KEY: undefined },
      { ...env, GOOGLE_CLIENT_ID: undefined },
    ]) {
      const html = await (await get(page(), cookie, e)).text();
      expect(html).toContain("Drive chưa được cấu hình");
      expect(html).not.toContain("/ket-noi");
    }
  });

  it("another unit's page is out of reach", async () => {
    const res = await get(page(B), await login(MGR));
    expect(res.status).toBe(302);
  });
});

describe("connect (AC 1, 3)", () => {
  it("asks Google to exchange the code with the redirect URI it started with", async () => {
    await connectAs(MGR);
    const u = new URL(g.seen);
    expect(u.pathname).toBe("/drive/callback"); // not the forwarded /don-vi/<id>/drive/phan-hoi
    expect(u.searchParams.get("state")).toBe("S");
  });

  it("a manager goes to Google with a short-lived HttpOnly flow cookie", async () => {
    const res = await post(`${page()}/ket-noi`, await login(MGR));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("https://google.test/drive");
    const c = res.headers.getSetCookie().find((x) => x.startsWith("drive_flow="));
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toContain("Max-Age=600");
  });

  it("anyone else is refused, with no flow cookie and no Google visit", async () => {
    const res = await post(`${page()}/ket-noi`, await login(PLAIN));
    expect(res.status).toBe(403);
    expect(flowCookie(res)).toBe("");
  });

  it("the callback sends the browser on to the guarded page of the unit in the cookie", async () => {
    const cookie = await login(MGR);
    const flow = flowCookie(await post(`${page()}/ket-noi`, cookie));
    const back = await get(`/drive/callback?code=c&state=S`, `${cookie}; ${flow}`);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe(`${page()}/phan-hoi?code=c&state=S`);
  });

  it("the callback without the cookie is a readable error, and a visitor is sent to log in", async () => {
    const cookie = await login(MGR);
    expect((await get(`/drive/callback?code=c`, cookie)).status).toBe(400);
    expect((await call(`/drive/callback?code=c`)).status).toBe(302);
  });

  it("saves exactly one connection: encrypted token, the account's email, the root folder (AC 1, 5)", async () => {
    const { done } = await connectAs(MGR);
    expect(done.status).toBe(303);
    expect(done.headers.get("location")).toBe(`${page()}?da=ket-noi`);
    const rows = await conns();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: "shared@gmail.com", status: "ok" });
    const raw = rows[0].token_enc as Buffer;
    expect(raw.includes(Buffer.from("refresh-1"))).toBe(false);
    expect(await decryptToken(KEY, A, rows[0].key_version, new Uint8Array(raw))).toBe("refresh-1");
    // Aolam / Đơn vị A exists on the fake Drive
    const names = [...drive.items.values()].map((i) => i.name);
    expect(names).toContain("Aolam");
    expect(names).toContain("Đơn vị A");
    expect(rows[0].root_folder_id).toBe(
      [...drive.items.values()].find((i) => i.name === "Đơn vị A")?.id,
    );
  });

  it("then the page shows who is connected, and a plain Huynh trưởng sees no buttons", async () => {
    await connectAs(MGR);
    const m = await (await get(page(), await login(MGR))).text();
    expect(m).toContain("shared@gmail.com");
    expect(m).toContain("Ngắt kết nối");
    const p = await (await get(page(), await login(PLAIN))).text();
    expect(p).toContain("shared@gmail.com");
    expect(p).not.toContain("Ngắt kết nối");
  });

  it("refuses a grant without drive.file, or without a refresh token, and saves nothing", async () => {
    g.grant.scope = "openid email";
    expect((await connectAs(MGR)).done.status).toBe(400);
    g.grant.scope = "openid email https://www.googleapis.com/auth/drive.file";
    g.grant.refreshToken = undefined;
    expect((await connectAs(MGR)).done.status).toBe(400);
    expect(await conns()).toHaveLength(0);
  });

  it("refuses an unverified email, a failed exchange, and a non-manager at the return step", async () => {
    g.grant.emailVerified = false;
    expect((await connectAs(MGR)).done.status).toBe(400);
    g.grant.emailVerified = true;
    g.fail = true;
    expect((await connectAs(MGR)).done.status).toBe(400);
    g.fail = false;
    const mgr = await connectAs(MGR);
    expect(mgr.done.status).toBe(303);
    await owner.query(`delete from drive_connection`);
    const cookie = await login(PLAIN);
    const res = await get(`${page()}/phan-hoi?code=c&state=S`, `${cookie}; ${mgr.flow}`);
    expect(res.status).toBe(403);
    expect(await conns()).toHaveLength(0);
  });

  it("a flow started for one unit cannot finish another", async () => {
    const cookieB = await login("bmgr@example.com");
    const flowB = flowCookie(await post(`${page(B)}/ket-noi`, cookieB));
    const res = await get(`${page(A)}/phan-hoi?code=c&state=S`, `${await login(MGR)}; ${flowB}`);
    expect(res.status).toBe(400);
    expect(await conns(A)).toHaveLength(0);
  });
});

describe("one connection per unit (AC 4)", () => {
  it("while connected, connecting again is refused until the old one is disconnected", async () => {
    const cookie = await login(MGR);
    const early = flowCookie(await post(`${page()}/ket-noi`, cookie)); // a second tab, started before
    await connectAs(MGR);
    const res = await post(`${page()}/ket-noi`, cookie);
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("shared@gmail.com");
    expect(flowCookie(res)).toBe("");
    // and a late return from the earlier tab cannot add a second one either
    g.grant.email = "second@gmail.com";
    const late = await get(`${page()}/phan-hoi?code=c&state=S`, `${cookie}; ${early}`);
    expect(late.status).toBe(409);
    expect(await conns()).toHaveLength(1);
    expect((await conns())[0].email).toBe("shared@gmail.com");
  });
});

describe("lost connection (AC 25)", () => {
  async function lose() {
    await connectAs(MGR);
    await owner.query(`update drive_connection set status = 'lost'`);
  }
  it("shows the lost message: the manager may reconnect, the others are told to ask", async () => {
    await lose();
    const m = await (await get(page(), await login(MGR))).text();
    expect(m).toContain("Mất kết nối Drive");
    expect(m).toContain(`action="${page()}/ket-noi"`);
    const p = await (await get(page(), await login(PLAIN))).text();
    expect(p).toContain("Mất kết nối Drive");
    expect(p).toContain("Nguyễn Văn An");
    expect(p).not.toContain("/ket-noi");
  });

  it("reconnecting the same account makes it work again and keeps the files' rows", async () => {
    await lose();
    await owner.query(
      `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id) values ($1, 'unit', 'khac', 'Khác', 'F', 'r')`,
      [A],
    );
    g.grant.refreshToken = "refresh-2";
    const r = await connectAs(MGR);
    expect(r.done.status).toBe(303);
    const rows = await conns();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("ok");
    expect(await decryptToken(KEY, A, rows[0].key_version, new Uint8Array(rows[0].token_enc))).toBe(
      "refresh-2",
    );
    expect((await owner.query(`select 1 from drive_folder`)).rowCount).toBe(1);
  });

  it("reconnecting a different account is refused: disconnect first", async () => {
    await lose();
    g.grant.email = "other@gmail.com";
    const r = await connectAs(MGR);
    expect(r.done.status).toBe(409);
    expect((await conns())[0]).toMatchObject({ email: "shared@gmail.com", status: "lost" });
  });
});

describe("disconnect (AC 3, 27)", () => {
  it("the confirm page says the files stay on Drive; only a manager may open it", async () => {
    await connectAs(MGR);
    const m = await (await get(`${page()}/ngat`, await login(MGR))).text();
    expect(m).toContain("File trên Drive được giữ nguyên");
    expect((await get(`${page()}/ngat`, await login(PLAIN))).status).toBe(403);
  });

  it("a non-manager cannot disconnect", async () => {
    await connectAs(MGR);
    expect((await post(`${page()}/ngat`, await login(PLAIN))).status).toBe(403);
    expect(await conns()).toHaveLength(1);
  });

  it("GET deletes nothing", async () => {
    await connectAs(MGR);
    await get(`${page()}/ngat`, await login(MGR));
    expect(await conns()).toHaveLength(1);
  });

  it("revokes at Google, removes the connection, folder and file rows, and never deletes on Drive", async () => {
    await connectAs(MGR);
    await owner.query(
      `insert into drive_folder (unit_id, subject, slot, name, drive_id, drive_parent_id) values ($1, 'unit', 'khac', 'Khác', 'F', 'r')`,
      [A],
    );
    await owner.query(
      `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size)
       select $1, id, 'D', 'a.pdf', 'application/pdf', 1 from drive_folder`,
      [A],
    );
    const before = drive.calls.length;
    const res = await post(`${page()}/ngat`, await login(MGR));
    expect(res.status).toBe(303);
    expect(await conns()).toHaveLength(0);
    expect((await owner.query(`select 1 from drive_folder`)).rowCount).toBe(0);
    expect((await owner.query(`select 1 from drive_file`)).rowCount).toBe(0);
    const calls = drive.calls.slice(before);
    expect(calls.some((c) => c.url.includes("/revoke"))).toBe(true);
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("still disconnects when Google cannot be reached to revoke", async () => {
    await connectAs(MGR);
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    const res = await post(`${page()}/ngat`, await login(MGR));
    expect(res.status).toBe(303);
    expect(await conns()).toHaveLength(0);
  });
});
