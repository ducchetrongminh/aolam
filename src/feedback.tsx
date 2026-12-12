import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { type AppEnv, requireLogin, safeNext } from "./auth";
import { withDb, withUnit } from "./db/client";
import { account, member } from "./db/schema";
import { cleanDebug } from "./feedback-debug";
import { parseId } from "./ids";
import { banner, btnPrimary, Layout, notice, PageTitle } from "./layout";

// Spec 008, ADR 0018. The app role cannot read `feedback`; it writes through feedback_submit().
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 400_000; // after the phone shrinks it
export const MAX_TOTAL_BYTES = 1_200_000;
export const MAX_BODY = 4000;
const MAX_REQUEST_BYTES = 1_500_000; // images + text + debug + multipart overhead

type Kind = "gop_y" | "bao_loi";
const KINDS: Record<
  Kind,
  { label: string; hint: string; field: string; hintField: string; send: string }
> = {
  gop_y: {
    label: "Góp ý",
    hint: "Điều muốn thay đổi hoặc thêm",
    field: "Nội dung",
    hintField: "Viết ngắn gọn, tối đa 4000 ký tự.",
    send: "Gửi góp ý",
  },
  bao_loi: {
    label: "Báo lỗi",
    hint: "Có gì đó không chạy đúng",
    field: "Mô tả lỗi",
    hintField: "Bạn đã bấm gì, mong thấy gì và thực tế thấy gì.",
    send: "Gửi báo lỗi",
  },
};

type Problem = { id: "noi-dung" | "hinh"; text: string; summary: string };

