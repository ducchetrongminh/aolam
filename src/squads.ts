import type { BRANCHES, GENDERS, SQUAD_KINDS } from "./db/schema";

export type Branch = (typeof BRANCHES)[number];
export type Gender = (typeof GENDERS)[number];
export type SquadKind = (typeof SQUAD_KINDS)[number];

export const SQUAD_LABEL: Record<SquadKind, string> = { doi: "Đội", chung: "Chúng", dan: "Đàn" };

/**
 * Kinds a new group of a Đoàn may have (spec 001): Đàn in Đồng; in Thiếu and Thanh, Đội for a
 * Nam Đoàn, Chúng for a Nữ Đoàn, and the person chooses in a Chung Đoàn.
 */
export function squadKindsFor(branch: Branch, gender: Gender): SquadKind[] {
  if (branch === "dong") return ["dan"];
  if (gender === "nam") return ["doi"];
  if (gender === "nu") return ["chung"];
  return ["doi", "chung"];
}

/** Kind of an existing group after its Đoàn's gender changes: Nam → Đội, Nữ → Chúng, Chung → unchanged. */
export function kindAfterGender(kind: SquadKind, gender: Gender): SquadKind {
  if (kind === "dan" || gender === "chung") return kind;
  return gender === "nam" ? "doi" : "chung";
}

/** "Thêm Đội", "Thêm Đội hoặc Chúng", "Thêm Đàn". */
export const addLabel = (branch: Branch, gender: Gender) =>
  `Thêm ${squadKindsFor(branch, gender)
    .map((k) => SQUAD_LABEL[k])
    .join(" hoặc ")}`;

/** What a Đoàn calls its groups: "Đàn", "Đội", "Chúng" or "Đội/Chúng" (Chung Đoàn of Thiếu, Thanh). */
export const squadNoun = (branch: Branch, gender: Gender) =>
  squadKindsFor(branch, gender)
    .map((k) => SQUAD_LABEL[k])
    .join("/");

/** Genders a Đoàn can change to (PO, 08/12/2026): Nam ↔ Nữ directly is not offered, only via Chung. */
export const genderChoices = (current: Gender): Gender[] =>
  current === "chung" ? ["chung", "nam", "nu"] : [current, "chung"];
