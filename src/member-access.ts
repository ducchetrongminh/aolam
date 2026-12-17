import type { Roles } from "./unit";

// Spec 001 "Quyền", mapped onto plan 002's three facts. Every POST calls one of these before it
// reads the body; buttons are drawn only when the same helper says yes.

/** Add or delete Đoàn sinh; create, rename, delete Đoàn; delete Đội/Chúng/Đàn: Thường vụ, Quản trị viên. */
export const canManageStructure = (roles: Roles) => roles.isManager;

/** Edit a Đoàn sinh of a Đoàn, create and rename its groups: a manager, or in charge of that Đoàn. */
export const canEditMember = (roles: Roles, troopId: number | null) =>
  roles.isManager || (troopId !== null && roles.troopsInCharge.includes(troopId));

/** Chuyển Đoàn: Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên. */
export const canTransfer = (roles: Roles) => roles.canGrantKeyRoles;

/**
 * Khí mãnh (spec 011): add, change quantity, edit, delete an asset of that Thuộc về. `troopId`
 * null = Cả đơn vị: managers only. Huynh trưởng in charge of a Đoàn: that Đoàn's assets.
 */
export const canEditAsset = (roles: Roles, troopId: number | null) => canEditMember(roles, troopId);
/** Delete a hoạt động with its attendance (spec 012): Thường vụ, Quản trị viên. Everything else is open to every Huynh trưởng. */
export const canDeleteActivity = (roles: Roles) => roles.isManager;

/** Chương trình tu học (spec 021): add, edit, change status, delete a lesson of that Đoàn. */
export const canEditStudyLesson = (roles: Roles, troopId: number) => canEditMember(roles, troopId);

/** Văn thư (spec 022): `troopId` null = Cả đơn vị (managers only); Đoàn = managers or in charge of that Đoàn. */
export const canEditDocument = (roles: Roles, troopId: number | null) =>
  canEditMember(roles, troopId);
