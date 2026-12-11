// What a bug report may carry (spec 008). The browser collects it; the server does not trust it:
// only these keys, only these shapes, every string cut. No request bodies, headers, cookies,
// query strings or field contents are ever part of it.

export const DEBUG_MAX_BYTES = 8192;
const MAX_REQUESTS = 5;

const str = (v: unknown, max: number): string | undefined =>
  typeof v === "string" && v.length > 0 ? v.slice(0, max) : undefined;
const int = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined;
const obj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

/** A path or URL without host, query string or fragment: `https://x/a.js?v=1#z` becomes `/a.js`. */
export function bare(v: unknown, max = 200): string | undefined {
  const s = str(v, 2000);
  if (!s) return undefined;
  let p = s;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(p)) {
    try {
      p = new URL(p).pathname;
    } catch {
      return undefined;
    }
  }
  return p.split(/[?#]/)[0]?.slice(0, max) || undefined;
}

/** A stack: URLs lose their host and query string, the whole is cut. */
export function bareStack(v: unknown, max = 1500): string | undefined {
  const s = str(v, 6000);
  if (!s) return undefined;
  return s
    .replace(/https?:\/\/[^\s/)]+/gi, "")
    .replace(/\?[^\s):]*/g, "")
    .slice(0, max);
}

function lastError(v: unknown) {
  const e = obj(v);
  if (!e) return undefined;
  const out = {
    ten: str(e.ten, 60),
    thong_bao: str(e.thong_bao, 300),
    tep: bare(e.tep),
    dong: int(e.dong, 0, 10_000_000),
    cot: int(e.cot, 0, 10_000_000),
    stack: bareStack(e.stack),
  };
  return Object.values(out).some((x) => x !== undefined) ? out : undefined;
}

function requests(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v.slice(-MAX_REQUESTS).flatMap((r) => {
    const o = obj(r);
    const duong_dan = bare(o?.duong_dan);
    if (!o || !duong_dan) return [];
    return [{ duong_dan, ma: int(o.ma, 0, 599) ?? 0, ms: int(o.ms, 0, 600_000) ?? 0 }];
  });
}

/** The JSON text the form sent, cleaned; null if it is missing, too big or not an object. */
export function cleanDebug(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > DEBUG_MAX_BYTES) return null;
  let j: unknown;
  try {
    j = JSON.parse(raw);
  } catch {
    return null;
  }
  const o = obj(j);
  if (!o) return null;
  const out: Record<string, unknown> = {
    trang: bare(o.trang),
    gio: str(o.gio, 40),
    trinh_duyet: str(o.trinh_duyet, 300),
    man_hinh: str(o.man_hinh, 30),
    cua_so: str(o.cua_so, 30),
    ngon_ngu: str(o.ngon_ngu, 20),
    loi_gan_nhat: lastError(o.loi_gan_nhat),
    yeu_cau_gan_day: requests(o.yeu_cau_gan_day),
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}
