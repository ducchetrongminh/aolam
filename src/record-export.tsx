import { and, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { commune, member, province, squad, troop, unit } from "./db/schema";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, Layout, notice, PageTitle } from "./layout";
import { leaderRoles, managerOrSelf, roleData } from "./leaders";
import { todayVN } from "./member-rules";
import { recordDocx } from "./record-docx";
import { doanSinhRecord, leaderRecord, type RecordContext, recordFileName } from "./record-page";
import { recordPdf } from "./record-pdf";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";

// Spec 009 T8: "Xuất hồ sơ" of one person. A page with the warning, then the file. The id is
// looked up inside the unit under row-level security, so another unit's person is "not found"
// (ADR 0006). The file is personal data: built per request, never stored or cached.
type Ctx = Context<UnitEnv>;
const SQUAD_ROLE: Record<string, string> = { leader: "trưởng", assistant: "phó" };

export const recordExport = new Hono<UnitEnv>();
recordExport.use("/don-vi/:unit/huynh-truong/:id/xuat-ho-so", managerOrSelf);
recordExport.use("/don-vi/:unit/huynh-truong/:id/xuat-ho-so/*", managerOrSelf);

const notFound = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có người này trong đơn vị.</p>
      <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
    404,
  );

async function load(c: Ctx, kind: "doan_sinh" | "huynh_truong") {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (
    await c.var.unit.tx
      .select()
      .from(member)
      .where(and(eq(member.id, id), eq(member.kind, kind)))
  )[0];
}

async function contextOf(c: Ctx, m: typeof member.$inferSelect): Promise<RecordContext> {
  const tx = c.var.unit.tx;
  const place = (
    await tx
      .select({ name: province.name })
      .from(unit)
      .innerJoin(commune, eq(commune.code, unit.commune))
      .innerJoin(province, eq(province.code, commune.provinceCode))
  )[0];
  const ctx: RecordContext = {
    unitName: c.var.unit.unitName,
    exportedOn: todayVN(),
    province: place?.name,
  };
  if (m.kind === "doan_sinh") {
    const t = m.troopId
      ? (await tx.select().from(troop).where(eq(troop.id, m.troopId)))[0]
      : undefined;
    const s = m.squadId
      ? (await tx.select().from(squad).where(eq(squad.id, m.squadId)))[0]
      : undefined;
    ctx.troop = t?.name;
    ctx.squad = s ? `${SQUAD_LABEL[s.kind]} ${s.name}` : undefined;
    ctx.squadRole = m.squadRole
      ? `${s ? SQUAD_LABEL[s.kind] : ""} ${SQUAD_ROLE[m.squadRole]}`.trim()
      : undefined;
  } else {
    const r = leaderRoles(await roleData(tx), m.id);
    ctx.positions = [...(r.admin ? ["Quản trị viên"] : []), ...r.positions];
    ctx.inCharge = r.inCharge;
  }
  return ctx;
}

function routes(kind: "doan_sinh" | "huynh_truong", path: string) {
  const list = (c: Ctx) => `/don-vi/${c.var.unit.unitId}/${path}`;
  recordExport.get(`/don-vi/:unit/${path}/:id/xuat-ho-so`, async (c) => {
    const m = await load(c, kind);
    if (!m) return notFound(c, list(c));
    const back = `${list(c)}/${m.id}`;
    return c.html(
      <Layout title="Xuất hồ sơ" loggedIn>
        <PageTitle eyebrow={m.fullName}>Xuất hồ sơ</PageTitle>
        <p class="mt-3 text-lg text-stone-700 md:max-w-xl">
          Hồ sơ đoàn phả một trang A4. PDF để in và gửi, Word (.docx) để sửa trước khi in.
        </p>
        <div class={`${notice} mt-5 md:max-w-xl`}>
          <p class="font-semibold">Tệp chứa dữ liệu cá nhân.</p>
          <p class="mt-1">Chỉ gửi cho người có quyền xem hồ sơ này.</p>
        </div>
        <div class="mt-6 flex flex-col gap-3 md:flex-row">
          <a href={`${back}/xuat-ho-so/tep?dinh-dang=pdf`} class={`${btnPrimary} w-full md:w-auto`}>
            Tải tệp PDF
          </a>
          <a
            href={`${back}/xuat-ho-so/tep?dinh-dang=docx`}
            class={`${btnSecondary} w-full md:w-auto`}
          >
            Tải tệp Word
          </a>
          <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
            Quay lại
          </a>
        </div>
      </Layout>,
    );
  });
  recordExport.get(`/don-vi/:unit/${path}/:id/xuat-ho-so/tep`, async (c) => {
    const m = await load(c, kind);
    if (!m) return notFound(c, list(c));
    const ctx = await contextOf(c, m);
    const blocks = kind === "doan_sinh" ? doanSinhRecord(m, ctx) : leaderRecord(m, ctx);
    const pdf = c.req.query("dinh-dang") !== "docx";
    const body = pdf ? recordPdf(blocks) : recordDocx(blocks);
    return c.body(body as Uint8Array<ArrayBuffer>, 200, {
      "Content-Type": pdf
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${recordFileName(m.fullName, ctx.exportedOn, pdf ? "pdf" : "docx")}"`,
      "Cache-Control": "no-store",
    });
  });
}
routes("doan_sinh", "doan-sinh");
routes("huynh_truong", "huynh-truong");
