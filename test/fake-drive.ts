// In-memory Google (token endpoint + Drive v3 subset) for tests: a `fetch` that records calls and
// can be told to fail. CI never calls Google (ADR 0024).
type Item = {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  size: number;
  trashed: boolean;
  thumb?: boolean;
};

export class FakeDrive {
  items = new Map<string, Item>();
  calls: { method: string; url: string; headers: Headers; body: string }[] = [];
  refreshTokens = new Set(["good-refresh"]);
  tokenCalls = 0;
  /** Next Drive API answers (status + Google `reason`), consumed in order. */
  fail: { status: number; reason?: string }[] = [];
  expiresIn = 3600;
  /** Items per list page (for paging tests); unset = everything. */
  pageLimit: number | undefined;
  private n = 0;

  /** A file made straight in the fake (as if the browser had uploaded it). */
  addFile(name: string, mimeType: string, parent: string, size = 100, thumb = false): string {
    const id = `f${++this.n}`;
    this.items.set(id, { id, name, mimeType, parents: [parent], size, trashed: false, thumb });
    return id;
  }

  /** A folder made straight in the fake (a connection's root folder). */
  ensureFolderRaw(name: string): string {
    const id = `f${++this.n}`;
    this.items.set(id, {
      id,
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [],
      size: 0,
      trashed: false,
    });
    return id;
  }

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
    );
    const headers = new Headers(init.headers);
    const body =
      init.body instanceof Blob ? await init.body.text() : init.body ? String(init.body) : "";
    this.calls.push({ method: init.method ?? "GET", url: url.href, headers, body });
    const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
      new Response(JSON.stringify(o), {
        status,
        headers: { "content-type": "application/json", ...extra },
      });

    if (url.host === "oauth2.googleapis.com" && url.pathname === "/token") {
      this.tokenCalls++;
      const p = new URLSearchParams(body);
      if (!this.refreshTokens.has(p.get("refresh_token") ?? ""))
        return json({ error: "invalid_grant" }, 400);
      return json({ access_token: `at-${this.tokenCalls}`, expires_in: this.expiresIn });
    }
    if (url.host === "oauth2.googleapis.com" && url.pathname === "/revoke") return json({});
    if (url.host === "lh3.googleusercontent.com")
      return new Response("THUMB", { headers: { "content-type": "image/jpeg" } });

    if (!/^Bearer at-/.test(headers.get("authorization") ?? "")) return json({}, 401);
    const f = this.fail.shift();
    if (f) return json({ error: { errors: [{ reason: f.reason ?? "" }] } }, f.status);

    const path = url.pathname;
    if (path === "/upload/drive/v3/files" && url.searchParams.get("uploadType") === "multipart") {
      // One-request upload (spec 017, AI upload): metadata part, then the bytes (ASCII in tests).
      const m =
        /^--(\S+)\r\n.*?\r\n\r\n(\{.*?\})\r\n--\1\r\ncontent-type: .*?\r\n\r\n([\s\S]*)\r\n--\1--$/s.exec(
          body,
        );
      if (!m) return json({}, 400);
      const meta = JSON.parse(m[2] as string) as {
        name: string;
        mimeType: string;
        parents: string[];
      };
      const id = `f${++this.n}`;
      this.items.set(id, {
        id,
        name: meta.name,
        mimeType: meta.mimeType,
        parents: meta.parents,
        size: (m[3] as string).length,
        trashed: false,
      });
      return json({ id });
    }
    if (path === "/upload/drive/v3/files") {
      const meta = JSON.parse(body) as { name: string; mimeType: string; parents: string[] };
      const id = `f${++this.n}`;
      this.items.set(id, {
        id,
        name: meta.name,
        mimeType: meta.mimeType,
        parents: meta.parents,
        size: 0,
        trashed: false,
      });
      return new Response("", { headers: { location: `https://upload.fake/session/${id}` } });
    }
    if (path === "/drive/v3/files" && (init.method ?? "GET") === "GET") {
      const qs = url.searchParams.get("q") ?? "";
      const name = /name = '((?:[^'\\]|\\.)*)'/.exec(qs)?.[1]?.replace(/\\(.)/g, "$1");
      const parent = /'([^']+)' in parents/.exec(qs)?.[1];
      if (name === undefined) {
        // listChildren: everything the app made in `parent`
        const kids = [...this.items.values()].filter(
          (i) => !i.trashed && i.parents.includes(parent ?? ""),
        );
        const from = Number(url.searchParams.get("pageToken") ?? 0);
        const page = this.pageLimit ? kids.slice(from, from + this.pageLimit) : kids;
        const more = this.pageLimit && from + this.pageLimit < kids.length;
        return json({
          ...(more ? { nextPageToken: String(from + (this.pageLimit ?? 0)) } : {}),
          files: page.map((i) => ({
            id: i.id,
            name: i.name,
            mimeType: i.mimeType,
            ...(i.mimeType.endsWith("folder") ? {} : { size: String(i.size) }),
          })),
        });
      }
      const files = [...this.items.values()].filter(
        (i) =>
          i.name === name &&
          !i.trashed &&
          i.mimeType.endsWith("folder") &&
          i.parents.includes(parent ?? ""),
      );
      return json({ files: files.map((i) => ({ id: i.id })) });
    }
    if (path === "/drive/v3/files" && init.method === "POST") {
      const m = JSON.parse(body) as { name: string; mimeType: string; parents?: string[] };
      const id = `f${++this.n}`;
      this.items.set(id, {
        id,
        name: m.name,
        mimeType: m.mimeType,
        parents: m.parents ?? ["root"],
        size: 0,
        trashed: false,
      });
      return json({ id });
    }
    const id = decodeURIComponent(path.split("/").pop() ?? "");
    const item = this.items.get(id);
    if (!item) return json({ error: { errors: [{ reason: "notFound" }] } }, 404);
    if (init.method === "DELETE") {
      this.items.delete(id);
      return new Response(null, { status: 204 });
    }
    if (init.method === "PATCH") {
      const add = url.searchParams.get("addParents");
      const remove = url.searchParams.get("removeParents");
      if (add || remove) {
        item.parents = [...item.parents.filter((p) => p !== remove), ...(add ? [add] : [])];
      } else item.name = (JSON.parse(body) as { name: string }).name;
      return json({ id });
    }
    if (url.searchParams.get("alt") === "media") {
      const r = headers.get("range");
      return new Response(`bytes-of-${id}`, {
        status: r ? 206 : 200,
        headers: {
          "content-type": item.mimeType,
          "accept-ranges": "bytes",
          "set-cookie": "leak=1",
          "x-goog-secret": "leak",
          ...(r ? { "content-range": "bytes 0-3/100" } : {}),
        },
      });
    }
    return json({
      id,
      name: item.name,
      mimeType: item.mimeType,
      parents: item.parents,
      size: String(item.size),
      trashed: item.trashed,
      ...(item.thumb ? { thumbnailLink: "https://lh3.googleusercontent.com/t=s220" } : {}),
    });
  };

  /** Pretends the browser finished uploading `id`. */
  finish(id: string, size = 10) {
    const i = this.items.get(id);
    if (i) i.size = size;
  }
}
