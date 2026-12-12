import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/google", () => ({
  DRIVE_SCOPE: "https://www.googleapis.com/auth/drive.file",
  newFlow: () => ({ state: "S", nonce: "N", verifier: "V" }),
  authorizationUrl: async () => "https://google.test/login",
  exchange: async () => ({ email: "x@example.com", emailVerified: true }),
  driveAuthorizationUrl: async () => "https://google.test/drive",
  exchangeDrive: async () => ({}),
}));

import { app } from "../src/app";
import { forgetAccessToken } from "../src/drive";
import { encryptToken } from "../src/drive-crypto";
import { viewHeaders, viewKind } from "../src/drive-view";
import { FakeDrive } from "./fake-drive";
import {
  APP_URL,
  connect,
  MISSING_ID,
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

describe("viewKind / viewHeaders (AC 20)", () => {
  it("only photos, PDF, video and audio that browsers play are viewed inline", () => {
    for (const m of [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "application/pdf",
      "video/mp4",
      "audio/mpeg",
    ])
      expect(viewKind(m), m).not.toBeNull();
    for (const m of [
      "image/svg+xml",
      "text/html",
      "application/xhtml+xml",
      "text/xml",
      "application/zip",
      "application/octet-stream",
      "video/quicktime",
      "",
      "garbage",
      "text/javascript",
    ])
      expect(viewKind(m), m).toBeNull();
    expect(viewKind("IMAGE/JPEG; charset=x")).toBe("image");
  });

  it("every response is nosniff, private and same-origin; the type is ours, not Drive's", () => {
    const h = viewHeaders({ mime: "image/png", name: "a.png", download: false });
    expect(h["content-type"]).toBe("image/png");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["cross-origin-resource-policy"]).toBe("same-origin");
    expect(h["cache-control"]).toMatch(/private/);
    expect(h["content-disposition"]).toMatch(/^inline/);
    expect(h["content-security-policy"]).toContain("default-src 'none'");
  });

  it("anything unsafe is an attachment of type octet-stream, and so is a requested download", () => {
    for (const mime of ["text/html", "image/svg+xml", "application/zip"]) {
      const h = viewHeaders({ mime, name: "x", download: false });
      expect(h["content-type"]).toBe("application/octet-stream");
      expect(h["content-disposition"]).toMatch(/^attachment/);
    }
    const d = viewHeaders({ mime: "image/png", name: "a.png", download: true });
    expect(d["content-disposition"]).toMatch(/^attachment/);
    expect(d["content-type"]).toBe("image/png"); // a safe type kept: it is an attachment, nosniff
  });

  it("the file name is safe in the header: no quotes, no line breaks, UTF-8 form for Vietnamese", () => {
    const h = viewHeaders({
      mime: "application/pdf",
      name: 'Biên bản "họp"\r\nX: 1.pdf',
      download: true,
    });
    expect(h["content-disposition"]).not.toMatch(/[\r\n]/);
    expect(h["content-disposition"]).toContain("filename*=UTF-8''Bi%C3%AAn");
    expect(h["content-disposition"]?.split("filename=")[1]?.split(";")[0]).not.toContain('"họp"');
  });

  it("a PDF is not sandboxed (the viewer needs it), an image is", () => {
    expect(
      viewHeaders({ mime: "application/pdf", name: "a.pdf", download: false })[
        "content-security-policy"
      ],
    ).not.toContain("sandbox");
    expect(
      viewHeaders({ mime: "image/png", name: "a.png", download: false })["content-security-policy"],
    ).toContain("sandbox");
  });
});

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
  const res = await app.request(
    `http://localhost/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`,
    {},
    env,
  );
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = async (
  path: string,
  cookie: string,
  headers: Record<string, string> = {},
): Promise<Response> =>
  app.request(`http://localhost${path}`, { headers: { cookie, ...headers } }, env);

const MGR = "mgr@example.com";
const PLAIN = "plain@example.com";
let A: number;
let B: number;
let sess: { mgr: string; plain: string };
let khac: number;
let khacDrive: string;
const tep = (p = "", u = A) => `/don-vi/${u}/tep${p}`;
const rows = async (sql: string, args: unknown[] = []) => (await owner.query(sql, args)).rows;

