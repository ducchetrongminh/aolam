// "Kết nối AI" page (spec 016 T4, mock approved by the PO 2026-12-12): how to connect, the unit's
// connections with "Thu hồi", and the log of what AIs changed. Managers only (managersOnly, 403).
import { and, desc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { raw } from "hono/html";
import type { Tx } from "./db/client";
import { aiAudit, aiConnection, member } from "./db/schema";
import { parseId } from "./ids";
import { managersOnly } from "./invite";
import { btnDanger, btnSecondary, card, Layout, notice, PageTitle, success } from "./layout";
import type { UnitEnv } from "./unit";

export const aiPage = new Hono<UnitEnv>();
aiPage.use("/don-vi/:unit/ket-noi-ai", managersOnly);
aiPage.use("/don-vi/:unit/ket-noi-ai/*", managersOnly);

const DAY = 86_400_000;
const SOON_DAYS = 7;
const LOG_SHORT = 20;
const LOG_ALL = 100;
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const stamp = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Ho_Chi_Minh",
});

type Conn = typeof aiConnection.$inferSelect & { grantor: string | null };
export type State = { kind: "live" | "soon" | "dead"; label: string; live: boolean };

/** A connection is alive until revoked, past its 90 days, or idle for 30 days (ADR 0031). */
export function stateOf(c: Conn, now = new Date()): State {
  if (c.revokedAt) {
    const label =
      c.revokedReason === "left"
        ? "Người cấp đã rời đơn vị"
        : c.revokedReason === "reuse"
          ? "Đã khóa vì dùng lại mã cũ"
          : "Đã thu hồi";
    return { kind: "dead", label, live: false };
  }
  const end = Math.min(c.expiresAt.getTime(), c.idleUntil.getTime());
  if (end <= now.getTime()) return { kind: "dead", label: "Hết hạn", live: false };
  const days = Math.ceil((end - now.getTime()) / DAY);
  if (days <= SOON_DAYS) return { kind: "soon", label: `Hết hạn sau ${days} ngày`, live: true };
  return { kind: "live", label: "Đang dùng", live: true };
}

const connections = (tx: Tx): Promise<Conn[]> =>
  tx
    .select({ c: aiConnection, grantor: member.fullName })
    .from(aiConnection)
    .leftJoin(
      member,
      and(eq(member.unitId, aiConnection.unitId), eq(member.id, aiConnection.memberId)),
    )
    .orderBy(desc(aiConnection.createdAt), desc(aiConnection.id))
    .then((rows) => rows.map((r) => ({ ...r.c, grantor: r.grantor })));

/** Newest first. `grantorId` narrows to one person's rows (for a future non-manager view, J4). */
export async function listAudit(tx: Tx, o: { grantorId?: number; limit?: number }) {
  return tx
    .select({
      id: aiAudit.id,
      at: aiAudit.createdAt,
      client: aiAudit.clientName,
      tool: aiAudit.tool,
      outcome: aiAudit.outcome,
      affected: aiAudit.affected,
      who: member.fullName,
    })
    .from(aiAudit)
    .leftJoin(member, and(eq(member.unitId, aiAudit.unitId), eq(member.id, aiAudit.grantorId)))
    .where(o.grantorId ? eq(aiAudit.grantorId, o.grantorId) : undefined)
    .orderBy(desc(aiAudit.createdAt), desc(aiAudit.id))
    .limit(o.limit ?? LOG_SHORT);
}

type Row = Awaited<ReturnType<typeof listAudit>>[number];
function whatOf(r: Row): string {
  if (r.tool === "(rate limit)") return "Quá nhiều lần gọi, bị chặn tạm";
  if (r.tool === "(error)") return "Gặp lỗi, không ghi gì";
  const verb =
    r.tool === "confirm_import"
      ? `Nhập ${r.affected} Đoàn sinh`
      : r.tool === "confirm_member_edit"
        ? `Sửa ${r.affected} Đoàn sinh`
        : r.tool;
  return r.outcome === "ok" ? verb : `Bị từ chối: ${verb.replace(/\d+ /, "")}`;
}

const pill = {
  live: "bg-brand-100 text-brand-800",
  soon: "bg-amber-100 text-amber-900",
  dead: "bg-stone-200 text-stone-800",
};
const mark = { live: "✓ ", soon: "⚠ ", dead: "" };

