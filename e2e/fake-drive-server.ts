// A small HTTP face on test/fake-drive.ts, so the real Worker (wrangler dev) can talk to a fake
// Google in E2E runs (DRIVE_FAKE_BASE). Specs steer it through /__fake/*.
import { createServer } from "node:http";
import { FakeDrive } from "../test/fake-drive";

const PORT = Number(process.env.FAKE_DRIVE_PORT ?? "8791");
const drive = new FakeDrive();
drive.refreshTokens = new Set(["e2e-refresh"]);

const HOSTS: [RegExp, string][] = [
  [/^\/(token|revoke)$/, "https://oauth2.googleapis.com"],
  [/^/, "https://www.googleapis.com"],
];

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks).toString();
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const send = (status: number, text: string, type = "application/json") => {
    res.writeHead(status, { "content-type": type });
    res.end(text);
  };

  if (url.pathname.startsWith("/__fake/")) {
    const j = body ? JSON.parse(body) : {};
    if (url.pathname === "/__fake/add-file")
      return send(
        200,
        JSON.stringify({ id: drive.addFile(j.name, j.mime, j.parent ?? "root", j.size ?? 100) }),
      );
    if (url.pathname === "/__fake/finish") {
      drive.finish(j.id, j.size);
      return send(200, "{}");
    }
    if (url.pathname === "/__fake/items")
      return send(200, JSON.stringify([...drive.items.values()]));
    if (url.pathname === "/__fake/calls")
      return send(200, JSON.stringify(drive.calls.map((c) => ({ method: c.method, url: c.url }))));
    return send(404, "{}");
  }

  const origin = HOSTS.find(([re]) => re.test(url.pathname))?.[1] ?? "";
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers[k] = v;
  const r = await drive.fetch(`${origin}${url.pathname}${url.search}`, {
    method: req.method,
    headers,
    body: body || undefined,
  });
  const out: Record<string, string> = {};
  r.headers.forEach((v, k) => {
    out[k] = v;
  });
  res.writeHead(r.status, out);
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log(`fake drive on ${PORT}`));
