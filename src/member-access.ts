import type { Roles } from "./unit";

// Role & troop scope rules:
// - Ban Thường vụ (Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ) & Quản trị viên (`isManager`):
//   full visibility and management across all Đoàn in the unit.
// - Đoàn trưởng / Đoàn phó / Giao tạm (`troopsInCharge`):
//   may adjust only data belonging to their assigned Đoàn; never modify other Đoàn or unit-wide records.
// Every POST checks these helpers before writing; buttons are rendered only when the same helper allows it.

/** Delete Đoàn sinh; create, rename, delete Đoàn; delete Đội/Chúng/Đàn: Thường vụ, Quản trị viên. */
export const canManageStructure = (roles: Roles) => roles.isManager;

/** Add a Đoàn sinh: Thường vụ (any Đoàn) or Huynh trưởng in charge of at least one Đoàn (own Đoàn only). */
export const canAddMember = (roles: Roles) => roles.isManager || roles.troopsInCharge.length > 0;

/** Edit/add a Đoàn sinh of a Đoàn, create and rename its groups, take its roll call: manager or in charge of that Đoàn. */
export const canEditMember = (roles: Roles, troopId: number | null) =>
  roles.isManager || (troopId !== null && roles.troopsInCharge.includes(troopId));

/** Chuyển Đoàn: Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên. */
export const canTransfer = (roles: Roles) => roles.canGrantKeyRoles;

/** Record/edit weekly headcount: Thường vụ (all Đoàn + BTV) or Huynh trưởng in charge (own Đoàn only). */
export const canEditHeadcount = (roles: Roles) =>
  roles.isManager || roles.troopsInCharge.length > 0;

/** Edit a specific Đoàn row in weekly headcount (`troopId === null` is Ban Thường vụ: managers only). */
export const canEditHeadcountTroop = (roles: Roles, troopId: number | null) =>
  canEditMember(roles, troopId);

/**
 * Khí mãnh (spec 011): add, change quantity, edit, delete an asset of that Thuộc về. `troopId`
 * null = Cả đơn vị: managers only. Huynh trưởng in charge of a Đoàn: that Đoàn's assets.
 */
export const canEditAsset = (roles: Roles, troopId: number | null) => canEditMember(roles, troopId);

/** Create, edit, or delete a unit-wide hoạt động: Thường vụ, Quản trị viên. */
export const canManageActivity = (roles: Roles) => roles.isManager;

/** Delete a hoạt động with its attendance: Thường vụ, Quản trị viên. */
export const canDeleteActivity = (roles: Roles) => roles.isManager;

/** Record attendance on a hoạt động: Thường vụ (everyone + guests) or Đoàn leader (own Đoàn's Đoàn sinh only). */
export const canTakeActivityAttendance = (roles: Roles) =>
  roles.isManager || roles.troopsInCharge.length > 0;

/** Whether the caller may toggle attendance for a specific person on a hoạt động. */
export const canEditActivityPerson = (
  roles: Roles,
  person: { kind: "doan_sinh" | "huynh_truong"; troopId: number | null },
) =>
  roles.isManager ||
  (person.kind === "doan_sinh" &&
    person.troopId !== null &&
    roles.troopsInCharge.includes(person.troopId));
