import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { driveFolder } from "./db/schema";
import { DriveError, DriveLost } from "./drive";
import {
  configured,
  connectionOf,
  driveFailure,
  driveOf,
  finishUploadIn,
  startUploadIn,
} from "./drive-files";
import { ensurePath } from "./drive-folders";
import { folderPlan } from "./drive-tree";
import { backupFileName } from "./export-name";
import { btnSecondary, card } from "./layout";
import { todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";

// "Lưu bản sao lưu lên Drive" (spec 013, AC 22): the Excel export, sent by the browser to
// Hành chính › Sao lưu, a folder only managers see. These handlers run behind the export page's
// `managersOnly`, so a Huynh trưởng who is not a manager never reaches them.

type Ctx = Context<UnitEnv>;
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const bad = (c: Ctx, error: string, status: 400 | 404 | 409) => c.json({ error }, status);

export async function backupStart(c: Ctx): Promise<Response> {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  if (conn?.status !== "ok")
    return c.json({ error: "Drive chưa kết nối.", code: "not_connected" }, 409);
  let folder: Awaited<ReturnType<typeof ensurePath>>;
  try {
    folder = await ensurePath(
      u.tx,
      driveOf(c, conn),
      u.unitId,
      folderPlan({ kind: "unit", slot: "sao_luu" }),
    );
  } catch (e) {
    if (e instanceof DriveLost || e instanceof DriveError) return driveFailure(c, e);
    throw e;
  }
  return startUploadIn(c, folder, { name: backupFileName(u.unitName, todayVN()), mime: XLSX });
}

export async function backupDone(c: Ctx): Promise<Response> {
  const folder = (
    await c.var.unit.tx.select().from(driveFolder).where(eq(driveFolder.slot, "sao_luu"))
  )[0];
  if (!folder) return bad(c, "Chưa có bản sao lưu nào được bắt đầu.", 404);
  return finishUploadIn(c, folder);
}

/** The buttons and states of the backup on the export page; `back` is the page's own "Quay lại". */
export function BackupArea(p: {
  c: Ctx;
  home: string;
  status: "ok" | "lost" | null;
  download: unknown;
  back: unknown;
}) {
  const ok = p.status === "ok";
  const lost = p.status === "lost";
  return (
    <div
      id={ok ? "bk" : undefined}
      data-start={`${p.home}/xuat-du-lieu/sao-luu/bat-dau`}
      data-done={`${p.home}/xuat-du-lieu/sao-luu/xong`}
      data-file={`${p.home}/xuat-du-lieu/tep`}
      data-open={`${p.home}/tep/file/`}
    >
      <div class="mt-6 flex flex-col gap-3 md:flex-row" data-s="idle">
        {p.download as never}
        {ok && (
          <button type="button" data-act="save" class={`${btnSecondary} w-full md:w-auto`}>
            Lưu bản sao lưu lên Drive
          </button>
        )}
        {p.back as never}
      </div>
      {ok && (
        <>
          <p class="mt-3 text-base text-stone-600 md:max-w-xl" data-s="idle">
            Bản sao lưu nằm trong Tệp › Hành chính › Sao lưu, chỉ người quản lý thấy.
          </p>
          <div class={`${card} mt-6 md:max-w-xl`} data-s="busy" hidden>
            <p aria-live="polite" data-f="busy-text">
              Đang lưu lên Drive…
            </p>
            <progress class="mt-3 h-3 w-full" max="100" value="0" data-f="bar" />
          </div>
          <div class={`${card} mt-6 md:max-w-xl`} data-s="done" hidden>
            <p class="text-lg font-bold">✓ Đã lưu lên Drive</p>
            <p class="mt-1 break-words text-stone-700">
              <span data-f="done-name" /> · Hành chính › Sao lưu
            </p>
            <a
              href={`${p.home}/tep/di/unit/sao_luu`}
              data-f="open"
              class={`${btnSecondary} mt-4 w-full md:w-auto`}
            >
              Mở tệp
            </a>
          </div>
          <div
            class="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800 md:max-w-xl"
            data-s="error"
            hidden
            role="alert"
          >
            <p class="font-bold" data-f="err-title" />
            <p class="mt-1" data-f="err-text" />
            <p class="mt-3">
              <button
                type="button"
                data-act="save"
                class="inline-flex min-h-12 items-center rounded-xl font-semibold text-brand-700 underline"
              >
                Thử lại
              </button>
            </p>
          </div>
          <script type="module" src="/drive-backup.js" />
        </>
      )}
      {!ok && (
        <div class="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800 md:max-w-xl">
          <p class="font-bold">⚠ {lost ? "Mất kết nối Drive" : "Chưa lưu lên Drive được"}</p>
          <p class="mt-1">
            {!configured(p.c)
              ? "Drive chưa được cấu hình. Báo cho người vận hành ứng dụng."
              : lost
                ? "Quyền truy cập Drive đã bị thu hồi. Kết nối lại để lưu bản sao lưu."
                : "Đơn vị chưa kết nối Drive."}
          </p>
          {configured(p.c) && (
            <p class="mt-2">
              <a
                href={`${p.home}/drive`}
                class="inline-flex min-h-12 items-center rounded-xl font-semibold text-brand-700 underline"
              >
                {lost ? "Kết nối lại" : "Kết nối Drive"}
              </a>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
