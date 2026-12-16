import type { Roles } from "./unit";

// Phân quyền 7 chức vụ cấp đơn vị GĐPT:
// - Tất cả 7 chức vụ đều được XEM toàn bộ 8 mục chung + Thu chi, và đẩy ảnh/tệp lên Tệp.
// - Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó: CHỈ XEM, không sửa hay can thiệp.
// - Thư ký (tạm kiêm Quản trị viên): Sổ danh bộ (Đoàn sinh + Huynh trưởng), Văn thư đơn vị,
//   Hoạt động (chính trong quý/năm & dự kiến), và quản trị hệ thống. KHÔNG sửa Khí mãnh & Thu chi.
// - Thủ quỹ: Khí mãnh đơn vị (+ xem tổng hợp các Đoàn) và Thu chi (quỹ hiện còn + trang sự kiện).
// - Đoàn trưởng / Đoàn phó / Giao tạm: chỉnh sửa 5 mục của đúng Đoàn mình phụ trách
//   (Danh sách [thêm/sửa/bỏ/xóa], Điểm danh, Tu học, Khí mãnh Đoàn, Văn thư Đoàn).

/** Quản trị cơ cấu đơn vị (tạo/sửa/xóa Đoàn, xóa Đội/Chúng/Đàn): Thư ký / Quản trị viên. */
export const canManageStructure = (roles: Roles) => roles.isSecretary;

/** Chỉnh sửa Sổ danh bộ (Đoàn sinh chi tiết + mã định danh, trang Huynh trưởng): Thư ký / Quản trị viên. */
export const canManageDirectory = (roles: Roles) => roles.isSecretary;

/** Thêm Đoàn sinh: Thư ký (Sổ danh bộ) hoặc Đoàn trưởng/Đoàn phó (vào đúng Đoàn mình). */
export const canAddMember = (roles: Roles) =>
  roles.isSecretary || roles.troopsInCharge.length > 0;

/** Sửa hồ sơ Đoàn sinh, tạo/đổi tên Đội/Chúng/Đàn: Thư ký hoặc Đoàn trưởng/Đoàn phó của Đoàn đó. */
export const canEditMember = (roles: Roles, troopId: number | null) =>
  roles.isSecretary || (troopId !== null && roles.troopsInCharge.includes(troopId));

/** Xóa hẳn Đoàn sinh: Thư ký hoặc Đoàn trưởng/Đoàn phó của đúng Đoàn đó. */
export const canDeleteMember = (roles: Roles, troopId: number | null) =>
  roles.isSecretary || (troopId !== null && roles.troopsInCharge.includes(troopId));

/** Chuyển Đoàn cho Đoàn sinh: Thư ký / Quản trị viên. */
export const canTransfer = (roles: Roles) => roles.isSecretary;

/** Điểm danh hằng tuần của một Đoàn: Đoàn trưởng / Đoàn phó phụ trách Đoàn đó. */
export const canEditRollCall = (roles: Roles, troopId: number) =>
  roles.troopsInCharge.includes(troopId);

/** Chương trình tu học của một Đoàn: Đoàn trưởng / Đoàn phó phụ trách Đoàn đó. */
export const canEditStudyLesson = (roles: Roles, troopId: number) =>
  roles.troopsInCharge.includes(troopId);

/** Ghi sĩ số tuần: Thư ký (tổng hợp đơn vị) hoặc Đoàn trưởng/Đoàn phó (Đoàn mình). */
export const canEditHeadcount = (roles: Roles) =>
  roles.isSecretary || roles.troopsInCharge.length > 0;

/** Sửa từng dòng sĩ số (troopId === null: hàng Ban Thường vụ do Thư ký ghi). */
export const canEditHeadcountTroop = (roles: Roles, troopId: number | null) =>
  canEditMember(roles, troopId);

/**
 * Khí mãnh:
 * - Cả đơn vị (`troopId === null`): CHỈ Thủ quỹ.
 * - Của Đoàn (`troopId !== null`): CHỈ Đoàn trưởng / Đoàn phó của Đoàn đó.
 * (Thư ký, Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó chỉ xem.)
 */
export const canEditAsset = (roles: Roles, troopId: number | null) =>
  troopId === null ? roles.isTreasurer : roles.troopsInCharge.includes(troopId);

/** Thu chi (quỹ hiện còn & mở trang thu chi sự kiện): CHỈ Thủ quỹ chỉnh sửa; tất cả chức vụ đều xem. */
export const canManageFinance = (roles: Roles) => roles.isTreasurer;

/**
 * Văn thư:
 * - Cả đơn vị (`troopId === null`): CHỈ Thư ký (Báo cáo, Kế hoạch, Văn thư đến/đi, Biên bản cuộc họp).
 * - Của Đoàn (`troopId !== null`): CHỈ Đoàn trưởng / Đoàn phó của Đoàn đó (Báo cáo, Kế hoạch, Thông báo).
 */
export const canEditDocument = (roles: Roles, troopId: number | null) =>
  troopId === null ? roles.isSecretary : roles.troopsInCharge.includes(troopId);

/** Tạo / sửa hoạt động chính trong quý, năm và dự kiến: CHỈ Thư ký. */
export const canManageActivity = (roles: Roles) => roles.isSecretary;

/** Xóa hoạt động: CHỈ Thư ký. */
export const canDeleteActivity = (roles: Roles) => roles.isSecretary;

/** Điểm danh tham gia hoạt động: Thư ký (toàn bộ) hoặc Đoàn trưởng/Đoàn phó (Đoàn sinh Đoàn mình). */
export const canTakeActivityAttendance = (roles: Roles) =>
  roles.isSecretary || roles.troopsInCharge.length > 0;

/** Đánh dấu tham gia hoạt động cho một người cụ thể. */
export const canEditActivityPerson = (
  roles: Roles,
  person: { kind: "doan_sinh" | "huynh_truong"; troopId: number | null },
) =>
  roles.isSecretary ||
  (person.kind === "doan_sinh" &&
    person.troopId !== null &&
    roles.troopsInCharge.includes(person.troopId));
