import { beforeEach, describe, expect, it } from "vitest";
import { DriveError, DriveLost, driveFor, forgetAccessToken } from "../src/drive";
import { encryptToken } from "../src/drive-crypto";
import type { Env } from "../src/env";
import { FakeDrive } from "./fake-drive";

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(3)));
const env = { DRIVE_TOKEN_KEY: KEY, GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "sec" } as Env;
const UNIT = 41;
let fake: FakeDrive;
const conn = async (token = "good-refresh") => ({
  unitId: UNIT,
  keyVersion: 1,
  tokenEnc: await encryptToken(KEY, UNIT, 1, token),
});
const drive = async (token?: string) => driveFor(env, await conn(token), fake.fetch);

beforeEach(() => {
  fake = new FakeDrive();
  forgetAccessToken(UNIT);
});

describe("access token", () => {
  it("is fetched once and reused until 60 s before expiry", async () => {
    const d = await drive();
    await d.ensureFolder("A");
    await d.ensureFolder("B");
    expect(fake.tokenCalls).toBe(1);
    fake.expiresIn = 30; // inside the 60 s skew: never reused
    forgetAccessToken(UNIT);
    await d.ensureFolder("C");
    await d.ensureFolder("D");
    expect(fake.tokenCalls).toBeGreaterThan(3);
  });
  it("invalid_grant, a wrong key or a damaged row throws DriveLost", async () => {
    await expect((await drive("revoked")).ensureFolder("A")).rejects.toBeInstanceOf(DriveLost);
    const c = await conn();
    await expect(
      driveFor({ ...env, DRIVE_TOKEN_KEY: undefined }, c, fake.fetch).ensureFolder("A"),
    ).rejects.toBeInstanceOf(DriveLost);
    await expect(
      driveFor(env, { ...c, unitId: 99 }, fake.fetch).ensureFolder("A"),
    ).rejects.toBeInstanceOf(DriveLost);
  });
  it("one retry with a fresh token on 401, then DriveLost", async () => {
    const d = await drive();
    await d.ensureFolder("A");
    fake.fail.push({ status: 401 });
    await d.ensureFolder("B");
    expect(fake.tokenCalls).toBe(2);
    fake.fail.push({ status: 401 }, { status: 401 });
    await expect(d.ensureFolder("C")).rejects.toBeInstanceOf(DriveLost);
  });
});

describe("folders and upload", () => {
  it("ensureFolder creates once, then finds it (also a name with a quote)", async () => {
    const d = await drive();
    const root = await d.ensureFolder("Aolam");
    const a = await d.ensureFolder("Đơn vị 'A'", root);
    expect(await d.ensureFolder("Đơn vị 'A'", root)).toBe(a);
    expect([...fake.items.values()].filter((i) => i.name === "Đơn vị 'A'")).toHaveLength(1);
  });
  it("startUpload sends the browser Origin and returns the session URL", async () => {
    const d = await drive();
    const parent = await d.ensureFolder("Aolam");
    const url = await d.startUpload({
      name: "a.pdf",
      mime: "application/pdf",
      size: 123,
      parent,
      origin: "https://app.example",
    });
    expect(url).toMatch(/^https:\/\/upload\.fake\/session\//);
    const c = fake.calls.find((x) => x.url.includes("uploadType=resumable"));
    expect(c?.headers.get("origin")).toBe("https://app.example");
    expect(c?.headers.get("x-upload-content-length")).toBe("123");
    expect(JSON.parse(c?.body ?? "{}")).toMatchObject({ name: "a.pdf", parents: [parent] });
  });
  it("verifyFile accepts only a non-empty, untrashed file in the chosen folder", async () => {
    const d = await drive();
    const p = await d.ensureFolder("P");
    const other = await d.ensureFolder("Q");
    const id =
      (await d.startUpload({ name: "a", mime: "image/jpeg", size: 1, parent: p, origin: "o" }))
        .split("/")
        .pop() ?? "";
    expect(await d.verifyFile(id, p)).toBeNull(); // empty: nothing was uploaded
    fake.finish(id);
    expect((await d.verifyFile(id, p))?.name).toBe("a");
    expect(await d.verifyFile(id, other)).toBeNull(); // wrong folder
    const item = fake.items.get(id);
    if (item) item.trashed = true;
    expect(await d.verifyFile(id, p)).toBeNull();
    expect(await d.verifyFile("nope", p)).toBeNull();
  });
});

describe("view, rename, remove, revoke", () => {
  it("download forwards Range", async () => {
    const d = await drive();
    const p = await d.ensureFolder("P");
    const id =
      (await d.startUpload({ name: "v.mp4", mime: "video/mp4", size: 1, parent: p, origin: "o" }))
        .split("/")
        .pop() ?? "";
    const res = await d.download(id, "bytes=0-9");
    expect(res.status).toBe(206);
    expect(fake.calls.at(-1)?.headers.get("range")).toBe("bytes=0-9");
  });
  it("thumbnail uses Drive's link without the bearer token; none gives null", async () => {
    const d = await drive();
    const p = await d.ensureFolder("P");
    const id =
      (await d.startUpload({ name: "a.jpg", mime: "image/jpeg", size: 1, parent: p, origin: "o" }))
        .split("/")
        .pop() ?? "";
    expect(await d.thumbnail(id)).toBeNull();
    const item = fake.items.get(id);
    if (item) item.thumb = true;
    expect(await (await d.thumbnail(id))?.text()).toBe("THUMB");
    expect(fake.calls.at(-1)?.headers.get("authorization")).toBeNull();
  });
  it("rename and remove; remove of a file already gone is fine", async () => {
    const d = await drive();
    const p = await d.ensureFolder("P");
    const id =
      (await d.startUpload({ name: "a", mime: "image/jpeg", size: 1, parent: p, origin: "o" }))
        .split("/")
        .pop() ?? "";
    await d.rename(id, "b");
    expect(fake.items.get(id)?.name).toBe("b");
    await d.remove(id);
    await d.remove(id);
    expect(fake.items.has(id)).toBe(false);
  });
  it("revoke never throws and calls Google's revoke endpoint", async () => {
    const d = await drive();
    await d.revoke();
    expect(fake.calls.some((c) => c.url.includes("/revoke"))).toBe(true);
    await expect(
      driveFor(env, await conn(), (() =>
        Promise.reject(new Error("net"))) as typeof fetch).revoke(),
    ).resolves.toBeUndefined();
  });
});

describe("errors in Vietnamese", () => {
  it.each([
    [403, "storageQuotaExceeded", "quota", /hết dung lượng/],
    [404, "notFound", "not_found", /không còn trên Drive/],
    [429, "", "rate", /bận/],
    [403, "userRateLimitExceeded", "rate", /bận/],
    [403, "forbidden", "forbidden", /không cho phép/],
    [503, "", "unavailable", /Thử lại/],
    [400, "badRequest", "other", /báo lỗi/],
  ] as const)("%s %s", async (status, reason, kind, text) => {
    const d = await drive();
    await d.ensureFolder("warm"); // token fetched; the failure below hits the API
    fake.fail.push({ status, reason });
    const e = await d.getFile("any").catch((x) => x);
    expect(e).toBeInstanceOf(DriveError);
    expect(e.kind).toBe(kind);
    expect(e.message).toMatch(text);
  });
});
