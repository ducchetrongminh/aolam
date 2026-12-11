import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Spec 008 T2: the form, validation and what is saved. The browser script is tested in e2e.
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
let A: number;
let B: number;
let leaderA: number;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đoàn Chiên Con");
  B = await seedUnit(owner, "Đoàn Khác");
  leaderA = await seedLeader(owner, A, "a@example.com");
  await seedLeader(owner, B, "b@example.com");
});
afterAll(async () => {
  await owner.query(`delete from feedback`);
  await resetUnits(owner);
  await owner.end();
});
beforeEach(() => owner.query(`delete from feedback`));

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const jpeg = (n = 1000) =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(n).fill(7)])], "a.jpg", {
    type: "image/jpeg",
  });
const png = () =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], "b.png", { type: "image/png" });
const pdf = () =>
  new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2])], "c.pdf", { type: "application/pdf" });

type Fields = { kind?: string; body?: string; tu?: string; debug?: string; hinh?: File[] };
function send(cookie: string, f: Fields, headers: Record<string, string> = {}) {
  const fd = new FormData();
  fd.set("kind", f.kind ?? "gop_y");
  fd.set("body", f.body ?? "");
  if (f.tu !== undefined) fd.set("tu", f.tu);
  if (f.debug !== undefined) fd.set("debug", f.debug);
  for (const h of f.hinh ?? []) fd.append("hinh", h);
  return call("/gop-y", { method: "POST", headers: { cookie, ...headers }, body: fd });
}
const rows = async () => (await owner.query(`select * from feedback order by id`)).rows;
const imageCount = async () =>
  (await owner.query(`select count(*)::int c from feedback_image`)).rows[0].c as number;

describe("access", () => {
  it("logged-out visitors are sent to log in, nothing is saved", async () => {
    const g = await call("/gop-y");
    expect(g.status).toBe(302);
    expect(g.headers.get("location")).toContain("/dang-nhap");
    const p = await send("", { body: "xin chào" });
    expect(p.status).toBe(302);
    expect(p.headers.get("location")).toContain("/dang-nhap");
    expect(await rows()).toHaveLength(0);
  });

  it("every logged-in page has the Góp ý link; logged-out pages do not", async () => {
    const cookie = await login("a@example.com");
    for (const path of ["/", "/don-vi-cua-toi", `/don-vi/${A}`]) {
      const html = await (await call(path, { headers: { cookie } })).text();
      expect(html, path).toContain('href="/gop-y"');
    }
    expect(await (await call("/dang-nhap")).text()).not.toContain('href="/gop-y"');
  });

  it("has no screen to list submissions", async () => {
    const cookie = await login("a@example.com");
    for (const path of ["/gop-y/danh-sach", "/gop-y/1", "/gop-y/tat-ca"]) {
      expect((await call(path, { headers: { cookie } })).status, path).toBe(404);
    }
  });
});

describe("form page", () => {
  it("shows the kinds, the textarea, the camera-capable file input and the unit's name", async () => {
    const cookie = await login("a@example.com");
    const html = await (
      await call(`/gop-y?tu=${encodeURIComponent(`/don-vi/${A}/diem-danh?x=1`)}`, {
        headers: { cookie },
      })
    ).text();
    expect(html).toContain('value="gop_y"');
    expect(html).toContain('value="bao_loi"');
    expect(html).toContain("Đoàn Chiên Con");
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="image\/\*"[^>]*multiple/);
    expect(html).toContain(`value="/don-vi/${A}/diem-danh"`); // query string dropped
    expect(html).toContain("Đừng đính kèm hình có tên, mặt trẻ em");
  });

  it("does not show the name of a unit the person is not in; falls back to Referer", async () => {
    const cookie = await login("a@example.com");
    const other = await (await call(`/gop-y?tu=/don-vi/${B}`, { headers: { cookie } })).text();
    expect(other).not.toContain("Đoàn Khác");
    const ref = await (
      await call("/gop-y", {
        headers: { cookie, referer: `http://localhost/don-vi/${A}/tuan?z=1` },
      })
    ).text();
    expect(ref).toContain(`value="/don-vi/${A}/tuan"`);
    expect(ref).toContain("Đoàn Chiên Con");
  });

  it("never sends the person to another site", async () => {
    const cookie = await login("a@example.com");
    for (const tu of ["//evil.example", "https://evil.example", "/\\evil.example"]) {
      const html = await (
        await call(`/gop-y?tu=${encodeURIComponent(tu)}`, { headers: { cookie } })
      ).text();
      expect(html, tu).toContain('name="tu" value="/"');
    }
  });
});

