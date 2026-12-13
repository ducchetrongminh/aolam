// Rules of the Drive tree actions, shared by the web pages (drive-files.tsx, drive-manage.tsx) and the
// AI tools (ai-files.ts, ai-upload.ts), spec 017 T10: one copy, so a tool never has its own rule.
// No request object here: only the transaction, the roles and the unit.
import { and, eq, ne } from "drizzle-orm";
import type { Tx } from "./db/client";
import { driveConnection, driveFile, driveFolder, member, troop } from "./db/schema";
import type { Drive } from "./drive";
import type { FolderRow } from "./drive-folders";
import {
  cleanFileName,
  cleanFolderName,
  type FolderInfo,
  type Slot,
  SYSTEM_TREE,
  safeMime,
  UNIT_SLOTS,
} from "./drive-tree";
import type { Roles } from "./unit";

export type Actor = { tx: Tx; roles: Roles; unitId: number; leaderId: number };
/** One line of a folder list: where it goes and what it is called. */
export type Entry = { href: string; name: string; count?: number; gone?: boolean };

export const FOLDER_NAME_MAX = 200;
export const FILE_NAME_MAX = 255;
const collator = new Intl.Collator("vi");
export const nameKey = (x: string) => x.normalize("NFC").toLocaleLowerCase("vi");

export const infoOf = (f: FolderRow, scopeTroopId: number | null): FolderInfo => ({
  slot: f.slot as Slot | null,
  subject: f.subject,
  scopeTroopId,
  managerOnly: f.managerOnly,
});

/** The Đoàn a folder belongs to now: a Đoàn's own, or a Đoàn sinh's current Đoàn. */
export async function scopeTroopOf(tx: Tx, f: FolderRow): Promise<number | null> {
  if (f.subject === "troop") return f.troopId;
  if (f.subject !== "member" || f.memberId === null) return null;
  const m = (
    await tx.select({ t: member.troopId }).from(member).where(eq(member.id, f.memberId))
  )[0];
  return m?.t ?? null;
}

export async function driveConnectionOf(tx: Tx) {
  return (await tx.select().from(driveConnection))[0];
}

/** Folders the app derives from the unit's own lists (Đoàn, Đoàn sinh, Huynh trưởng) or fixes by name. */
export async function systemChildrenOf(
  u: { tx: Tx; roles: Roles },
  di: string,
  slot: Slot | null,
  f: FolderRow | null,
): Promise<Entry[]> {
  const out: Entry[] = [];
  if (slot === null) {
    for (const s of ["hanh_chinh", "doan", "huynh_truong", "hoat_dong", "khac"] as const)
      out.push({
        href: `${di}/unit/${s}`,
        name: SYSTEM_TREE.find((n) => n.slot === s)?.name ?? s,
      });
    return out;
  }
  if (slot === "doan") {
    const rows = await u.tx.select().from(troop);
    return rows
      .sort((a, b) => collator.compare(a.name, b.name))
      .map((t) => ({ href: `${di}/troop/${t.id}`, name: t.name }));
  }
  if (slot === "doan_sinh" && f?.troopId != null) {
    const rows = await u.tx
      .select()
      .from(member)
      .where(
        and(
          eq(member.kind, "doan_sinh"),
          eq(member.troopId, f.troopId),
          ne(member.status, "transferred"),
        ),
      );
    return rows
      .sort((a, b) => collator.compare(a.fullName, b.fullName))
      .map((m) => ({ href: `${di}/member/${m.id}`, name: m.fullName }));
  }
  if (slot === "huynh_truong") {
    const rows = await u.tx
      .select()
      .from(member)
      .where(and(eq(member.kind, "huynh_truong"), eq(member.status, "active")));
    return rows
      .sort((a, b) => collator.compare(a.fullName, b.fullName))
      .map((m) => ({ href: `${di}/leader/${m.id}`, name: m.fullName }));
  }
  const fixed = SYSTEM_TREE.filter((n) => n.parent === slot && n.name !== null);
  for (const n of fixed) {
    if (n.managerOnly && !u.roles.isManager) continue;
    if (n.slot === "doan_sinh" && f?.troopId != null)
      out.push({ href: `${di}/troop/${f.troopId}/doan-sinh`, name: n.name as string });
    else if ((n.slot === "giay_to" || n.slot === "anh") && f?.memberId != null)
      out.push({ href: `${di}/member/${f.memberId}/${n.slot}`, name: n.name as string });
    else if ((UNIT_SLOTS as readonly string[]).includes(n.slot))
      out.push({ href: `${di}/unit/${n.slot}`, name: n.name as string });
  }
  return out;
}

export type NameCheck = { name: string } | { error: string };

/** A new or renamed folder name: not empty, not too long, not the name of a sibling (real or system). */
export async function folderNameCheck(
  u: { tx: Tx; roles: Roles },
  rows: FolderRow[],
  parent: FolderRow | null,
  raw: string,
  exceptId?: number,
): Promise<NameCheck> {
  if (!raw.trim()) return { error: "Nhập tên thư mục." };
  if (raw.trim().length > FOLDER_NAME_MAX)
    return { error: `Tên dài tối đa ${FOLDER_NAME_MAX} ký tự.` };
  const name = cleanFolderName(raw);
  const taken = [
    ...rows
      .filter((x) => x.parentId === (parent?.id ?? null) && x.id !== exceptId)
      .map((x) => x.name),
    ...(parent
      ? (await systemChildrenOf(u, "", parent.slot as Slot | null, parent)).map((x) => x.name)
      : []),
  ];
  if (taken.some((t) => nameKey(t) === nameKey(name))) return { error: "Đã có thư mục tên này." };
  return { name };
}

/** A new file name: not empty, not too long. */
export function fileNameCheck(raw: string): NameCheck {
  if (!raw.trim()) return { error: "Nhập tên file." };
  if (raw.trim().length > FILE_NAME_MAX) return { error: `Tên dài tối đa ${FILE_NAME_MAX} ký tự.` };
  return { name: cleanFileName(raw) };
}

/** Makes the folder on Drive and records it under `parent` (a user-made folder: slot null). */
export async function insertChildFolder(a: Actor, drive: Drive, parent: FolderRow, name: string) {
  const driveId = await drive.ensureFolder(name, parent.driveId);
  const made = await a.tx
    .insert(driveFolder)
    .values({
      unitId: a.unitId,
      parentId: parent.id,
      subject: parent.subject,
      troopId: parent.troopId,
      memberId: parent.memberId,
      slot: null,
      name,
      driveId,
      driveParentId: parent.driveId,
      managerOnly: parent.managerOnly,
      createdBy: a.leaderId,
    })
    .returning({ id: driveFolder.id });
  return made[0]?.id as number;
}

/** Records a file Drive confirmed is in `folder` (twice is once). Shared by the browser upload and the AI upload. */
export async function insertUploadedFile(
  a: Actor,
  folder: FolderRow,
  meta: { id: string; name: string; mimeType: string; size: number },
) {
  await a.tx
    .insert(driveFile)
    .values({
      unitId: a.unitId,
      folderId: folder.id,
      driveId: meta.id,
      name: cleanFileName(meta.name),
      mime: safeMime(meta.mimeType),
      size: meta.size,
      uploadedBy: a.leaderId,
    })
    .onConflictDoNothing();
}
