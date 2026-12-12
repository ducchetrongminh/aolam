// T0 spike (spec 013, ADR 0024): not production code.
// Proves: (1) drive.file + offline gives a refresh token; (2) a server can start a resumable
// session with the browser's Origin; (3) the browser can PUT chunks straight to Google (CORS).
//
// Run:  GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npx tsx scripts/drive-spike.ts
// Then open http://localhost:8787/ in a browser. Google console: add redirect URI
// http://localhost:8787/callback to the OAuth client. Token is kept in ./.drive-spike.json (ignored).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const ID = process.env.GOOGLE_CLIENT_ID;
const SECRET = process.env.GOOGLE_CLIENT_SECRET;
if (!ID || !SECRET) throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");
const PORT = Number(process.env.PORT ?? 8787);
const BASE = `http://localhost:${PORT}`;
const TOKEN_FILE = ".drive-spike.json";
const CHUNK = 32 * 256 * 1024; // 8 MiB, multiple of 256 KiB

const refreshToken = (): string | undefined =>
  existsSync(TOKEN_FILE) ? JSON.parse(readFileSync(TOKEN_FILE, "utf8")).refresh_token : undefined;

async function tokenCall(params: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: ID as string,
      client_secret: SECRET as string,
      ...params,
    }),
  });
  const j = (await r.json()) as Record<string, string>;
  if (!r.ok) throw new Error(`token endpoint ${r.status}: ${JSON.stringify(j)}`);
  return j;
}
const accessToken = async () => {
  const rt = refreshToken();
  if (!rt) throw new Error("no refresh token yet: open /connect");
  return (await tokenCall({ grant_type: "refresh_token", refresh_token: rt }))
    .access_token as string;
};

const PAGE = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width">
<title>Drive spike</title><body style="font:16px sans-serif;max-width:40em;margin:2em auto;padding:0 1em">
<h1>Drive spike (T0)</h1>
<p><a href="/connect">1. Connect Google (drive.file, offline)</a> &middot; status: <b id=st>…</b></p>
<p>2. Upload size MB: <input id=mb type=number value=20 min=1 style="width:5em"> <button id=go>Upload random file</button></p>
<pre id=log style="background:#eee;padding:1em;white-space:pre-wrap"></pre>
<script>
const log = (s) => { document.getElementById('log').textContent += s + '\\n'; };
fetch('/status').then(r => r.json()).then(j => { document.getElementById('st').textContent = j.connected ? 'connected' : 'not connected'; });
document.getElementById('go').onclick = async () => {
  try {
    const size = Number(document.getElementById('mb').value) * 1024 * 1024;
    const data = new Uint8Array(size); for (let i = 0; i < size; i += 65536) crypto.getRandomValues(data.subarray(i, Math.min(i + 65536, size)));
    const name = 'spike-' + Date.now() + '.bin';
    const start = await (await fetch('/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, size }) })).json();
    if (!start.sessionUrl) throw new Error('start failed: ' + JSON.stringify(start));
    log('session started (Origin sent by server: ' + start.origin + ')');
    const CH = ${CHUNK}; let off = 0, driveId, t0 = performance.now();
    while (off < size) {
      const end = Math.min(off + CH, size);
      const res = await fetch(start.sessionUrl, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + off + '-' + (end - 1) + '/' + size }, body: data.subarray(off, end) });
      log('chunk ' + off + '-' + (end - 1) + ' -> HTTP ' + res.status);
      if (res.status === 200 || res.status === 201) { driveId = (await res.json()).id; off = end; }
      else if (res.status === 308) off = end;
      else throw new Error('unexpected ' + res.status + ' ' + await res.text());
    }
    log('uploaded in ' + Math.round(performance.now() - t0) + ' ms, drive id ' + driveId);
    // resume check: ask a fresh session about its state is skipped; verify on the server
    log('verify: ' + JSON.stringify(await (await fetch('/verify?id=' + driveId + '&size=' + size)).json()));
    log('RESULT: CORS PUT OK');
  } catch (e) { log('RESULT: FAIL ' + e.message + ' (a TypeError "Failed to fetch" = CORS blocked)'); }
};
</script>`;

const json = (res: import("node:http").ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", BASE);
  try {
    if (url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return void res.end(PAGE);
    }
    if (url.pathname === "/status") return json(res, 200, { connected: !!refreshToken() });
    if (url.pathname === "/connect") {
      const q = new URLSearchParams({
        client_id: ID,
        redirect_uri: `${BASE}/callback`,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/drive.file openid email",
        access_type: "offline",
        prompt: "consent",
      });
      res.writeHead(302, { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}` });
      return void res.end();
    }
    if (url.pathname === "/callback") {
      const t = await tokenCall({
        grant_type: "authorization_code",
        code: url.searchParams.get("code") ?? "",
        redirect_uri: `${BASE}/callback`,
      });
      console.log("scope granted:", t.scope, "| refresh token:", t.refresh_token ? "YES" : "NO");
      if (!t.refresh_token) throw new Error("no refresh_token in response");
      writeFileSync(
        TOKEN_FILE,
        JSON.stringify({ refresh_token: t.refresh_token, scope: t.scope }),
        { mode: 0o600 },
      );
      res.writeHead(302, { location: "/" });
      return void res.end();
    }
    if (url.pathname === "/start") {
      const body = JSON.parse(
        await new Promise<string>((ok) => {
          let s = "";
          req.on("data", (d) => (s += d));
          req.on("end", () => ok(s));
        }),
      );
      const origin = req.headers.origin ?? BASE;
      const r = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${await accessToken()}`,
            "content-type": "application/json; charset=UTF-8",
            "x-upload-content-type": "application/octet-stream",
            "x-upload-content-length": String(body.size),
            origin, // the browser's Origin, so Google allows its later PUTs
          },
          body: JSON.stringify({ name: body.name }),
        },
      );
      const sessionUrl = r.headers.get("location");
      console.log("start ->", r.status, sessionUrl ? "session url ok" : await r.text());
      return json(res, r.ok ? 200 : 502, { sessionUrl, origin });
    }
    if (url.pathname === "/verify") {
      const r = await fetch(
        `https://www.googleapis.com/drive/v3/files/${url.searchParams.get("id")}?fields=id,name,size,parents,trashed`,
        {
          headers: { authorization: `Bearer ${await accessToken()}` },
        },
      );
      return json(res, 200, await r.json());
    }
    res.writeHead(404).end();
  } catch (e) {
    console.error(e);
    json(res, 500, { error: String(e) });
  }
}).listen(PORT, () => console.log(`Spike on ${BASE}  (add ${BASE}/callback as redirect URI)`));