async function connected(unit: number, status: "ok" | "lost" = "ok") {
  const root = drive.ensureFolderRaw(`Aolam/${unit}`);
  const enc = await encryptToken(KEY, unit, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, $3, $4)`,
    [unit, enc, status, root],
  );
}
/** A file in the unit's Khác folder: in the fake Drive and in the list. */
async function addFile(
  name: string,
  mime: string,
  o: { thumb?: boolean; folder?: number; gone?: boolean } = {},
) {
  const parent = o.folder
    ? (await rows(`select drive_id from drive_folder where id = $1`, [o.folder]))[0].drive_id
    : khacDrive;
  const driveId = drive.addFile(name, mime, parent, 100, o.thumb);
  const r = await rows(
    `insert into drive_file (unit_id, folder_id, drive_id, name, mime, size, uploaded_by, gone_at)
     values ($1, $2, $3, $4, $5, 100, (select id from member where full_name = 'Quản Lý'), $6) returning id`,
    [A, o.folder ?? khac, driveId, name, mime, o.gone ? new Date() : null],
  );
  return { id: r[0].id as number, driveId };
}
const file = (id: number, p = "") => tep(`/file/${id}${p}`);

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, A, MGR, { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng" });
  await seedLeader(owner, B, "b@example.com", { positions: ["unit_head"] });
  drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  sess = { mgr: await login(MGR), plain: await login(PLAIN) };
  await connected(A);
  const r = await get(tep("/di/unit/khac"), sess.plain);
  khac = Number((r.headers.get("location") as string).split("/").pop());
  khacDrive = (await rows(`select drive_id from drive_folder where id = $1`, [khac]))[0].drive_id;
});

describe("the list links to files", () => {
  it("name is a link; images get a thumbnail, other types do not", async () => {
    const a = await addFile("anh.jpg", "image/jpeg");
    const b = await addFile("bb.pdf", "application/pdf");
    const html = await (await get(tep(`/${khac}`), sess.plain)).text();
    expect(html).toContain(`href="${file(a.id)}"`);
    expect(html).toContain(`href="${file(b.id)}"`);
    expect(html).toContain(`src="${file(a.id, "/thu-nho")}"`);
    expect(html).not.toContain(file(b.id, "/thu-nho"));
  });
});

describe("the file page", () => {
  it("image: path, uploader, size, download, the picture", async () => {
    const f = await addFile("Trại Xuân.jpg", "image/jpeg");
    const html = await (await get(file(f.id), sess.plain)).text();
    expect(html).toContain("Trại Xuân.jpg");
    expect(html).toContain("Khác");
    expect(html).toContain("Quản Lý");
    expect(html).toContain(`<img`);
    expect(html).toContain(`src="${file(f.id, "/noi-dung")}"`);
    expect(html).toContain(`href="${file(f.id, "/noi-dung")}?tai=1"`);
    expect(html).toContain("Tải về");
  });

  it("pdf, video, audio get their viewer; zip and html say they cannot be shown", async () => {
    const pdf = await addFile("a.pdf", "application/pdf");
    expect(await (await get(file(pdf.id), sess.plain)).text()).toMatch(/<iframe|<embed|Mở PDF/);
    const vid = await addFile("v.mp4", "video/mp4");
    expect(await (await get(file(vid.id), sess.plain)).text()).toContain("<video");
    const aud = await addFile("s.mp3", "audio/mpeg");
    expect(await (await get(file(aud.id), sess.plain)).text()).toContain("<audio");
    for (const [n, m] of [
      ["z.zip", "application/zip"],
      ["p.html", "text/html"],
      ["i.svg", "image/svg+xml"],
    ] as const) {
      const f = await addFile(n, m);
      const html = await (await get(file(f.id), sess.plain)).text();
      expect(html, n).toContain("không xem trực tiếp được");
      expect(html, n).not.toContain("<img");
      expect(html, n).not.toContain("<iframe");
    }
  });

  it("gone file: the notice, no viewer; managers and others read different advice (AC 23 wording)", async () => {
    const f = await addFile("cu.pdf", "application/pdf", { gone: true });
    const m = await (await get(file(f.id), sess.mgr)).text();
    expect(m).toContain("File không còn trên Drive");
    expect(m).not.toContain("<iframe");
    const p = await (await get(file(f.id), sess.plain)).text();
    expect(p).toContain("Nhờ Ban Thường vụ");
  });

  it("lost connection: reconnect message, no viewer (AC 25)", async () => {
    const f = await addFile("a.jpg", "image/jpeg");
    await owner.query(`update drive_connection set status = 'lost'`);
    const html = await (await get(file(f.id), sess.plain)).text();
    expect(html).toContain("Mất kết nối Drive");
    expect(html).not.toContain("<img");
  });

  it("404: missing, not a number, another unit's, Sao lưu for non-managers (AC 21, 5)", async () => {
    expect((await get(file(MISSING_ID), sess.plain)).status).toBe(404);
    expect((await get(tep("/file/abc"), sess.plain)).status).toBe(404);
    const sl = Number(
      ((await get(tep("/di/unit/sao_luu"), sess.mgr)).headers.get("location") as string)
        .split("/")
        .pop(),
    );
    const f = await addFile(
      "Sao-luu.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      { folder: sl },
    );
    expect((await get(file(f.id), sess.plain)).status).toBe(404);
    expect((await get(file(f.id, "/noi-dung"), sess.plain)).status).toBe(404);
    expect((await get(file(f.id, "/thu-nho"), sess.plain)).status).toBe(404);
    expect((await get(file(f.id), sess.mgr)).status).toBe(200);
    const bCookie = await login("b@example.com");
    expect((await get(`/don-vi/${B}/tep/file/${f.id}`, bCookie)).status).toBe(404);
    expect((await get(file(f.id), "")).status).not.toBe(200);
  });
});

describe("content (AC 20, 21)", () => {
  it("streams the bytes with safe headers and none of Drive's own", async () => {
    const f = await addFile("a.png", "image/png");
    const res = await get(file(f.id, "/noi-dung"), sess.plain);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(`bytes-of-${f.driveId}`);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toMatch(/^inline/);
    expect(res.headers.get("set-cookie") ?? "").not.toContain("leak");
    expect(res.headers.get("x-goog-secret")).toBeNull();
  });

  it("forwards Range and answers 206 with Content-Range", async () => {
    const f = await addFile("v.mp4", "video/mp4");
    const res = await get(file(f.id, "/noi-dung"), sess.plain, { range: "bytes=0-3" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 0-3/100");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    const call = drive.calls.filter((c) => c.url.includes("alt=media")).at(-1);
    expect(call?.headers.get("range")).toBe("bytes=0-3");
  });

  it("html, svg and the like are never shown inline, whatever Drive says (AC 20)", async () => {
    for (const [n, m] of [
      ["p.html", "text/html"],
      ["i.svg", "image/svg+xml"],
      ["x.xml", "application/xhtml+xml"],
    ] as const) {
      const f = await addFile(n, m);
      const res = await get(file(f.id, "/noi-dung"), sess.plain);
      expect(res.headers.get("content-type"), n).toBe("application/octet-stream");
      expect(res.headers.get("content-disposition"), n).toMatch(/^attachment/);
    }
  });

  it("?tai=1 downloads", async () => {
    const f = await addFile("a.pdf", "application/pdf");
    const res = await get(file(f.id, "/noi-dung?tai=1"), sess.plain);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment/);
  });

  it("gone on Drive: 404 text, the row is marked gone", async () => {
    const f = await addFile("a.pdf", "application/pdf");
    drive.items.delete(f.driveId);
    const res = await get(file(f.id, "/noi-dung"), sess.plain);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain("không còn trên Drive");
    expect(
      (await rows(`select gone_at from drive_file where id = $1`, [f.id]))[0].gone_at,
    ).not.toBeNull();
  });

  it("already marked gone: no Drive call at all", async () => {
    const f = await addFile("a.pdf", "application/pdf", { gone: true });
    const before = drive.calls.length;
    expect((await get(file(f.id, "/noi-dung"), sess.plain)).status).toBe(404);
    expect(drive.calls.length).toBe(before);
  });

  it("revoked: 409 and the connection is lost; Drive down: 502 (AC 25)", async () => {
    const f = await addFile("a.pdf", "application/pdf");
    drive.fail = [{ status: 503 }];
    expect((await get(file(f.id, "/noi-dung"), sess.plain)).status).toBe(502);
    drive.refreshTokens = new Set();
    forgetAccessToken(A);
    const res = await get(file(f.id, "/noi-dung"), sess.plain);
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Mất kết nối Drive");
    expect((await rows(`select status from drive_connection`))[0].status).toBe("lost");
  });

  it("lost already: 409 without calling Drive", async () => {
    const f = await addFile("a.pdf", "application/pdf");
    await owner.query(`update drive_connection set status = 'lost'`);
    const before = drive.calls.length;
    expect((await get(file(f.id, "/noi-dung"), sess.plain)).status).toBe(409);
    expect(drive.calls.length).toBe(before);
  });
});

describe("thumbnail", () => {
  it("Drive's own picture, as an image, private", async () => {
    const f = await addFile("a.jpg", "image/jpeg", { thumb: true });
    const res = await get(file(f.id, "/thu-nho"), sess.plain);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toMatch(/private/);
    expect(await res.text()).toBe("THUMB");
  });
  it("none from Drive, or not an image: 404", async () => {
    const a = await addFile("a.jpg", "image/jpeg");
    expect((await get(file(a.id, "/thu-nho"), sess.plain)).status).toBe(404);
    const b = await addFile("b.pdf", "application/pdf", { thumb: true });
    expect((await get(file(b.id, "/thu-nho"), sess.plain)).status).toBe(404);
  });
});
