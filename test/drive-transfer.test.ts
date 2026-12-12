import { describe, expect, it } from "vitest";
import {
  askOffset,
  CHUNK,
  contentRange,
  formatSize,
  postJson,
  receivedFrom,
  sendChunks,
  UploadError,
  // @ts-expect-error plain browser ES module, no types
} from "../public/drive-transfer.js";

const file = (n: number) => new Blob([new Uint8Array(n)]);
type Reply = { status: number; range?: string; body?: unknown };
/** A `fetch` that answers from a script and records the headers it saw. */
function script(replies: (Reply | Error)[]) {
  const seen: { range: string; len: number | null }[] = [];
  const fetchImpl = async (_u: string, init: RequestInit) => {
    const h = new Headers(init.headers);
    seen.push({
      range: h.get("content-range") ?? "",
      len: init.body ? (init.body as Blob).size : null,
    });
    const r = replies.shift();
    if (!r) throw new Error("no more replies");
    if (r instanceof Error) throw r;
    return new Response(r.body ? JSON.stringify(r.body) : "", {
      status: r.status,
      headers: r.range ? { Range: r.range } : {},
    });
  };
  return { fetchImpl, seen };
}

describe("pure helpers", () => {
  it("chunk is a multiple of 256 KiB", () => expect(CHUNK % (256 * 1024)).toBe(0));
  it("sizes use the Vietnamese comma", () => {
    expect(formatSize(4_800_000)).toBe("4,6 MB");
    expect(formatSize(1_048_576)).toBe("1,0 MB");
    expect(formatSize(980 * 1024)).toBe("980 KB");
    expect(formatSize(1)).toBe("1 KB");
  });
  it("Content-Range has an inclusive end", () => {
    expect(contentRange(0, 10, 25)).toBe("bytes 0-9/25");
    expect(contentRange(20, 25, 25)).toBe("bytes 20-24/25");
  });
  it("Range header: bytes received; none = 0; odd = unknown", () => {
    expect(receivedFrom("bytes=0-9")).toBe(10);
    expect(receivedFrom(null)).toBe(0);
    expect(receivedFrom("")).toBe(0);
    expect(receivedFrom("bytes=5-9")).toBeNull();
    expect(receivedFrom("what")).toBeNull();
  });
});

describe("sendChunks", () => {
  it("sends in order, 308 until the last chunk answers 200 with the id", async () => {
    const s = script([{ status: 308 }, { status: 308 }, { status: 200, body: { id: "D1" } }]);
    const progress: number[] = [];
    const id = await sendChunks("u", file(25), {
      chunk: 10,
      fetchImpl: s.fetchImpl,
      onProgress: (n: number) => progress.push(n),
    });
    expect(id).toBe("D1");
    expect(s.seen.map((x) => x.range)).toEqual([
      "bytes 0-9/25",
      "bytes 10-19/25",
      "bytes 20-24/25",
    ]);
    expect(s.seen.map((x) => x.len)).toEqual([10, 10, 5]);
    expect(progress).toEqual([10, 20, 25]);
  });

  it("a small file is one chunk", async () => {
    const s = script([{ status: 200, body: { id: "D2" } }]);
    expect(await sendChunks("u", file(7), { fetchImpl: s.fetchImpl })).toBe("D2");
    expect(s.seen[0]?.range).toBe("bytes 0-6/7");
  });

  it("starts from the offset it is given (resume)", async () => {
    const s = script([{ status: 200, body: { id: "D3" } }]);
    await sendChunks("u", file(25), { from: 20, chunk: 10, fetchImpl: s.fetchImpl });
    expect(s.seen[0]?.range).toBe("bytes 20-24/25");
  });

  it("network failure is a retryable UploadError, not a raw TypeError", async () => {
    const s = script([new TypeError("Failed to fetch")]);
    const e = await sendChunks("u", file(5), { fetchImpl: s.fetchImpl }).catch(
      (x: unknown) => x as { kind: string; message: string; name: string },
    );
    expect(e).toBeInstanceOf(UploadError);
    expect(e.kind).toBe("network");
    expect(e.message).toContain("Mất kết nối mạng");
  });

  it("abort passes through untouched", async () => {
    const abort = Object.assign(new Error("x"), { name: "AbortError" });
    const s = script([abort]);
    const e = await sendChunks("u", file(5), { fetchImpl: s.fetchImpl }).catch(
      (x: unknown) => x as { kind: string; message: string; name: string },
    );
    expect(e.name).toBe("AbortError");
  });

  it("session gone (404/410) and Google refusing are told apart", async () => {
    for (const [status, kind] of [
      [404, "gone"],
      [410, "gone"],
      [403, "drive"],
      [500, "drive"],
    ] as const) {
      const e = await sendChunks("u", file(5), { fetchImpl: script([{ status }]).fetchImpl }).catch(
        (x: unknown) => x as { kind: string },
      );
      expect(e.kind, String(status)).toBe(kind);
    }
  });
});

describe("askOffset", () => {
  it("reads how much Google has", async () => {
    const s = script([{ status: 308, range: "bytes=0-9" }]);
    expect(await askOffset("u", 25, { fetchImpl: s.fetchImpl })).toBe(10);
    expect(s.seen[0]?.range).toBe("bytes */25");
  });
  it("nothing yet = 0; complete = done with the id; unreadable = null", async () => {
    expect(await askOffset("u", 25, { fetchImpl: script([{ status: 308 }]).fetchImpl })).toBe(0);
    expect(
      await askOffset("u", 25, {
        fetchImpl: script([{ status: 200, body: { id: "D" } }]).fetchImpl,
      }),
    ).toEqual({ done: true, driveId: "D" });
    expect(
      await askOffset("u", 25, { fetchImpl: script([{ status: 308, range: "zzz" }]).fetchImpl }),
    ).toBeNull();
  });
});

describe("postJson", () => {
  const reply = (status: number, body: unknown) => async () =>
    new Response(JSON.stringify(body), { status });
  it("returns the JSON body", async () => {
    expect(await postJson("/x", { a: 1 }, reply(200, { ok: 1 }))).toEqual({ ok: 1 });
  });
  it("maps a failure to UploadError with the server text, lost kept", async () => {
    const e = await postJson("/x", {}, reply(409, { error: "Mất", code: "lost" })).catch(
      (x: unknown) => x,
    );
    expect(e).toBeInstanceOf(UploadError);
    expect((e as UploadError & { code: string }).code).toBe("lost");
    expect((e as Error).message).toBe("Mất");
  });
  it("network failure is kind network", async () => {
    const e = await postJson("/x", {}, async () => {
      throw new TypeError("fail");
    }).catch((x: unknown) => x);
    expect((e as { kind: string }).kind).toBe("network");
  });
});
