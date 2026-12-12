// The screens of /oauth/authorize (spec 016 T2, mock approved by the PO 2026-12-12): unit picker,
// consent, and the two refusals. Sign-in is the normal Google login (ADR 0008).

import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { raw } from "hono/html";
import { AI_GROUPS, scopeFromForm } from "./ai-groups";
import {
  type AuthorizeRequest,
  grantCode,
  leaderOf,
  leaderUnits,
  loadAuthorizeRequest,
  resourceOf,
} from "./ai-oauth";
import { type AppEnv, newToken, requireLogin } from "./auth";
import { withDb } from "./db/client";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, card, Layout, notice, PageTitle } from "./layout";

const PARAMS = [
  "response_type",
  "client_id",
  "redirect_uri",
  "code_challenge",
  "code_challenge_method",
  "state",
  "resource",
] as const;
const CSRF_COOKIE = "ai_consent";

const Hidden = (p: { req: Record<string, string | undefined> }) => (
  <>
    {PARAMS.filter((k) => p.req[k] !== undefined).map((k) => (
      <input type="hidden" name={k} value={p.req[k]} />
    ))}
  </>
);

const Refused = (p: { title: string; children: string; kind?: string }) => (
  <Layout title={p.title} loggedIn>
    <PageTitle>{p.title}</PageTitle>
    <div class={`${notice} mt-5`} role="alert">
      <b>{p.kind ?? "Lỗi"}:</b> {p.children}
    </div>
    <div class="mt-6 flex flex-col gap-3 md:flex-row">
      <a href="/" class={btnPrimary}>
        Về trang chính
      </a>
    </div>
  </Layout>
);

const Picker = (p: {
  clientName: string;
  units: { unitId: number; unitName: string }[];
  raw: Record<string, string | undefined>;
}) => (
  <Layout title="Chọn đơn vị" loggedIn>
    <PageTitle>Kết nối {p.clientName} với đơn vị nào?</PageTitle>
    <p class="mt-3 text-stone-700">
      Bạn là Huynh trưởng ở {p.units.length} đơn vị. Chọn đơn vị để {p.clientName} làm việc. Mỗi kết
      nối chỉ dùng cho một đơn vị.
    </p>
    <form method="get" action="/oauth/authorize" class="mt-5 space-y-3">
      <Hidden req={p.raw} />
      {p.units.map((u, i) => (
        <label class={`${card} flex min-h-12 items-start gap-3`}>
          <input
            type="radio"
            name="unit"
            value={String(u.unitId)}
            checked={i === 0}
            class="mt-1 h-5 w-5"
          />
          <b>{u.unitName}</b>
        </label>
      ))}
      <div class="flex flex-col gap-3 pt-2 md:flex-row">
        <button type="submit" class={btnPrimary}>
          Tiếp tục
        </button>
      </div>
    </form>
    <Decline raw={p.raw} />
  </Layout>
);

const Decline = (p: { raw: Record<string, string | undefined> }) => (
  <form method="post" action="/oauth/authorize" class="mt-3">
    <Hidden req={p.raw} />
    <input type="hidden" name="decision" value="deny" />
    <button type="submit" class={`${btnSecondary} w-full md:w-auto`}>
      Không đồng ý
    </button>
  </form>
);

// With JavaScript the button stays off until a group is on; the server refuses an empty choice too.
const GATE = `(function(){var f=document.getElementById('consent-form'),b=document.getElementById('allow'),h=document.getElementById('none-hint');function u(){var on=f.querySelectorAll('input[type=radio]:checked:not([value=off])').length>0;b.disabled=!on;h.classList.toggle('hidden',on);}f.addEventListener('change',u);u();})();`;