describe("saving", () => {
  it("saves a góp ý with kind, text, unit, sender; then thanks once on the page they return to", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "  Mong có xuất theo tháng  ", tu: `/don-vi/${A}` });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`/don-vi/${A}`);
    const [r, ...rest] = await rows();
    expect(rest).toHaveLength(0);
    expect(r).toMatchObject({
      kind: "gop_y",
      body: "Mong có xuất theo tháng",
      unit_id: A,
      leader_id: leaderA,
      debug: null,
    });
    expect(r.created_at).toBeInstanceOf(Date);

    const flash =
      res.headers
        .getSetCookie()
        .find((c) => c.startsWith("da-gui="))
        ?.split(";")[0] ?? "";
    const back = await (
      await call(`/don-vi/${A}`, { headers: { cookie: `${cookie}; ${flash}` } })
    ).text();
    expect(back).toContain("Đã gửi, cảm ơn");
    expect(back.indexOf("Đã gửi, cảm ơn")).toBeGreaterThan(back.indexOf("</h1>"));
    const again = await call(`/don-vi/${A}`, { headers: { cookie } });
    expect(await again.text()).not.toContain("Đã gửi, cảm ơn");
  });

  it("saves with no unit when sent from outside a unit or from a unit they are not in", async () => {
    const cookie = await login("a@example.com");
    await send(cookie, { body: "một", tu: "/don-vi-cua-toi" });
    await send(cookie, { body: "hai", tu: `/don-vi/${B}` });
    const r = await rows();
    expect(r.map((x) => [x.unit_id, x.leader_id])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it("saves up to 3 compressed images", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "", hinh: [jpeg(), jpeg(), jpeg()] });
    expect(res.status).toBe(303);
    expect(await imageCount()).toBe(3);
  });

  it("báo lỗi stores the cleaned debug with the session code; góp ý stores none", async () => {
    const cookie = await login("a@example.com");
    const debug = JSON.stringify({
      trang: `/don-vi/${A}/diem-danh?ten=Nguyen`,
      trinh_duyet: "UA",
      ho_ten: "Nguyễn Văn A",
    });
    await send(cookie, { kind: "bao_loi", body: "lỗi", tu: `/don-vi/${A}`, debug });
    await send(cookie, { kind: "gop_y", body: "ý", tu: `/don-vi/${A}`, debug });
    const [bug, idea] = await rows();
    expect(bug.kind).toBe("bao_loi");
    expect(bug.debug).toMatchObject({ trang: `/don-vi/${A}/diem-danh`, trinh_duyet: "UA" });
    expect(bug.debug.phien).toMatch(/^[0-9a-f]{12}$/);
    expect(JSON.stringify(bug.debug)).not.toMatch(/Nguyễn|ten=/);
    expect(idea.debug).toBeNull();
  });
});

describe("refusals (all in Vietnamese, nothing saved)", () => {
  it("empty text and no image", async () => {
    const cookie = await login("a@example.com");
    for (const body of ["", "   \n "]) {
      const res = await send(cookie, { body });
      expect(res.status).toBe(422);
      expect(await res.text()).toContain("Nhập nội dung hoặc đính kèm hình.");
    }
    expect(await rows()).toHaveLength(0);
  });

  it("text over 4000 characters", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "a".repeat(4001) });
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("dài quá 4000 ký tự");
    expect(await rows()).toHaveLength(0);
  });

  it("more than 3 images", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "x", hinh: [jpeg(), jpeg(), jpeg(), jpeg()] });
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("tối đa 3 hình");
    expect(await rows()).toHaveLength(0);
  });

  it("a file that is not an image, and an image not shrunk, are both named at once", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "", hinh: [pdf(), png()] });
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("Sửa 2 chỗ");
    expect(html).toContain("Tệp c.pdf không phải hình");
    expect(html).toContain("Hình b.png chưa được thu nhỏ");
    expect(await rows()).toHaveLength(0);
  });

  it("an image still over 400 KB, and the text typed is kept", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "giữ chữ này", hinh: [jpeg(400_001)] });
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("vẫn quá lớn sau khi thu nhỏ");
    expect(html).toContain("giữ chữ này");
    expect(html).toContain("chọn lại hình");
    expect(await rows()).toHaveLength(0);
  });

  it("a request body past the limit is refused before it is read", async () => {
    const cookie = await login("a@example.com");
    const res = await send(cookie, { body: "x" }, { "content-length": "11000000" });
    expect(res.status).toBe(413);
    expect(await res.text()).toContain("Hình quá lớn");
    expect(await rows()).toHaveLength(0);
  });
});