const COPY = `<script>(function(){var b=document.getElementById("sao-chep");if(!b||!navigator.clipboard)return;b.hidden=false;b.addEventListener("click",function(){navigator.clipboard.writeText(b.dataset.copy).then(function(){b.textContent="Đã sao chép"})})})();</script>`;

const STEPS: { ai: string; need: string[]; steps: string[] }[] = [
  {
    ai: "Claude",
    need: [
      "Tài khoản Claude (gói miễn phí cũng được, nhưng gói miễn phí chỉ thêm được 1 kết nối tùy chỉnh).",
      "Làm trên máy tính, ở claude.ai.",
    ],
    steps: [
      "Sao chép địa chỉ ở trên.",
      "Mở claude.ai/customize/connectors (hoặc bấm tên bạn › Customize › Connectors).",
      "Bấm + Add, rồi Add custom connector.",
      "Dán địa chỉ vừa sao chép, bấm Continue. Tên kết nối cứ để Claude tự điền.",
      "Ở mục Sign-in method chọn OAuth. Nếu hỏi cách đăng ký, chọn Automatic registration (DCR). Không cần nhập mã nào khác. Bấm Add.",
      "Bấm Connect. Cửa sổ Áo Lam mở ra: đăng nhập Google, chọn đơn vị, đọc kỹ rồi bấm Đồng ý.",
      "Mở cuộc trò chuyện mới, bấm dấu + ở góc dưới bên trái › Connectors, bật kết nối vừa thêm.",
      'Thử: gõ "liệt kê các Đoàn trong đơn vị". Thấy danh sách là kết nối xong.',
    ],
  },
  {
    ai: "ChatGPT",
    need: [
      "Tính năng này của OpenAI hiện ghi cho gói Business, Enterprise hoặc Edu; gói cá nhân có thể chưa có. Không thấy mục thêm máy chủ MCP thì tài khoản của bạn chưa dùng được.",
      "Trong gói Business, chỉ quản trị viên (admin) của ChatGPT mới thêm và đưa ra cho cả nhóm được.",
      "Làm trên máy tính, ở chatgpt.com.",
    ],
    steps: [
      "Sao chép địa chỉ ở trên.",
      "Vào chatgpt.com, mở Plugins, bấm dấu +, chọn Add custom MCP server.",
      "Đặt tên (vd. Áo Lam). Ô Connection: dán địa chỉ.",
      "Phần xác thực (Authentication) chọn OAuth.",
      "Đọc cảnh báo, tích I understand and want to continue, bấm Create as a plugin. ChatGPT liệt kê các công cụ tìm thấy.",
      "Bấm kết nối, cửa sổ Áo Lam mở ra: đăng nhập Google, chọn đơn vị, đọc kỹ rồi bấm Đồng ý.",
      "Mở cuộc trò chuyện mới, gõ @ rồi chọn plugin vừa tạo. Mỗi tin nhắn cần dùng Áo Lam đều phải @ lại.",
      'Thử: gõ "@Áo Lam liệt kê các Đoàn trong đơn vị". Khi AI muốn ghi dữ liệu, ChatGPT có thể hỏi xác nhận; đọc bản xem trước rồi mới đồng ý.',
    ],
  },
  {
    ai: "Gemini",
    need: [
      "Từ 18 tuổi, ở Hoa Kỳ, dùng tài khoản Google cá nhân (tài khoản công việc hoặc trường học chưa dùng được).",
      "Bật Hoạt động (History) trong Gemini; tắt thì không thêm được.",
      "Chỉ có tiếng Anh. Chỉ thêm được trên máy tính, ở gemini.google.com; sau đó dùng được cả trên điện thoại.",
    ],
    steps: [
      "Sao chép địa chỉ ở trên.",
      "Vào gemini.google.com, bấm Settings ở dưới cùng, rồi Connected Apps. Không thấy thì bấm Personal Intelligence rồi Connected Apps.",
      "Ở mục Custom apps, bấm Add a custom app.",
      "Dán địa chỉ vào ô, bấm Next. Không cần nhập thêm mã nào.",
      "Làm theo màn hình: cửa sổ Áo Lam mở ra, đăng nhập Google, chọn đơn vị, đọc kỹ rồi bấm Đồng ý.",
      "Mở cuộc trò chuyện mới, gõ @ rồi chọn ứng dụng vừa thêm.",
      'Thử: gõ "@... list the troops in my unit". Muốn ngắt: Settings › Connected Apps › More details › Disconnect.',
    ],
  },
];

