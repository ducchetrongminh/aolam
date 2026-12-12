// Google Drive access of one unit (spec 013, ADR 0023, 0024). Every Drive call goes through here,
// with an injectable `fetch`, so tests run against a fake Drive and never call Google.
import { decryptToken } from "./drive-crypto";
import type { Env } from "./env";

/** Google's addresses; an E2E run points them at its fake (never in production). */
function urls(env: Env) {
  const fake =
    env.TEST_LOGIN === "1" && env.APP_ENV !== "production" ? env.DRIVE_FAKE_BASE : undefined;
  if (fake)
    return {
      token: `${fake}/token`,
      revoke: `${fake}/revoke`,
      api: `${fake}/drive/v3/files`,
      upload: `${fake}/upload/drive/v3/files`,
    };
  return {
    token: "https://oauth2.googleapis.com/token",
    revoke: "https://oauth2.googleapis.com/revoke",
    api: "https://www.googleapis.com/drive/v3/files",
    upload: "https://www.googleapis.com/upload/drive/v3/files",
  };
}
const FOLDER = "application/vnd.google-apps.folder";

/** What the module needs of a `drive_connection` row. */
export type DriveConn = { unitId: number; tokenEnc: Uint8Array; keyVersion: number };

/** The refresh token no longer works (revoked, expired, key lost): caller sets `status = 'lost'`. */
export class DriveLost extends Error {
  constructor() {
    super("Mất kết nối Drive, kết nối lại");
  }
}

export type DriveErrorKind = "quota" | "not_found" | "rate" | "forbidden" | "unavailable" | "other";

/** A Drive error with a message ready to show (Vietnamese). */
export class DriveError extends Error {
  constructor(
    readonly kind: DriveErrorKind,
    readonly status: number,
  ) {
    super(MESSAGES[kind]);
  }
}

const MESSAGES: Record<DriveErrorKind, string> = {
  quota: "Google Drive của đơn vị đã hết dung lượng. Dọn bớt trên Drive rồi thử lại.",
  not_found: "File không còn trên Drive.",
  rate: "Google Drive đang bận. Chờ một lát rồi thử lại.",
  forbidden: "Google Drive không cho phép thao tác này. Người quản lý kiểm tra lại quyền Drive.",
  unavailable: "Không kết nối được Google Drive lúc này. Thử lại sau.",
  other: "Google Drive báo lỗi. Thử lại sau.",
};

/** The one place a Drive HTTP failure becomes a DriveError. */
export async function driveError(res: Response): Promise<DriveError> {
  let reason = "";
  try {
    const body = (await res.clone().json()) as { error?: { errors?: { reason?: string }[] } };
    reason = body.error?.errors?.[0]?.reason ?? "";
  } catch {}
  const s = res.status;
  if (s === 404) return new DriveError("not_found", s);
  if (/storageQuota|quotaExceeded|teamDriveFileLimit/i.test(reason))
    return new DriveError("quota", s);
  if (s === 429 || /rateLimit/i.test(reason)) return new DriveError("rate", s);
  if (s === 403) return new DriveError("forbidden", s);
  if (s >= 500) return new DriveError("unavailable", s);
  return new DriveError("other", s);
}

// Access tokens live about an hour; kept per unit in isolate memory only, never stored.
const cache = new Map<number, { token: string; expires: number }>();
const SKEW = 60_000;

/** Forget the cached access token (on disconnect, reconnect, lost). */
export const forgetAccessToken = (unitId: number) => cache.delete(unitId);

/** A child of a folder as `listChildren` returns it. */
export type ChildMeta = { id: string; name: string; isFolder: boolean; size: number };

export type FileMeta = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  parents: string[];
  trashed: boolean;
  thumbnailLink?: string;
};

