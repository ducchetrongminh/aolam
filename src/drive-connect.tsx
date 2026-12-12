import { and, eq, inArray, or } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { type AppEnv, requireLogin } from "./auth";
import { account, driveConnection, driveFolder, member, position, THUONG_VU } from "./db/schema";
import { DriveError, driveFor } from "./drive";
import { encryptToken } from "./drive-crypto";
import type { Env } from "./env";
import * as google from "./google";
import { managersOnly } from "./invite";
import {
  banner,
  btnDanger,
  btnPrimary,
  btnSecondary,
  card,
  Layout,
  lozenge,
  PageTitle,
} from "./layout";
import type { UnitEnv } from "./unit";

// Connect and disconnect the unit's one Google Drive (spec 013, ADR 0023). Status is for every
// Huynh trưởng; connecting and disconnecting are the managers' (`managersOnly`, on the unit guard).
// Google returns to ONE fixed URL (`/drive/callback`, outside the unit guard) which sends the
// browser on to the guarded page of the unit named in the flow cookie, so the manager check and
// the unit's transaction are the usual ones.

type Ctx = Context<UnitEnv>;
const KEY_VERSION = 1;
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}/drive`;
const configured = (e: Env) =>
  !!(e.DRIVE_TOKEN_KEY && e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);
const flowCookie = {
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
  maxAge: 600,
} as const;
const when = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);

const warn = "rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800";
const asLink =
  "inline-flex min-h-12 min-w-12 items-center rounded-xl font-semibold text-brand-700 underline";

export const driveConnect = new Hono<UnitEnv>();
export const driveCallback = new Hono<AppEnv>();

async function connectionOf(c: Ctx) {
  return (await c.var.unit.tx.select().from(driveConnection))[0];
}

/** Names of the unit's managers, to tell the others whom to ask. */
async function managerNames(c: Ctx): Promise<string[]> {
  const rows = await c.var.unit.tx
    .select({ name: member.fullName })
    .from(member)
    .innerJoin(account, and(eq(account.unitId, member.unitId), eq(account.memberId, member.id)))
    .leftJoin(position, and(eq(position.unitId, member.unitId), eq(position.memberId, member.id)))
    .where(
      and(
        eq(member.status, "active"),
        eq(member.kind, "huynh_truong"),
        or(eq(account.isAdmin, true), inArray(position.kind, [...THUONG_VU])),
      ),
    );
  const collator = new Intl.Collator("vi");
  return [...new Set(rows.map((r) => r.name))].sort(collator.compare).slice(0, 3);
}

const Problem = (p: { c: Ctx; title: string; children: string }) => (
  <Layout title="Google Drive" loggedIn>
    <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
    <p class="mt-3 text-lg text-stone-700 md:max-w-xl">{p.children}</p>
    <a href={base(p.c)} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
      Về trang Google Drive
    </a>
  </Layout>
);
const problem = (c: Ctx, status: 400 | 409 | 502 | 503, title: string, text: string) =>
  c.html(
    <Problem c={c} title={title}>
      {text}
    </Problem>,
    status,
  );

const ConnectForm = (p: { c: Ctx; label: string; link?: boolean }) => (
  <form method="post" action={`${base(p.c)}/ket-noi`}>
    <button type="submit" class={p.link ? asLink : `${btnPrimary} w-full md:w-auto`}>
      {p.label}
    </button>
  </form>
);

driveConnect.get("/don-vi/:unit/drive", async (c) => {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  const done = c.req.query("da");
  const names = u.roles.isManager ? [] : await managerNames(c);
  const ask = names.length
    ? `Nhờ người quản lý ${names.join(", ")}`
    : "Nhờ người quản lý của đơn vị";
  const by = conn?.connectedBy
    ? (
        await u.tx
          .select({ name: member.fullName })
          .from(member)
          .where(eq(member.id, conn.connectedBy))
      )[0]?.name
    : undefined;
  return c.html(
    <Layout title="Liên kết Google Drive" loggedIn>
      <PageTitle eyebrow={u.unitName}>Liên kết Google Drive</PageTitle>
      {done === "ket-noi" && (
        <p class={banner} role="status">
          Đã kết nối Drive.
        </p>
      )}
      {done === "ngat" && (
        <p class={banner} role="status">
          Đã ngắt kết nối. File trên Drive được giữ nguyên.
        </p>
      )}
      <div class="mt-5 md:max-w-xl">
        {!configured(c.var.env) ? (
          <div class={warn}>
            <p class="font-bold">⚠ Drive chưa được cấu hình</p>
            <p class="mt-1">Báo cho người vận hành ứng dụng. Chưa kết nối được.</p>
          </div>
        ) : !conn ? (
          u.roles.isManager ? (
            <div class={card}>
              <p class="text-lg font-bold">Chưa kết nối Drive</p>
              <p class="mt-2">
                Kết nối một tài khoản Google chung của đơn vị. Giấy tờ, ảnh và biên bản sẽ nằm trên
                Drive đó, đơn vị tự giữ.
              </p>
              <p class="mt-3 text-stone-600">
                Ứng dụng chỉ thấy file do chính nó tạo, không đọc phần còn lại của Drive.
              </p>
              <div class="mt-5">
                <ConnectForm c={c} label="Kết nối Drive" />
              </div>
            </div>
          ) : (
            <div class={warn}>
              <p class="font-bold">⚠ Đơn vị chưa kết nối Drive</p>
              <p class="mt-1">Chưa tải file lên được. {ask} kết nối.</p>
            </div>
          )
        ) : conn.status === "lost" ? (
          <div class={warn}>
            <p class="font-bold">⚠ Mất kết nối Drive</p>
            {u.roles.isManager ? (
              <>
                <p class="mt-1">
                  Quyền truy cập đã bị thu hồi trên Google. Chưa tải lên được; file cũ sẽ xem lại
                  được sau khi kết nối lại bằng đúng tài khoản {conn.email}.
                </p>
                <div class="mt-3">
                  <ConnectForm c={c} label="Kết nối lại" link />
                </div>
                <div class="mt-1">
                  <a href={`${base(c)}/ngat`} class={asLink}>
                    Ngắt kết nối
                  </a>
                </div>
              </>
            ) : (
              <p class="mt-1">
                {ask} kết nối lại. Trong lúc đó chưa tải lên và chưa xem file được.
              </p>
            )}
          </div>
        ) : (
          <div class={card}>
            <p>
              <span class={lozenge}>Đã kết nối</span>
            </p>
            <dl class="mt-4 space-y-2">
              <div>
                <dt class="text-sm text-stone-500">Tài khoản</dt>
                <dd class="font-semibold">{conn.email}</dd>
              </div>
              <div>
                <dt class="text-sm text-stone-500">Kết nối ngày</dt>
                <dd>
                  {when(conn.connectedAt)}
                  {by ? ` bởi ${by}` : ""}
                </dd>
              </div>
              <div>
                <dt class="text-sm text-stone-500">Thư mục gốc</dt>
                <dd>Aolam / {u.unitName}</dd>
              </div>
            </dl>
            {u.roles.isManager && (
              <div class="mt-5">
                <a href={`${base(c)}/ngat`} class={`${btnSecondary} w-full md:w-auto`}>
                  Ngắt kết nối
                </a>
              </div>
            )}
          </div>
        )}
      </div>
      <a href={`/don-vi/${u.unitId}`} class={`${btnSecondary} mt-8 w-full md:w-auto`}>
        Về trang đơn vị
      </a>
    </Layout>,
  );
});

// Step 1: the manager presses "Kết nối Drive" (or "Kết nối lại").
driveConnect.post("/don-vi/:unit/drive/ket-noi", managersOnly, async (c) => {
  if (!configured(c.var.env))
    return problem(c, 503, "Drive chưa được cấu hình", "Báo cho người vận hành ứng dụng.");
  const conn = await connectionOf(c);
  if (conn?.status === "ok")
    return problem(
      c,
      409,
      "Đơn vị đã kết nối Drive",
      `Đơn vị đã có kết nối Drive (${conn.email}). Ngắt kết nối cũ trước khi kết nối tài khoản khác.`,
    );
  const flow = google.newFlow();
  let to: string;
  try {
    to = await google.driveAuthorizationUrl(
      c.var.env,
      new URL("/drive/callback", c.req.url).href,
      flow,
    );
  } catch {
    return problem(c, 503, "Chưa kết nối được", "Google chưa sẵn sàng. Vui lòng thử lại sau.");
  }
  setCookie(c, "drive_flow", JSON.stringify({ ...flow, unit: c.var.unit.unitId }), flowCookie);
  return c.redirect(to, 303);
});

// Step 2: Google's one fixed return URL; only forwards to the unit's guarded page.
driveCallback.get("/drive/callback", requireLogin, (c) => {
  let unit: unknown;
  try {
    unit = JSON.parse(getCookie(c, "drive_flow") ?? "").unit;
  } catch {
    unit = undefined;
  }
  if (typeof unit !== "number" || !Number.isInteger(unit))
    return c.html(
      <Layout title="Google Drive" loggedIn>
        <PageTitle>Chưa kết nối được Drive</PageTitle>
        <p class="mt-3 text-lg text-stone-700">
          Phiên kết nối đã hết hạn. Hãy vào trang Google Drive của đơn vị và bấm kết nối lại.
        </p>
        <a href="/don-vi-cua-toi" class={`${btnSecondary} mt-6 w-full md:w-auto`}>
          Đơn vị của tôi
        </a>
      </Layout>,
      400,
    );
  const q = new URL(c.req.url).search;
  return c.redirect(`/don-vi/${unit}/drive/phan-hoi${q}`);
});

// Step 3: the guarded return; checks the grant and saves the connection.
driveConnect.get("/don-vi/:unit/drive/phan-hoi", managersOnly, async (c) => {
  const u = c.var.unit;
  const raw = getCookie(c, "drive_flow");
  deleteCookie(c, "drive_flow", { path: "/" });
  let flow: google.Flow & { unit?: number };
  try {
    flow = JSON.parse(raw ?? "");
  } catch {
    return problem(c, 400, "Chưa kết nối được", "Phiên kết nối đã hết hạn. Hãy thử lại.");
  }
  if (flow.unit !== u.unitId)
    return problem(c, 400, "Chưa kết nối được", "Phiên kết nối không dành cho đơn vị này.");
  const conn = await connectionOf(c);
  if (conn?.status === "ok")
    return problem(
      c,
      409,
      "Đơn vị đã kết nối Drive",
      `Đơn vị đã có kết nối Drive (${conn.email}). Ngắt kết nối cũ trước khi kết nối tài khoản khác.`,
    );
  let grant: Awaited<ReturnType<typeof google.exchangeDrive>>;
  try {
    // The token request must name the redirect URI used at the start: Google's one fixed address,
    // not this guarded page the callback forwarded to.
    const back = new URL("/drive/callback", c.req.url);
    back.search = new URL(c.req.url).search;
    grant = await google.exchangeDrive(c.var.env, back, flow);
  } catch {
    return problem(
      c,
      400,
      "Chưa kết nối được",
      "Google không xác nhận được việc kết nối. Vui lòng thử lại.",
    );
  }
  if (!grant.email || !grant.emailVerified)
    return problem(
      c,
      400,
      "Chưa kết nối được",
      "Email của tài khoản Google này chưa được xác minh.",
    );
  if (!grant.scope.split(" ").includes(google.DRIVE_SCOPE))
    return problem(
      c,
      400,
      "Chưa đủ quyền",
      "Hãy cho phép ứng dụng tạo và quản lý file của nó trên Drive, rồi kết nối lại.",
    );
  if (!grant.refreshToken)
    return problem(
      c,
      400,
      "Chưa kết nối được",
      "Google chưa cấp quyền dùng lâu dài. Vào trang quyền của tài khoản Google, gỡ quyền của ứng dụng rồi kết nối lại.",
    );
  if (conn && conn.email.toLowerCase() !== grant.email.toLowerCase())
    return problem(
      c,
      409,
      "Khác tài khoản đang kết nối",
      `Hãy dùng đúng tài khoản ${conn.email}, hoặc ngắt kết nối trước rồi kết nối tài khoản mới.`,
    );
  const env = c.var.env as Env & { DRIVE_TOKEN_KEY: string };
  const tokenEnc = await encryptToken(
    env.DRIVE_TOKEN_KEY,
    u.unitId,
    KEY_VERSION,
    grant.refreshToken,
  );
  if (conn) {
    await u.tx
      .update(driveConnection)
      .set({
        tokenEnc,
        keyVersion: KEY_VERSION,
        status: "ok",
        connectedBy: u.leader.id,
        connectedAt: new Date(),
      })
      .where(eq(driveConnection.unitId, u.unitId));
    return c.redirect(`${base(c)}?da=ket-noi`, 303);
  }
  let root: string;
  try {
    const drive = driveFor(env, { unitId: u.unitId, keyVersion: KEY_VERSION, tokenEnc });
    root = await drive.ensureFolder(u.unitName, await drive.ensureFolder("Aolam"));
  } catch (e) {
    return problem(
      c,
      502,
      "Chưa tạo được thư mục trên Drive",
      e instanceof DriveError ? e.message : "Không kết nối được Google Drive lúc này. Thử lại sau.",
    );
  }
  await u.tx.insert(driveConnection).values({
    unitId: u.unitId,
    email: grant.email,
    tokenEnc,
    keyVersion: KEY_VERSION,
    rootFolderId: root,
    connectedBy: u.leader.id,
  });
  return c.redirect(`${base(c)}?da=ket-noi`, 303);
});

// Disconnect: a confirm page, then revoke at Google and delete our rows. Nothing on Drive is deleted.
driveConnect.get("/don-vi/:unit/drive/ngat", managersOnly, async (c) => {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  if (!conn) return c.redirect(base(c));
  const files = (await u.tx.execute(`select count(*)::int as n from drive_file`)).rows[0]
    ?.n as number;
  return c.html(
    <Layout title="Ngắt kết nối Drive" loggedIn>
      <PageTitle eyebrow="Google Drive">Ngắt kết nối Drive?</PageTitle>
      <div class={`${card} mt-5 md:max-w-xl`}>
        <ul class="list-disc space-y-2 pl-5">
          <li>
            <b>File trên Drive được giữ nguyên.</b> Đơn vị tự xóa hoặc quản lý trên Drive.
          </li>
          <li>
            Danh sách tệp trong ứng dụng bị xóa
            {files > 0 ? `; ${files} file sẽ không còn hiện ở đây` : ""}.
          </li>
          <li>Ứng dụng thu hồi quyền trên Google và xóa thông tin kết nối.</li>
        </ul>
        <form
          method="post"
          action={`${base(c)}/ngat`}
          class="mt-6 flex flex-wrap items-center gap-3"
        >
          <button type="submit" class={btnDanger}>
            Ngắt kết nối Drive
          </button>
          <a href={base(c)} class={asLink}>
            Hủy
          </a>
        </form>
      </div>
    </Layout>,
  );
});

/** Best effort: a Google that cannot be reached must not keep the unit connected. */
export async function revokeDrive(c: Context<UnitEnv>): Promise<boolean> {
  const conn = await connectionOf(c);
  if (!conn) return false;
  try {
    await driveFor(c.var.env, {
      unitId: c.var.unit.unitId,
      keyVersion: conn.keyVersion,
      tokenEnc: conn.tokenEnc,
    }).revoke();
  } catch {}
  return true;
}

driveConnect.post("/don-vi/:unit/drive/ngat", managersOnly, async (c) => {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  if (conn) {
    await revokeDrive(c);
    await u.tx.delete(driveFolder); // its files go with it; Drive is untouched
    await u.tx.delete(driveConnection);
  }
  return c.redirect(`${base(c)}?da=ngat`, 303);
});