const Consent = (p: {
  clientName: string;
  host: string;
  unitName: string;
  unitId: number;
  grantor: string;
  csrf: string;
  raw: Record<string, string | undefined>;
}) => (
  <Layout title="Kết nối AI" loggedIn>
    <PageTitle>
      Cho phép {p.clientName} làm việc trong {p.unitName}?
    </PageTitle>
    <p class="mt-3 text-stone-700">
      {p.clientName} sẽ làm việc thay mặt bạn (<b>{p.grantor}</b>, Huynh trưởng), chỉ trong đơn vị
      này, và không bao giờ hơn quyền của bạn trên web.
    </p>
    <form method="post" action="/oauth/authorize" id="consent-form">
      <Hidden req={p.raw} />
      <input type="hidden" name="unit" value={String(p.unitId)} />
      <input type="hidden" name="csrf" value={p.csrf} />
      <fieldset class={`${card} mt-5`}>
        <legend class="sr-only">Chọn việc {p.clientName} được làm</legend>
        <h2 class="font-bold">Chọn việc {p.clientName} được làm</h2>
        <p class="mt-1 text-base text-stone-600">
          Mặc định tắt hết. Mỗi nhóm: tắt, chỉ đọc, hoặc đọc và ghi (ghi luôn xem trước rồi mới
          lưu).
        </p>
        {AI_GROUPS.map((g) => (
          <div class="flex flex-col gap-2 border-t border-stone-200 py-3 first-of-type:border-t-0 md:flex-row md:items-center md:justify-between md:gap-6">
            <div>
              <b>{g.label}</b>
              <div class="text-base text-stone-600">{g.text}</div>
            </div>
            <div
              class="flex overflow-hidden rounded-xl border border-stone-300 md:w-[22rem] md:flex-none"
              role="radiogroup"
              aria-label={g.label}
            >
              {(["off", "read", "write"] as const).map((v) => (
                <label class="relative flex min-h-12 flex-1 cursor-pointer items-center justify-center border-l border-stone-300 px-1 text-base first:border-l-0 has-[:checked]:bg-brand-700 has-[:checked]:font-bold has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                  <input
                    type="radio"
                    name={`g_${g.key}`}
                    value={v}
                    checked={v === "off"}
                    class="sr-only"
                  />
                  {v === "off" ? "Tắt" : v === "read" ? "Chỉ đọc" : "Đọc và ghi"}
                </label>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      <div class={`${notice} mt-5`} role="note">
        <b>Số điện thoại, địa chỉ, ghi chú riêng:</b> {p.clientName} chỉ ghi được khi bạn nhờ nhập
        hoặc sửa, không đọc được.
      </div>
      <div class={`${notice} mt-3`} role="note">
        <b>Lưu ý:</b> dữ liệu {p.clientName} đọc (tên, điểm danh, hoạt động của các em) sẽ đến công
        ty cung cấp {p.clientName}.
      </div>
      <dl class="mt-5 space-y-1 text-base text-stone-700">
        <div>
          <dt class="inline font-semibold">Kết nối kéo dài: </dt>
          <dd class="inline">
            tối đa 90 ngày, hết hạn nếu 30 ngày không dùng. Bạn thu hồi được bất cứ lúc nào ở mục
            "Kết nối AI".
          </dd>
        </div>
        <div>
          <dt class="inline font-semibold">Không bao giờ: </dt>
          <dd class="inline">xóa, đổi chức vụ, duyệt người vào, đổi kết nối, xuất dữ liệu.</dd>
        </div>
        <div>
          <dt class="inline font-semibold">Quay lại về: </dt>
          <dd class="inline">{p.host}</dd>
        </div>
      </dl>
      <p id="none-hint" class="mt-4 hidden text-base font-semibold text-stone-700" role="status">
        Bật ít nhất một nhóm để {p.clientName} làm được việc.
      </p>
      <div class="mt-6 flex flex-col gap-3 md:flex-row">
        <button
          type="submit"
          name="decision"
          value="allow"
          id="allow"
          class={`${btnPrimary} disabled:cursor-not-allowed disabled:opacity-50`}
        >
          Đồng ý kết nối
        </button>
        <button type="submit" name="decision" value="deny" class={btnSecondary} formnovalidate>
          Không đồng ý
        </button>
      </div>
    </form>
    <script>{raw(GATE)}</script>
  </Layout>
);

export const aiConsent = new Hono<AppEnv>();

// A consent page must never be framed (clickjacking) or kept (it holds a one-time value).
aiConsent.use("/oauth/authorize", async (c, next) => {
  await next();
  c.header("Content-Security-Policy", "frame-ancestors 'none'");
  c.header("X-Frame-Options", "DENY");
  c.header("Cache-Control", "no-store");
});

const redirectBack = (uri: string, params: Record<string, string | undefined>) => {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
};
const pick = (src: Record<string, unknown>) =>
  Object.fromEntries(
    PARAMS.map((k) => [k, typeof src[k] === "string" ? (src[k] as string) : undefined]),
  ) as Record<string, string | undefined>;

async function check(
  c: Parameters<typeof resourceOf>[0] & { var: AppEnv["Variables"] },
  raw: Record<string, string | undefined>,
) {
  return withDb(c.var.env.DATABASE_URL, (db) => loadAuthorizeRequest(db, raw, resourceOf(c)));
}

aiConsent.get("/oauth/authorize", requireLogin, async (c) => {
  const raw = pick(c.req.query());
  const r = await check(c, raw);
  if (!r.ok && r.kind === "fatal")
    return c.html(
      <Refused title="Yêu cầu kết nối không hợp lệ">
        Ứng dụng AI gửi địa chỉ chưa đăng ký. Chưa có gì được cấp. Hãy thử thêm lại kết nối trong
        ứng dụng AI.
      </Refused>,
      400,
    );
  if (!r.ok)
    return c.redirect(redirectBack(r.redirectUri, { error: r.error, state: r.state }), 302);
  const { email, tokenHash } = c.var;
  const units = await withDb(c.var.env.DATABASE_URL, (db) =>
    leaderUnits(db, tokenHash as string, email as string),
  );
  if (units.length === 0)
    return c.html(
      <Refused title="Chưa kết nối được" kind="Cảnh báo">
        Chỉ Huynh trưởng đang sinh hoạt mới kết nối được AI. Bạn chưa là Huynh trưởng ở đơn vị nào.
        Nhờ Thường vụ của đơn vị thêm bạn vào đơn vị trước.
      </Refused>,
      403,
    );
  const chosen = parseId(c.req.query("unit"));
  const unit = units.length === 1 ? units[0] : units.find((u) => u.unitId === chosen);
  if (!unit) return c.html(<Picker clientName={r.req.clientName} units={units} raw={raw} />);
  const grantor = await withDb(c.var.env.DATABASE_URL, (db) =>
    leaderOf(db, unit.unitId, email as string),
  );
  if (!grantor) return c.redirect("/", 302);
  const csrf = newToken();
  setCookie(c, CSRF_COOKIE, csrf, {
    path: "/oauth/authorize",
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
    maxAge: 600,
  });
  return c.html(
    <Consent
      clientName={r.req.clientName}
      host={new URL(r.req.redirect_uri).host}
      unitName={unit.unitName}
      unitId={unit.unitId}
      grantor={grantor.fullName}
      csrf={csrf}
      raw={raw}
    />,
  );
});

aiConsent.post("/oauth/authorize", requireLogin, async (c) => {
  // Same-origin form posts only (a cross-site page cannot make the manager consent).
  const origin = c.req.header("origin");
  if (!origin || origin !== new URL(c.req.url).origin) return c.text("Forbidden", 403);
  const form = await c.req.parseBody();
  const raw = pick(form);
  const r = await check(c, raw);
  if (!r.ok && r.kind === "fatal") return c.text("Bad request", 400);
  if (!r.ok)
    return c.redirect(redirectBack(r.redirectUri, { error: r.error, state: r.state }), 303);
  const deny = () =>
    c.redirect(
      redirectBack(r.req.redirect_uri, { error: "access_denied", state: r.req.state }),
      303,
    );
  if (form.decision !== "allow") return deny();
  const csrf = getCookie(c, CSRF_COOKIE);
  const unitId = parseId(form.unit);
  if (!csrf || form.csrf !== csrf || !unitId) return c.text("Forbidden", 403);
  setCookie(c, CSRF_COOKIE, "", { path: "/oauth/authorize", maxAge: 0 });
  const scope = scopeFromForm(form);
  // No group on = nothing for the AI to do: the page blocks the button, the server refuses too.
  if (Object.keys(scope).length === 0)
    return c.html(
      <Refused title="Chưa chọn việc nào" kind="Cảnh báo">
        Chưa bật nhóm nào nên chưa có gì được cấp. Hãy thử thêm lại kết nối trong ứng dụng AI và bật
        ít nhất một nhóm.
      </Refused>,
      400,
    );
  const code = await withDb(c.var.env.DATABASE_URL, (db) =>
    grantCode(db, c.var.email as string, unitId, r.req as AuthorizeRequest, resourceOf(c), scope),
  );
  if (!code)
    return c.html(
      <Refused title="Chưa kết nối được" kind="Cảnh báo">
        Bạn không còn là Huynh trưởng của đơn vị này. Chưa có gì được cấp.
      </Refused>,
      403,
    );
  return c.redirect(redirectBack(r.req.redirect_uri, { code, state: r.req.state }), 303);
});