export function driveFor(env: Env, conn: DriveConn, fetchImpl: typeof fetch = fetch) {
  const u = urls(env);
  const refreshToken = () =>
    decryptToken(env.DRIVE_TOKEN_KEY, conn.unitId, conn.keyVersion, conn.tokenEnc);

  async function accessToken(force = false): Promise<string> {
    const hit = cache.get(conn.unitId);
    if (!force && hit && hit.expires - SKEW > Date.now()) return hit.token;
    cache.delete(conn.unitId);
    let refresh: string;
    try {
      refresh = await refreshToken();
    } catch {
      throw new DriveLost(); // wrong or missing key, or a damaged row: same as a lost grant
    }
    const res = await fetchImpl(u.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refresh,
        client_id: env.GOOGLE_CLIENT_ID ?? "",
        client_secret: env.GOOGLE_CLIENT_SECRET ?? "",
      }),
    });
    if (res.status === 400 || res.status === 401) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (body.error === "invalid_grant" || res.status === 401) throw new DriveLost();
      throw new DriveError("other", res.status);
    }
    if (!res.ok) throw await driveError(res);
    const t = (await res.json()) as { access_token: string; expires_in: number };
    cache.set(conn.unitId, { token: t.access_token, expires: Date.now() + t.expires_in * 1000 });
    return t.access_token;
  }

  /** Authorized call; one retry with a fresh token if Google says 401. */
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const token = await accessToken(attempt > 0);
      const headers = new Headers(init.headers);
      headers.set("authorization", `Bearer ${token}`);
      const res = await fetchImpl(url, { ...init, headers });
      if (res.status === 401 && attempt === 0) continue;
      if (res.status === 401) throw new DriveLost();
      return res;
    }
  }
  const ok = async (res: Response) => {
    if (!res.ok) throw await driveError(res);
    return res;
  };
  const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

  return {
    /** Finds the folder `name` under `parent` that the app made, else creates it. No parent = My Drive root. */
    async ensureFolder(name: string, parent?: string): Promise<string> {
      const where = [
        `name = '${q(name)}'`,
        `mimeType = '${FOLDER}'`,
        "trashed = false",
        parent ? `'${q(parent)}' in parents` : "'root' in parents",
      ].join(" and ");
      const found = (await (
        await ok(
          await call(
            `${u.api}?${new URLSearchParams({ q: where, fields: "files(id)", pageSize: "1" })}`,
          ),
        )
      ).json()) as { files: { id: string }[] };
      if (found.files[0]) return found.files[0].id;
      const made = (await (
        await ok(
          await call(`${u.api}?fields=id`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name,
              mimeType: FOLDER,
              ...(parent ? { parents: [parent] } : {}),
            }),
          }),
        )
      ).json()) as { id: string };
      return made.id;
    },

    /**
     * What the app made inside `parent`, not trashed (spec 013 "làm mới khi mở thư mục"). With
     * `drive.file` Drive only lists what the app created. Up to 5 pages of 1000; `complete` is false
     * when there was more, so the caller never takes "not in the list" for "deleted".
     */
    async listChildren(parent: string): Promise<{ children: ChildMeta[]; complete: boolean }> {
      const children: ChildMeta[] = [];
      let token: string | undefined;
      for (let page = 0; page < 5; page++) {
        const res = await ok(
          await call(
            `${u.api}?${new URLSearchParams({
              q: `'${q(parent)}' in parents and trashed = false`,
              fields: "nextPageToken,files(id,name,mimeType,size)",
              pageSize: "1000",
              ...(token ? { pageToken: token } : {}),
            })}`,
          ),
        );
        const body = (await res.json()) as {
          nextPageToken?: string;
          files?: { id: string; name: string; mimeType: string; size?: string }[];
        };
        for (const f of body.files ?? [])
          children.push({
            id: f.id,
            name: f.name,
            isFolder: f.mimeType === FOLDER,
            size: Number(f.size ?? 0),
          });
        token = body.nextPageToken;
        if (!token) return { children, complete: true };
      }
      return { children, complete: false };
    },

    /** Moves a folder (or file) from one parent to another; its contents go with it. */
    async moveFolder(id: string, newParent: string, oldParent: string): Promise<void> {
      await ok(
        await call(
          `${u.api}/${encodeURIComponent(id)}?${new URLSearchParams({
            addParents: newParent,
            removeParents: oldParent,
            fields: "id",
          })}`,
          { method: "PATCH", headers: { "content-type": "application/json" }, body: "{}" },
        ),
      );
    },

    /** Starts a resumable session; `origin` lets the browser PUT the bytes later (ADR 0024). Returns the session URL. */
    async startUpload(o: {
      name: string;
      mime: string;
      size: number;
      parent: string;
      origin: string;
    }) {
      const res = await ok(
        await call(`${u.upload}?uploadType=resumable&fields=id`, {
          method: "POST",
          headers: {
            "content-type": "application/json; charset=UTF-8",
            "x-upload-content-type": o.mime,
            "x-upload-content-length": String(o.size),
            origin: o.origin,
          },
          body: JSON.stringify({ name: o.name, mimeType: o.mime, parents: [o.parent] }),
        }),
      );
      const url = res.headers.get("location");
      if (!url) throw new DriveError("other", res.status);
      return url;
    },

    /**
     * Sends a small file in one request (multipart). Only for the AI upload tools (spec 017, ADR 0035):
     * the web sends big files from the browser, resumable (above). Returns the new file's id.
     */
    async uploadBytes(o: {
      name: string;
      mime: string;
      parent: string;
      bytes: Uint8Array<ArrayBuffer>;
    }): Promise<string> {
      const b = `aolam${crypto.randomUUID().replace(/-/g, "")}`;
      const head =
        `--${b}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n` +
        `${JSON.stringify({ name: o.name, mimeType: o.mime, parents: [o.parent] })}\r\n` +
        `--${b}\r\ncontent-type: ${o.mime}\r\n\r\n`;
      const res = await ok(
        await call(`${u.upload}?uploadType=multipart&fields=id`, {
          method: "POST",
          headers: { "content-type": `multipart/related; boundary=${b}` },
          body: new Blob([head, o.bytes, `\r\n--${b}--`]),
        }),
      );
      const id = ((await res.json()) as { id?: string }).id;
      if (!id) throw new DriveError("other", res.status);
      return id;
    },

    async getFile(id: string): Promise<FileMeta> {
      const fields = "id,name,mimeType,size,parents,trashed,thumbnailLink";
      const f = (await (
        await ok(await call(`${u.api}/${encodeURIComponent(id)}?fields=${fields}`))
      ).json()) as Omit<FileMeta, "size"> & { size?: string };
      return { ...f, parents: f.parents ?? [], size: Number(f.size ?? 0) };
    },

    /** The file the browser says it finished: in the folder the Worker chose, not trashed, not empty. */
    async verifyFile(id: string, parent: string): Promise<FileMeta | null> {
      let f: FileMeta;
      try {
        f = await this.getFile(id);
      } catch (e) {
        if (e instanceof DriveError && e.kind === "not_found") return null;
        throw e;
      }
      return f.trashed || f.size <= 0 || !f.parents.includes(parent) ? null : f;
    },

    /** The Drive response, body not read; `range` is the browser's Range header. */
    async download(id: string, range?: string | null): Promise<Response> {
      return ok(
        await call(`${u.api}/${encodeURIComponent(id)}?alt=media`, {
          headers: range ? { range } : {},
        }),
      );
    },

    /** Drive's own small picture, or null when it has none. Google's link carries its own key; no bearer sent. */
    async thumbnail(id: string): Promise<Response | null> {
      const link = (await this.getFile(id)).thumbnailLink;
      if (!link || !/^https:\/\/[a-z0-9.-]*\.google(usercontent)?\.com\//i.test(link)) return null;
      const res = await fetchImpl(link);
      return res.ok ? res : null;
    },

    async rename(id: string, name: string): Promise<void> {
      await ok(
        await call(`${u.api}/${encodeURIComponent(id)}?fields=id`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name }),
        }),
      );
    },

    /** Deletes the file; already gone counts as deleted (ADR 0024). */
    async remove(id: string): Promise<void> {
      const res = await call(`${u.api}/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.status !== 404) await ok(res);
    },

    /** Best effort: never throws. */
    async revoke(): Promise<void> {
      try {
        await fetchImpl(u.revoke, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: await refreshToken() }),
        });
      } catch {}
      cache.delete(conn.unitId);
    },
  };
}

export type Drive = ReturnType<typeof driveFor>;
