// The writes of Khí mãnh, shared by the web pages and the AI tools (spec 017 T8): one place, so a
// tool never has its own copy of how an asset is saved.
import { eq } from "drizzle-orm";
import type { AssetValues } from "./asset-rules";
import type { Tx } from "./db/client";
import { asset } from "./db/schema";

export async function insertAsset(tx: Tx, unitId: number, leaderId: number, v: AssetValues) {
  const [row] = await tx
    .insert(asset)
    .values({
      unitId,
      troopId: v.troopId,
      name: v.name,
      kind: v.kind,
      quantity: v.quantity,
      location: v.location,
      note: v.note,
      savedBy: leaderId,
    })
    .returning({ id: asset.id });
  return row?.id as number;
}

export async function updateAsset(tx: Tx, id: number, leaderId: number, v: AssetValues) {
  await tx
    .update(asset)
    .set({
      troopId: v.troopId,
      name: v.name,
      kind: v.kind,
      quantity: v.quantity,
      location: v.location,
      note: v.note,
      savedBy: leaderId,
      savedAt: new Date(),
    })
    .where(eq(asset.id, id));
}

export async function saveQuantity(tx: Tx, id: number, leaderId: number, quantity: number) {
  await tx
    .update(asset)
    .set({ quantity, savedBy: leaderId, savedAt: new Date() })
    .where(eq(asset.id, id));
}