aiPage.get("/don-vi/:unit/ket-noi-ai", async (c) => {
  const u = c.var.unit;
  const base = `/don-vi/${u.unitId}/ket-noi-ai`;
  const all = c.req.query("tat-ca") === "1";
  const [conns, log] = await Promise.all([
    connections(u.tx),
    listAudit(u.tx, { limit: all ? LOG_ALL : LOG_SHORT + 1 }),
  ]);
  const shown = all ? log : log.slice(0, LOG_SHORT);
  // Same address as `resourceOf` in ai-oauth (not imported: ai-oauth imports unit, which imports this).
  const address = `${new URL(c.req.url).origin}/mcp`;
  const flash = c.req.query("thong-bao");
  return c.html(
    <Layout title="Kết nối AI" loggedIn>
      <a
        href={`/don-vi/${u.unitId}/quan-ly`}
        class="-ml-1 inline-flex min-h-12 items-center text-base font-semibold text-brand-700"
      >
        ‹ Quản lý đơn vị
      </a>
      <PageTitle eyebrow={u.unitName}>Kết nối AI</PageTitle>
      <p class="mt-3 text-stone-700 md:max-w-2xl">
        Cho trợ lý AI của bạn (Claude, ChatGPT, Gemini) nhập và sửa danh sách Đoàn sinh thay bạn,
        chỉ trong đơn vị {u.unitName}. AI luôn cho bạn xem trước; bạn xác nhận trong chat thì mới
        ghi.
      </p>
      {flash === "da-thu-hoi" && (
        <p role="status" class={`${success} mt-5 md:max-w-2xl`}>
          Đã thu hồi kết nối. AI đó không làm được gì nữa.
        </p>
      )}
      <section class="mt-8 md:max-w-2xl">
        <h2 class="text-xl font-bold">1. Kết nối</h2>
        <div class={`${card} mt-3`}>
          <label class="font-semibold" for="dia-chi">
            Địa chỉ cần dán
          </label>
          <div class="mt-1 flex flex-col gap-2 md:flex-row">
            <input
              id="dia-chi"
              readonly
              value={address}
              onfocus="this.select()"
              class="block min-h-12 w-full rounded-xl border border-stone-300 bg-stone-50 px-4 font-mono text-base"
            />
            {/* Shown only where the browser can copy (no JavaScript: the field stays selectable). */}
            <button
              type="button"
              hidden
              id="sao-chep"
              data-copy={address}
              class={`${btnSecondary} md:w-auto`}
            >
              Sao chép
            </button>
          </div>
          <div class="mt-5 grid gap-2">
            {STEPS.map((s, i) => (
              <details open={i === 0} class="min-w-0 rounded-xl border border-stone-200">
                <summary class="min-h-12 cursor-pointer px-4 py-3 font-semibold">{s.ai}</summary>
                <div class="space-y-3 break-words px-4 pb-4 text-stone-700">
                  <div>
                    <p class="font-semibold">Cần có</p>
                    <ul class="list-disc space-y-1 pl-5">
                      {s.need.map((t) => (
                        <li>{t}</li>
                      ))}
                    </ul>
                  </div>
                  <ol class="list-decimal space-y-1 pl-5">
                    {s.steps.map((t) => (
                      <li>{t}</li>
                    ))}
                  </ol>
                  <p class="text-sm">
                    Tên nút có thể đổi theo từng thời điểm. Không thấy đúng tên thì tìm mục gần
                    giống. Kết nối xong, nhớ vào lại trang này để xem nhật ký và Thu hồi khi không
                    dùng nữa.
                  </p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>
      <div class={`${notice} mt-5 md:max-w-2xl`}>
        <b>Lưu ý:</b> dữ liệu bạn đưa cho AI đi qua nhà cung cấp AI đó (có thể ở nước ngoài). AI
        không đọc được SĐT và địa chỉ đang lưu. Kết nối hết hạn sau 90 ngày, hoặc sau 30 ngày không
        dùng.
        <a class="flex min-h-12 items-center font-semibold underline" href="/dieu-khoan">
          Điều khoản dữ liệu
        </a>
      </div>
      <section class="mt-8 md:max-w-2xl">
        <h2 class="text-xl font-bold">2. Kết nối của đơn vị</h2>
        {conns.length === 0 ? (
          <div class="mt-3 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <h3 class="font-bold">Chưa có kết nối nào</h3>
            <p class="mt-1 text-stone-700">
              Làm theo hướng dẫn ở bước 1; kết nối xong sẽ hiện ở đây.
            </p>
          </div>
        ) : (
          <ul class="mt-3 grid gap-3">
            {conns.map((k) => {
              const s = stateOf(k);
              return (
                <li class={`${card} md:flex md:items-center md:justify-between md:gap-4`}>
                  <div class="min-w-0">
                    <p class="flex flex-wrap items-center gap-2">
                      <b class="break-words">
                        {k.clientName} · {k.grantor ?? "(đã xóa)"}
                        {k.memberId === u.leader.id ? " (bạn)" : ""}
                      </b>
                      <span
                        class={`rounded-full px-2.5 py-0.5 text-base font-semibold ${pill[s.kind]}`}
                      >
                        <span aria-hidden="true">{mark[s.kind]}</span>
                        {s.label}
                      </span>
                    </p>
                    <p class="mt-1 text-base text-stone-600">
                      Kết nối {date.format(k.createdAt)} · Dùng gần nhất:{" "}
                      {k.lastUsedAt ? stamp.format(k.lastUsedAt) : "chưa dùng"}
                    </p>
                  </div>
                  {s.live && (
                    <a
                      href={`${base}/${k.id}/thu-hoi`}
                      class="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-red-700 px-5 font-semibold text-red-700 hover:bg-red-50 md:mt-0 md:w-auto"
                    >
                      Thu hồi
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section class="mt-8 md:max-w-2xl">
        <h2 class="text-xl font-bold">3. AI đã làm gì</h2>
        <p class="mt-1 text-stone-700">Chỉ ghi số lượng, không ghi nội dung.</p>
        {shown.length === 0 ? (
          <div class="mt-3 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <p class="text-stone-700">AI chưa thay đổi gì.</p>
          </div>
        ) : (
          <div class="mt-3 overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table class="w-full text-left text-base">
              <thead class="bg-stone-100">
                <tr>
                  <th class="p-3">Lúc</th>
                  <th class="p-3">Ai · qua AI</th>
                  <th class="p-3">Việc</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-200">
                {shown.map((r) => (
                  <tr data-audit-row>
                    <td class="p-3">{stamp.format(r.at)}</td>
                    <td class="p-3">
                      {r.who ?? "(đã xóa)"} · {r.client}
                    </td>
                    <td class="p-3">{whatOf(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!all && log.length > LOG_SHORT && (
          <a class="mt-3 inline-flex min-h-12 items-center underline" href={`${base}?tat-ca=1`}>
            Xem thêm
          </a>
        )}
      </section>
      {raw(COPY)}
    </Layout>,
  );
});

aiPage.get("/don-vi/:unit/ket-noi-ai/:id/thu-hoi", async (c) => {
  const u = c.var.unit;
  const back = `/don-vi/${u.unitId}/ket-noi-ai`;
  const id = parseId(c.req.param("id"));
  const k = id ? (await connections(u.tx)).find((x) => x.id === id) : undefined;
  if (!k || !stateOf(k).live) return c.redirect(back, 303);
  return c.html(
    <Layout title="Thu hồi kết nối" loggedIn>
      <PageTitle eyebrow={u.unitName}>
        Thu hồi kết nối {k.clientName} của {k.grantor ?? "(đã xóa)"}?
      </PageTitle>
      <p class="mt-3 text-stone-700 md:max-w-xl">
        Có hiệu lực ngay: AI này không đọc hay ghi được gì nữa. Dữ liệu đã nhập giữ nguyên. Muốn
        dùng lại phải kết nối lại.
      </p>
      <form
        method="post"
        action={`${back}/${k.id}/thu-hoi`}
        class="mt-6 grid gap-3 md:flex md:flex-row-reverse md:justify-start"
      >
        <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
          Thu hồi kết nối
        </button>
        <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

aiPage.post("/don-vi/:unit/ket-noi-ai/:id/thu-hoi", async (c) => {
  // Same-origin posts only: another site cannot make a manager revoke (or anything else).
  const origin = c.req.header("origin");
  if (!origin || origin !== new URL(c.req.url).origin) return c.text("Forbidden", 403);
  const u = c.var.unit;
  const id = parseId(c.req.param("id"));
  // Row-level security hides other units' rows, so a foreign id updates nothing.
  if (id)
    await u.tx
      .update(aiConnection)
      .set({ revokedAt: sql`now()`, revokedReason: "user" })
      .where(and(eq(aiConnection.id, id), sql`${aiConnection.revokedAt} is null`));
  return c.redirect(`/don-vi/${u.unitId}/ket-noi-ai?thong-bao=da-thu-hoi`, 303);
});
