import { and, asc, eq, gt, sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Tx } from "./db/client";
import { joinRequest, leader } from "./db/schema";
import { managersOnly } from "./invite";
import { btnPrimary, btnSecondary, card, Layout, notice, PageTitle } from "./layout";
import type { UnitEnv } from "./unit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Requests older than 30 days count as absent even if the daily purge has not run (plan 002).
const fresh = gt(joinRequest.createdAt, sql`now() - interval '30 days'`);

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

requests.get("/don-vi/:unit/yeu-cau", async (c) => {
  const u = c.var.unit;
  const rows = await u.tx
    .select()
    .from(joinRequest)
    .where(fresh)
    .orderBy(asc(joinRequest.createdAt));
  return c.html(
    <Layout title="Yêu cầu tham gia" loggedIn>
      <PageTitle eyebrow={u.unitName}>Yêu cầu tham gia</PageTitle>
      {c.req.query("thong-bao") === "da-xu-ly" && (
        <p role="alert" class={`${notice} mt-6`}>
          Yêu cầu này đã được xử lý.
        </p>
      )}
      {rows.length === 0 ? (
        <p class="mt-6 text-stone-600">Chưa có yêu cầu nào.</p>
      ) : (
        <ul class="mt-6 grid gap-3">
          {rows.map((r) => (
            <li class={`${card} md:flex md:items-center md:justify-between md:gap-6`}>
              <div class="min-w-0">
                <p class="text-lg font-semibold">{r.fullName}</p>
                {r.dharmaName && <p class="text-stone-600">{r.dharmaName}</p>}
                <p class="break-all text-stone-600">{r.email}</p>
                <p class="text-base text-stone-500">{fmt.format(r.createdAt)}</p>
              </div>
              <div class="mt-4 flex flex-col gap-3 md:mt-0 md:flex-row">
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
  if (c.req.param("action") === "duyet")
    await u.tx
      .insert(leader)
      .values({ unitId: u.unitId, email: r.email, fullName: r.fullName, dharmaName: r.dharmaName })
      .onConflictDoNothing();
  return c.redirect(back, 303);
});
