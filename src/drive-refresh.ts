import { and, eq, isNull } from "drizzle-orm";
import type { Tx } from "./db/client";
import { driveFile, driveFolder } from "./db/schema";
import { type Drive, DriveError, DriveLost } from "./drive";
import type { FolderRow } from "./drive-folders";
import { cleanFileName, cleanFolderName } from "./drive-tree";

// Refresh on opening a folder (spec 013, AC 23, 24; ADR 0027): one `files.list` of the folder, at most
// once a minute, then the app's rows follow Drive: a file or user folder that is gone is marked, a
// renamed one gets its new name. With `drive.file` Drive lists only what the app made, so a file put
// there by hand never appears and is never imported. The app's own system folders keep their names.

export const REFRESH_EVERY_MS = 60_000;
export type Refresh = "done" | "skipped" | "failed" | "lost";

export async function refreshFolder(
  tx: Tx,
  drive: Drive,
  f: FolderRow,
  now = new Date(),
): Promise<Refresh> {
  if (f.refreshedAt && now.getTime() - f.refreshedAt.getTime() < REFRESH_EVERY_MS) return "skipped";
  let list: Awaited<ReturnType<Drive["listChildren"]>>;
  try {
    list = await drive.listChildren(f.driveId);
  } catch (e) {
    if (e instanceof DriveLost) return "lost";
    if (e instanceof DriveError) return "failed";
    throw e;
  }
  const byId = new Map(list.children.map((k) => [k.id, k]));

  const files = await tx.select().from(driveFile).where(eq(driveFile.folderId, f.id));
  for (const row of files) {
    const k = byId.get(row.driveId);
    if (k && !k.isFolder) {
      const name = cleanFileName(k.name);
      if (name !== row.name || row.goneAt || k.size !== row.size)
        await tx
          .update(driveFile)
          .set({ name, size: k.size, goneAt: null })
          .where(eq(driveFile.id, row.id));
    } else if (list.complete && !row.goneAt) {
      await tx.update(driveFile).set({ goneAt: now }).where(eq(driveFile.id, row.id));
    }
  }

  const folders = await tx
    .select()
    .from(driveFolder)
    .where(and(eq(driveFolder.parentId, f.id), isNull(driveFolder.slot)));
  for (const row of folders) {
    const k = byId.get(row.driveId);
    if (k?.isFolder) {
      const name = cleanFolderName(k.name);
      if (name !== row.name || row.goneAt)
        await tx.update(driveFolder).set({ name, goneAt: null }).where(eq(driveFolder.id, row.id));
    } else if (list.complete && !row.goneAt) {
      await tx.update(driveFolder).set({ goneAt: now }).where(eq(driveFolder.id, row.id));
    }
  }

  await tx.update(driveFolder).set({ refreshedAt: now }).where(eq(driveFolder.id, f.id));
  return "done";
}
