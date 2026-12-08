import { and, asc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Tx } from "./db/client";
import { account, joinRequest, member } from "./db/schema";
import { fresh, managersOnly } from "./invite";
import {
  Avatar,
  btnPrimary,
  btnSecondary,
  card,
  Layout,
  notice,
  PageTitle,
  success,
} from "./layout";
import type { UnitEnv } from "./unit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function pendingCount(tx: Tx): Promise<number> {
  return (await tx.select({ id: joinRequest.id }).from(joinRequest).where(fresh)).length;
}

export const requests = new Hono<UnitEnv>();
requests.use("/don-vi/:unit/yeu-cau", managersOnly);
requests.use("/don-vi/:unit/yeu-cau/*", managersOnly);

const fmt = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** "Gửi hôm nay / hôm qua / N ngày trước" in the unit's time zone; the exact time is the tooltip. */
const DAY = 86_400_000;
const VN = 7 * 3_600_000;
export function sentAgo(at: Date, now = new Date()): string {
  const days = Math.floor((now.getTime() + VN) / DAY) - Math.floor((at.getTime() + VN) / DAY);
  if (days <= 0) return "Gửi hôm nay";
  if (days === 1) return "Gửi hôm qua";
  return `Gửi ${days} ngày trước`;
}

requests.get("/don-vi/:unit/yeu-cau", async (c) => {
  const u = c.var.unit;
  const rows = await u.tx
    .select()
    .from(joinRequest)
    .where(fresh)
    .orderBy(asc(joinRequest.createdAt));
  // Feedback after a decision, carried in the redirect: approving names the new leader (looked
  // up by id inside the unit), rejecting cannot (the request is gone), AC J10 is the amber one.
  const approvedId = c.req.query("da-duyet") ?? "";
  const approved = UUID.test(approvedId)
    ? (
        await u.tx
          .select()
          .from(member)
          .where(and(eq(member.id, approvedId), eq(member.kind, "huynh_truong")))
      )[0]
    : undefined;
  const flash = c.req.query("thong-bao");
  return c.html(
    <Layout title="Yêu cầu tham gia" loggedIn>
      <PageTitle eyebrow={u.unitName}>Yêu cầu tham gia</PageTitle>
      {approved && (
        <p role="status" class={`${success} mt-6`}>
          Đã duyệt {approved.fullName}. Họ vào đơn vị với tư cách Huynh trưởng.
        </p>
      )}
      {flash === "da-tu-choi" && (
        <p role="status" class={`${success} mt-6`}>
          Đã từ chối yêu cầu.
        </p>
      )}
      {flash === "da-xu-ly" && (
        <p role="alert" class={`${notice} mt-6`}>
          Yêu cầu này đã được xử lý.
        </p>
      )}
      {rows.length === 0 ? (
        <div class="mt-6">
          <p class="text-stone-700">
            Chưa có yêu cầu nào. Người mới gửi yêu cầu khi mở link đơn vị.
          </p>
          <a href={`/don-vi/${u.unitId}/moi`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
            Mời Huynh trưởng
          </a>
        </div>
      ) : (
        <ul class="mt-6 grid gap-3">
          {rows.map((r) => (
            <li class={`${card} md:flex md:items-center md:justify-between md:gap-6`}>
              <div class="flex min-w-0 items-start gap-3">
                <Avatar name={r.fullName} />
                <div class="min-w-0">
                  <p class="break-words text-lg font-semibold">{r.fullName}</p>
                  {r.dharmaName && <p class="break-words text-stone-600">{r.dharmaName}</p>}
                  <p class="break-all text-stone-600">{r.email}</p>
                  <p class="text-base text-stone-500" title={fmt.format(r.createdAt)}>
                    {sentAgo(r.createdAt)}
                  </p>
                </div>
              </div>
              <div class="mt-4 grid grid-cols-2 gap-3 md:mt-0 md:flex-none">
                <form method="post" action={`/don-vi/${u.unitId}/yeu-cau/${r.id}/duyet`}>
                  <button type="submit" class={`${btnPrimary} w-full`}>
                    Duyệt
                  </button>
                </form>
                <form method="post" action={`/don-vi/${u.unitId}/yeu-cau/${r.id}/tu-choi`}>
                  <button type="submit" class={`${btnSecondary} w-full`}>
                    Từ chối
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Layout>,
  );
});

// Approve and reject delete the request first; when no row comes back it was already handled
// (or never existed, or belongs to another unit: row-level security hides it), AC J10.
requests.post("/don-vi/:unit/yeu-cau/:id/:action{duyet|tu-choi}", async (c) => {
  const u = c.var.unit;
  const id = c.req.param("id");
  const back = `/don-vi/${u.unitId}/yeu-cau`;
  const gone = () => c.redirect(`${back}?thong-bao=da-xu-ly`, 303);
  if (!UUID.test(id)) return gone();
  // Lock the unit so two managers cannot both pass (and the leader insert cannot race).
  await u.tx.execute(sql`select id from unit for update`);
  const r = (
    await u.tx
      .delete(joinRequest)
      .where(and(eq(joinRequest.id, id), fresh))
      .returning()
  )[0];
  if (!r) return gone();
  if (c.req.param("action") !== "duyet") return c.redirect(`${back}?thong-bao=da-tu-choi`, 303);
  // The unit lock above makes this check safe: no other writer adds this email meanwhile.
  const taken = (
    await u.tx.select({ id: account.id }).from(account).where(eq(account.email, r.email))
  )[0];
  if (taken) return c.redirect(back, 303);
  const made = (
    await u.tx
      .insert(member)
      .values({
        unitId: u.unitId,
        kind: "huynh_truong",
        fullName: r.fullName,
        dharmaName: r.dharmaName,
      })
      .returning({ id: member.id })
  )[0];
  if (!made) throw new Error("member insert returned no row");
  await u.tx.insert(account).values({ unitId: u.unitId, memberId: made.id, email: r.email });
  return c.redirect(`${back}?da-duyet=${made.id}`, 303);
});