/** The page the person came from: a local path, query string and fragment dropped. */
export function cleanTu(v: unknown): string {
  const p = safeNext(typeof v === "string" ? v : undefined);
  return p.split(/[?#]/)[0] || "/";
}
const tuFromReferer = (ref: string | undefined) => {
  try {
    return ref ? cleanTu(new URL(ref).pathname) : "/";
  } catch {
    return "/";
  }
};

const JPEG = [0xff, 0xd8, 0xff];
const isJpeg = (b: Uint8Array) => JPEG.every((x, i) => b[i] === x);
const isOtherImage = (b: Uint8Array) =>
  (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) || // PNG
  (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) || // WebP (RIFF)
  (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46); // GIF

/** The unit named by `tu` (`/don-vi/<id>/…`) when the person is an active Huynh trưởng of it. */
async function unitOf(db: Parameters<Parameters<typeof withDb>[1]>[0], email: string, tu: string) {
  const id = parseId(/^\/don-vi\/([^/]+)(?:\/|$)/.exec(tu)?.[1]);
  if (!id) return null;
  return withUnit(db, id, async (tx) => {
    const me = (
      await tx
        .select({ id: member.id })
        .from(account)
        .innerJoin(member, and(eq(member.unitId, account.unitId), eq(member.id, account.memberId)))
        .where(
          and(
            eq(account.email, email),
            eq(member.status, "active"),
            eq(member.kind, "huynh_truong"),
          ),
        )
    )[0];
    const name = (await tx.execute(sql`select name from unit`)).rows[0]?.name;
    return me && typeof name === "string" ? { unitId: id, leaderId: me.id, name } : null;
  });
}

function FormPage(p: {
  tu: string;
  unitName?: string;
  kind: Kind;
  body: string;
  problems: Problem[];
  lostImages?: boolean;
}) {
  const bad = (id: Problem["id"]) => p.problems.find((x) => x.id === id);
  const k = KINDS[p.kind];
  return (
    <Layout title="Góp ý / Báo lỗi" loggedIn>
      <div class="mx-auto max-w-xl">
        <PageTitle eyebrow={p.unitName}>Góp ý / Báo lỗi</PageTitle>
        {p.problems.length === 0 && (
          <p class="mt-2 text-stone-700">Cho người vận hành biết chỗ khó dùng hoặc chỗ bị lỗi.</p>
        )}
        {p.problems.length > 0 && (
          <div
            role="alert"
            class="mt-6 rounded-2xl border border-red-300 bg-red-50 p-4 text-base text-stone-900"
          >
            <p class="font-semibold">Chưa gửi được</p>
            <p>Sửa {p.problems.length} chỗ dưới đây rồi gửi lại.</p>
            <ul class="mt-2 list-disc pl-5">
              {p.problems.map((x) => (
                <li>
                  <a
                    class="inline-flex min-h-12 items-center text-blue-800 underline"
                    href={`#${x.id}`}
                  >
                    {x.summary}
                  </a>
                </li>
              ))}
            </ul>
            {p.lostImages && (
              <p class="mt-2">Hình chưa được giữ lại, hãy chọn lại hình sau khi sửa.</p>
            )}
          </div>
        )}
        <form method="post" action="/gop-y" enctype="multipart/form-data" id="feedback-form">
          <input type="hidden" name="tu" value={p.tu} />
          <input type="hidden" name="debug" value="" id="debug" />
          <fieldset class="mt-6">
            <legend class="font-semibold">Loại</legend>
            <div class="mt-2 grid gap-2 sm:grid-cols-2">
              {(Object.keys(KINDS) as Kind[]).map((key) => (
                <label class="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-stone-300 px-4 py-2 has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50">
                  <input
                    type="radio"
                    name="kind"
                    value={key}
                    checked={p.kind === key}
                    class="size-5 accent-brand-700"
                  />
                  <span>
                    <span class="block font-semibold">{KINDS[key].label}</span>
                    <span class="block text-sm text-stone-500">{KINDS[key].hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div class="mt-6" id="noi-dung">
            <label for="body" class="block font-semibold" id="body-label">
              <span id="body-field">{k.field}</span>
              <span id="body-hint" class="block text-sm font-normal text-stone-500">
                {k.hintField}
              </span>
            </label>
            <textarea
              id="body"
              name="body"
              maxlength={MAX_BODY}
              aria-invalid={bad("noi-dung") ? "true" : undefined}
              aria-describedby={bad("noi-dung") ? "body-error" : undefined}
              class={`mt-1 block min-h-40 w-full rounded-xl border px-4 py-3 text-base ${
                bad("noi-dung") ? "border-red-700" : "border-stone-300"
              }`}
            >
              {p.body}
            </textarea>
            <span id="body-count" class="block text-right text-sm text-stone-500" />
            {bad("noi-dung") && (
              <span id="body-error" class="mt-1 block text-base text-red-700">
                ⚠ {bad("noi-dung")?.text}
              </span>
            )}
          </div>

          <div class="mt-6" id="hinh">
            <p class="font-semibold">
              Hình đính kèm (không bắt buộc)
              <span class="block text-sm font-normal text-stone-500">
                Tối đa 3 hình, mỗi hình tối đa 10 MB. Ứng dụng tự thu nhỏ hình trước khi gửi.
              </span>
            </p>
            <ul id="thumbs" class="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2" />
            <label
              id="add-image"
              hidden
              class="mt-2 flex min-h-14 w-full cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-stone-300 font-semibold text-brand-700"
            >
              <span id="add-label">+ Thêm hình</span>
              <input
                type="file"
                id="images"
                name="hinh"
                accept="image/*"
                multiple
                class="sr-only"
              />
            </label>
            <noscript>
              <p class="mt-2 text-sm text-stone-500">Cần bật JavaScript để đính kèm hình.</p>
            </noscript>
            <span id="image-error" role="alert" class="mt-1 block text-base text-red-700" />
            {p.problems
              .filter((x) => x.id === "hinh")
              .map((x) => (
                <span class="mt-1 block text-base text-red-700">⚠ {x.text}</span>
              ))}
          </div>

          <div class={`mt-6 ${notice} text-base`}>
            <p class="font-semibold">Hình có thể chứa dữ liệu cá nhân</p>
            <p>Đừng đính kèm hình có tên, mặt trẻ em nếu không cần.</p>
          </div>

          <div id="debug-box" hidden class="mt-6">
            <p class="rounded-2xl border border-brand-100 bg-brand-50 p-4 text-base text-stone-800">
              Báo lỗi sẽ gửi kèm thông tin kỹ thuật bên dưới để dễ tìm lỗi. Không có nội dung bạn đã
              nhập, tên hay dữ liệu Đoàn sinh.
            </p>
            <details class="mt-4 rounded-xl border border-stone-200 px-4">
              <summary class="flex min-h-14 cursor-pointer items-center font-semibold">
                Thông tin kèm theo
              </summary>
              <pre
                id="debug-view"
                class="mb-4 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-stone-50 p-3 text-xs"
              />
            </details>
          </div>

          <div class="mt-8 flex flex-wrap items-center gap-3">
            <button type="submit" id="send" class={`${btnPrimary} flex-1 sm:flex-none`}>
              {k.send}
            </button>
            <a
              href={p.tu}
              class="inline-flex min-h-12 items-center justify-center px-3 font-semibold text-brand-700 underline"
            >
              Hủy
            </a>
          </div>
        </form>
      </div>
      <script type="module" src="/feedback.js" />
    </Layout>
  );
}

export const feedback = new Hono<AppEnv>();
feedback.use("/gop-y", requireLogin);

feedback.get("/gop-y", async (c) => {
  const tu = c.req.query("tu")
    ? cleanTu(c.req.query("tu"))
    : tuFromReferer(c.req.header("referer"));
  const email = c.var.email as string;
  const u = await withDb(c.var.env.DATABASE_URL, (db) => unitOf(db, email, tu));
  return c.html(<FormPage tu={tu} unitName={u?.name} kind="gop_y" body="" problems={[]} />);
});

const sizeError = (n: number) => `${(n / 1e6).toFixed(1).replace(".", ",")} MB`;

feedback.post("/gop-y", async (c) => {
  const email = c.var.email as string;
  const problems: Problem[] = [];
  const again = async (
    tu: string,
    kind: Kind,
    body: string,
    lost: boolean,
    status: 422 | 413 = 422,
  ) => {
    const u = await withDb(c.var.env.DATABASE_URL, (db) => unitOf(db, email, tu));
    return c.html(
      <FormPage
        tu={tu}
        unitName={u?.name}
        kind={kind}
        body={body}
        problems={problems}
        lostImages={lost}
      />,
      status,
    );
  };

  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_REQUEST_BYTES) {
    problems.push({
      id: "hinh",
      text: `Hình quá lớn (${sizeError(declared)}). Chọn ít hình hơn hoặc hình nhỏ hơn.`,
      summary: "Hình: chọn ít hình hơn hoặc hình nhỏ hơn",
    });
    return again(tuFromReferer(c.req.header("referer")), "gop_y", "", true, 413);
  }

  const form = await c.req.parseBody({ all: true });
  const tu = cleanTu(form.tu);
  const kind: Kind = form.kind === "bao_loi" ? "bao_loi" : "gop_y";
  const body = (typeof form.body === "string" ? form.body : "").replace(/\r\n/g, "\n").trim();
  const raw = ([] as unknown[]).concat(form.hinh ?? []);
  const files = raw.filter((f): f is File => f instanceof File && f.size > 0);

  if (body.length > MAX_BODY)
    problems.push({
      id: "noi-dung",
      text: `Nội dung dài quá ${MAX_BODY} ký tự. Rút gọn lại.`,
      summary: "Nội dung: rút gọn xuống 4000 ký tự",
    });
  if (!body && files.length === 0)
    problems.push({
      id: "noi-dung",
      text: "Nhập nội dung hoặc đính kèm hình.",
      summary: "Nội dung: nhập nội dung hoặc đính kèm hình",
    });
  if (files.length > MAX_IMAGES)
    problems.push({
      id: "hinh",
      text: `Chỉ gửi tối đa ${MAX_IMAGES} hình. Bỏ bớt hình.`,
      summary: `Hình: bỏ bớt, chỉ gửi tối đa ${MAX_IMAGES} hình`,
    });

  const images: Uint8Array[] = [];
  if (files.length <= MAX_IMAGES) {
    let total = 0;
    for (const f of files) {
      const b = new Uint8Array(await f.arrayBuffer());
      const name = f.name.slice(0, 60) || "hình";
      if (isJpeg(b)) {
        if (b.length > MAX_IMAGE_BYTES)
          problems.push({
            id: "hinh",
            text: `Hình ${name} vẫn quá lớn sau khi thu nhỏ. Chọn hình khác.`,
            summary: `Hình ${name}: chọn hình nhỏ hơn`,
          });
        else {
          images.push(b);
          total += b.length;
        }
      } else if (isOtherImage(b))
        problems.push({
          id: "hinh",
          text: `Hình ${name} chưa được thu nhỏ. Bỏ hình hoặc thử lại.`,
          summary: `Hình ${name}: bỏ hình hoặc thử lại`,
        });
      else
        problems.push({
          id: "hinh",
          text: `Tệp ${name} không phải hình. Chọn hình JPG, PNG hoặc WebP.`,
          summary: `Tệp ${name}: chọn hình JPG, PNG hoặc WebP`,
        });
    }
    if (total > MAX_TOTAL_BYTES)
      problems.push({
        id: "hinh",
        text: "Các hình quá lớn. Bỏ bớt hình.",
        summary: "Hình: bỏ bớt hình",
      });
  }
  if (problems.length > 0) return again(tu, kind, body, files.length > 0);

  const debug = kind === "bao_loi" ? cleanDebug(form.debug) : null;
  if (debug && c.var.tokenHash) debug.phien = c.var.tokenHash.slice(0, 12);
  await withDb(c.var.env.DATABASE_URL, async (db) => {
    const u = await unitOf(db, email, tu);
    await db.execute(
      sql`select feedback_submit(${u?.unitId ?? null}::integer, ${u?.leaderId ?? null}::integer, ${kind}, ${body}, ${debug ? JSON.stringify(debug) : null}::jsonb, ${sql.param(images.map((b) => Buffer.from(b)))}::bytea[])`,
    );
  });
  setCookie(c, "da-gui", "1", {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    maxAge: 120,
  });
  return c.redirect(tu, 303);
});

/** One-time banner on the page the person returns to after sending (spec 008: "Đã gửi, cảm ơn"). */
export const sentBanner = createMiddleware<AppEnv>(async (c, next) => {
  const sent = getCookie(c, "da-gui") === "1";
  await next();
  if (!sent || c.res.status !== 200 || !c.res.headers.get("content-type")?.startsWith("text/html"))
    return;
  const html = await c.res.text();
  const headers = new Headers(c.res.headers);
  headers.delete("content-length");
  const note = (
    <p role="status" class={banner}>
      Đã gửi, cảm ơn.
    </p>
  ).toString();
  c.res = new Response(html.replace("</h1>", `</h1>${note}`), { status: 200, headers });
  deleteCookie(c, "da-gui", { path: "/" });
});
