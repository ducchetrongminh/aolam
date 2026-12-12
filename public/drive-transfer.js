// The part of the upload that talks to Google (spec 013, ADR 0024): the browser sends the file to a
// resumable session the Worker started. ES module, no DOM: Node tests drive it with a fake `fetch`.

/** Chunk size: a multiple of 256 KiB, as Google requires for every chunk but the last. */
export const CHUNK = 8 * 1024 * 1024;

/** "4,6 MB", "980 KB": Vietnamese decimal comma. */
export function formatSize(n) {
  if (n >= 1048576) return `${(n / 1048576).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Header of one chunk: `bytes start-end/total`, `end` inclusive. */
export function contentRange(start, end, total) {
  return `bytes ${start}-${end - 1}/${total}`;
}

/** Bytes Google already has, from a `Range: bytes=0-N` header; no header = nothing yet; unreadable = null. */
export function receivedFrom(range) {
  if (range === null || range === undefined || range === "") return 0;
  const m = /^bytes=0-(\d+)$/.exec(range);
  return m ? Number(m[1]) + 1 : null;
}

export class UploadError extends Error {
  /** @param {string} message Vietnamese text for the screen. @param {"network"|"drive"|"quota"|"gone"} kind */
  constructor(message, kind) {
    super(message);
    this.kind = kind;
  }
}

const NETWORK = "Mất kết nối mạng. Bấm thử lại, ứng dụng tải tiếp phần còn lại.";

async function put(fetchImpl, url, init) {
  try {
    return await fetchImpl(url, { method: "PUT", ...init });
  } catch (e) {
    if (e && e.name === "AbortError") throw e;
    throw new UploadError(NETWORK, "network");
  }
}

function failed(res) {
  if (res.status === 404 || res.status === 410)
    return new UploadError("Phiên tải lên đã hết hạn. Bấm thử lại để bắt đầu lại.", "gone");
  if (res.status === 403 || res.status === 429)
    return new UploadError("Google Drive từ chối hoặc đang bận. Thử lại sau ít phút.", "drive");
  return new UploadError("Google Drive báo lỗi khi tải lên. Bấm thử lại.", "drive");
}

/**
 * Asks Google how much of the session it has. Returns the byte count, `{ done, driveId }` when the
 * file is complete, or null when the answer cannot be read (then the caller starts a new session).
 */
export async function askOffset(sessionUrl, total, { fetchImpl = fetch, signal } = {}) {
  const res = await put(fetchImpl, sessionUrl, {
    headers: { "Content-Range": `bytes */${total}` },
    signal,
  });
  if (res.status === 200 || res.status === 201) return { done: true, driveId: (await res.json()).id };
  if (res.status !== 308) throw failed(res);
  return receivedFrom(res.headers.get("Range"));
}

/**
 * Sends `file` from `from` to the end in chunks; `onProgress(sent, total)` after each. Resolves with
 * the Drive id. Throws UploadError (network, drive, quota, gone) or AbortError.
 */
export async function sendChunks(sessionUrl, file, { from = 0, onProgress = () => {}, signal, fetchImpl = fetch, chunk = CHUNK } = {}) {
  const total = file.size;
  let offset = from;
  while (offset < total) {
    const end = Math.min(offset + chunk, total);
    const res = await put(fetchImpl, sessionUrl, {
      headers: { "Content-Range": contentRange(offset, end, total) },
      body: file.slice(offset, end),
      signal,
    });
    if (res.status === 200 || res.status === 201) {
      onProgress(total, total);
      return (await res.json()).id;
    }
    if (res.status !== 308) throw failed(res);
    offset = end;
    onProgress(offset, total);
  }
  // Every byte was accepted but Google has not said "done": ask once.
  const state = await askOffset(sessionUrl, total, { fetchImpl, signal });
  if (state && state.done) return state.driveId;
  throw new UploadError("Google Drive chưa nhận đủ file. Bấm thử lại.", "drive");
}

/** Best effort: tells Google to forget the session after the user cancels. */
export async function dropSession(sessionUrl, fetchImpl = fetch) {
  try {
    await fetchImpl(sessionUrl, { method: "DELETE" });
  } catch {}
}

/** POST JSON to our own server; failures become UploadError (kind "lost" when the connection was revoked). */
export async function postJson(url, body, fetchImpl = fetch) {
  let res;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw new UploadError("Mất kết nối mạng. Bấm thử lại.", "network");
  }
  let data = {};
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    const e = new UploadError(data.error || "Có lỗi, thử lại sau.", data.code === "lost" ? "lost" : "drive");
    e.code = data.code;
    throw e;
  }
  return data;
}
