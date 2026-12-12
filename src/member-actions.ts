// Rules of the small Đoàn sinh actions, shared by the web pages and the AI tools (spec 017 T4): one
// place, so a tool never has its own copy. Pure: no database, no request.
import type { squad, troop } from "./db/schema";

type Troop = typeof troop.$inferSelect;
type Squad = typeof squad.$inferSelect;

export type Status = "active" | "inactive" | "transferred";
/** The web's button values → status. */
export const STATUS_FROM = {
  nghi: "inactive",
  "chuyen-di": "transferred",
  "sinh-hoat": "active",
} as const;

/** What to write for a new status: leaving gives up a trưởng/phó role, so the group can name another. */
export const statusSet = (status: Status) =>
  status === "active" ? { status } : { status, squadRole: null };

/** Groups of the new Đoàn the member may join: Đội for nam, Chúng for nữ, any Đàn (AC E10). */
export const squadFits = (s: Squad, gender: string | null) =>
  s.kind === "dan" || (s.kind === "doi" ? gender === "nam" : gender === "nu");

/** Chuyển Đoàn goes only to a Đoàn of the member's gender or a Chung one (PO, 08/12/2026; AC E14). */
export const troopFits = (t: Troop, gender: string | null) =>
  t.gender === "chung" || t.gender === gender;
