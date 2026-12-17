import type { Roles } from "./unit";

// Spec 001 "Quyền", mapped onto plan 002's three facts. Every POST calls one of these before it
// reads the body; buttons are drawn only when the same helper says yes.

/** Create, rename, delete Đoàn; delete Đội/Chúng/Đàn: Thường vụ, Quản trị viên. */
export const canManageStructure = (roles: Roles) => roles.isManager;

/** Add a Đoàn sinh: Thường vụ / QTV (any Đoàn) or in charge of at least one Đoàn (own Đoàn only). */
export const canAddMember = (roles: Roles) => roles.isManager || roles.troopsInCharge.length > 0;

/** Edit a Đoàn sinh of a Đoàn, create and rename its groups: a manager, or in charge of that Đoàn. */
export const canEditMember = (roles: Roles, troopId: number | null) =>
  roles.isManager || (troopId !== null && roles.troopsInCharge.includes(troopId));

/** Delete a Đoàn sinh for good: a manager, or in charge of that Đoàn (amendment 17/12/2026). */
export const canDeleteMember = (roles: Roles, troopId: number | null) =>
  canEditMember(roles, troopId);

/** Chuyển Đoàn: Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên. */
export const canTransfer = (roles: Roles) => roles.canGrantKeyRoles;

/**
 * Khí mãnh (spec 011): add, change quantity, edit, delete an asset of that Thuộc về. `troopId`
 * null = Cả đơn vị: managers only. Huynh trưởng in charge of a Đoàn: that Đoàn's assets.
 */
export const canEditAsset = (roles: Roles, troopId: number | null) => canEditMember(roles, troopId);
/** Delete a hoạt động with its attendance (spec 012): Thường vụ, Quản trị viên. Everything else is open to every Huynh trưởng. */
export const canDeleteActivity = (roles: Roles) => roles.isManager;
