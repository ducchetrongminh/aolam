import { and, eq, isNull, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { driveConnection, driveFile, driveFolder } from "./db/schema";
import { type Drive, DriveError } from "./drive";
import type { PlanStep } from "./drive-tree";

// Making the unit's Drive folders on demand and reading the tree (spec 013, ADR 0027). A folder is
// created the first time somebody opens or uploads to it, never ahead of time.

export type FolderRow = typeof driveFolder.$inferSelect;

const same = <T>(col: Parameters<typeof eq>[0], v: T | null) =>
  v === null ? isNull(col) : eq(col, v as never);

/**
 * Makes sure every folder of `plan` exists, in the database and on Drive, and returns the last row.
 * The connection row is locked first, so two people opening the same new folder make one folder.
 */
export async function ensurePath(
  tx: Tx,
  drive: Drive,
  unitId: number,
  plan: PlanStep[],
): Promise<FolderRow> {
  const [conn] = await tx
    .select({ root: driveConnection.rootFolderId })
    .from(driveConnection)
    .where(eq(driveConnection.unitId, unitId))
    .for("update");
  if (!conn) throw new Error("no Drive connection");
  let parent: FolderRow | undefined;
  for (const s of plan) {
    let row: FolderRow | undefined = (
      await tx
        .select()
        .from(driveFolder)
        .where(
          and(
            eq(driveFolder.unitId, unitId),
            eq(driveFolder.subject, s.subject),
            eq(driveFolder.slot, s.slot),
            same(driveFolder.troopId, s.troopId),
            same(driveFolder.memberId, s.memberId),
          ),
        )
    )[0];
    if (row && parent && row.parentId !== parent.id) {
      // The place moved (a Đoàn sinh changed Đoàn, ADR 0027): follow it. A Drive failure keeps the
      // row where it is and the next open tries again; the contents travel with the folder.
      try {
        await drive.moveFolder(row.driveId, parent.driveId, row.driveParentId);
        row = (
          await tx
            .update(driveFolder)
            .set({ parentId: parent.id, driveParentId: parent.driveId })
            .where(eq(driveFolder.id, row.id))
            .returning()
        )[0] as FolderRow;
      } catch (e) {
        if (!(e instanceof DriveError)) throw e;
      }
    }
    if (!row) {
      const parentDrive: string = parent ? parent.driveId : conn.root;
      const driveId = await drive.ensureFolder(s.name, parentDrive);
      row = (
        await tx
          .insert(driveFolder)
          .values({
            unitId,
            parentId: parent ? parent.id : null,
            subject: s.subject,
            troopId: s.troopId,
            memberId: s.memberId,
            slot: s.slot,
            name: s.name,
            driveId,
            driveParentId: parentDrive,
            managerOnly: s.managerOnly,
          })
          .returning()
      )[0];
    }
    parent = row;
  }
  return parent as FolderRow;
}

/** Folders by id for the unit: small (tens), so one read serves breadcrumbs and children. */
export async function allFolders(tx: Tx): Promise<FolderRow[]> {
  return tx.select().from(driveFolder);
}

/** Live file count per folder id. */
export async function fileCounts(tx: Tx): Promise<Map<number, number>> {
  const rows = await tx
    .select({ id: driveFile.folderId, n: sql<number>`count(*)::int` })
    .from(driveFile)
    .where(isNull(driveFile.goneAt))
    .groupBy(driveFile.folderId);
  return new Map(rows.map((r) => [r.id, r.n]));
}
