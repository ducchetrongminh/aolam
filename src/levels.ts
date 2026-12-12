// Bậc học and trại huấn luyện of a Đoàn sinh, in the order of NQ V.24 and NQ V.25. The database
// has one pair of columns per bậc and per camp (a camp: date and result) (plan 001, "Quá trình tu học"), generated from
// these lists, so adding a bậc later is a list entry plus one migration.
export const BRANCH_CODES = ["dong", "thieu", "thanh"] as const;
export type BranchCode = (typeof BRANCH_CODES)[number];

export const LEVELS = [
  // Ngành Đồng
  { code: "mo_mat", label: "Mở Mắt", branch: "dong" },
  { code: "canh_mem", label: "Cánh Mềm", branch: "dong" },
  { code: "chan_cung", label: "Chân Cứng", branch: "dong" },
  { code: "tung_bay", label: "Tung Bay", branch: "dong" },
  // Ngành Thiếu
  { code: "huong_thien", label: "Hướng Thiện", branch: "thieu" },
  { code: "so_thien", label: "Sơ Thiện", branch: "thieu" },
  { code: "trung_thien", label: "Trung Thiện", branch: "thieu" },
  { code: "chanh_thien", label: "Chánh Thiện", branch: "thieu" },
  // Ngành Thanh
  { code: "hoa", label: "Hòa", branch: "thanh" },
  { code: "minh", label: "Minh", branch: "thanh" },
  { code: "kien", label: "Kiến", branch: "thanh" },
  { code: "truc", label: "Trực", branch: "thanh" },
] as const;
export type LevelCode = (typeof LEVELS)[number]["code"];

export const CAMPS = [
  { code: "tuyet_son", label: "Tuyết Sơn", branch: "dong" },
  { code: "anoma_ni_lien", label: "Anoma – Ni Liên", branch: "thieu" },
  { code: "tu_dat_da_ty_xa_khu", label: "Tu Đạt Đa – Tỳ Xá Khư", branch: "thanh" },
] as const;
export type CampCode = (typeof CAMPS)[number]["code"];

export const LEVEL_CODES = LEVELS.map((l) => l.code) as unknown as readonly [
  LevelCode,
  ...LevelCode[],
];
export const levelLabel = (code: string) => LEVELS.find((l) => l.code === code)?.label ?? code;
export const isLevel = (v: unknown): v is LevelCode => LEVELS.some((l) => l.code === v);

/** Position in the NQ V.24 list (ties between bậc of the same date go to the later one). */
export const levelOrder = (code: LevelCode) => LEVELS.findIndex((l) => l.code === code);

export const levelsOf = (branch: BranchCode) => LEVELS.filter((l) => l.branch === branch);

/** The bậc a new Đoàn sinh starts at: the smallest of the ngành (Mở Mắt, Hướng Thiện, Hòa). */
export const smallestLevel = (branch: BranchCode): LevelCode =>
  (levelsOf(branch)[0] as { code: LevelCode }).code;

/** The bậc after `code` in its ngành; none after Tung Bay, Chánh Thiện, Trực. */
export function nextLevel(code: LevelCode): LevelCode | undefined {
  const i = levelOrder(code);
  const n = LEVELS[i + 1];
  return n && n.branch === LEVELS[i]?.branch ? n.code : undefined;
}

// Column names, written once so schema, rules and screens agree.
export const levelOnCol = (code: LevelCode) => `lv_${code}_on` as const;
export const levelExamCol = (code: LevelCode) => `lv_${code}_exam_on` as const;
export const campOnCol = (code: CampCode) => `camp_${code}_on` as const;
export const campPassedCol = (code: CampCode) => `camp_${code}_passed` as const;
export const levelDecisionCol = (code: LevelCode) => `lv_${code}_decision_no` as const;
export const campDecisionCol = (code: CampCode) => `camp_${code}_decision_no` as const;

// Huynh trưởng's own training (spec 009, ADR 0019): four bậc and four camps, each a date and a
// decision number. Kept apart from `LEVELS`, so the Đoàn sinh rules (`suggestLevel`, ngành) are
// untouched; the Đoàn sinh-era bậc and camps of a Huynh trưởng use the `LEVELS` columns.
export const LEADER_LEVELS = [
  { code: "kien", label: "Kiên" },
  { code: "tri", label: "Trì" },
  { code: "dinh", label: "Định" },
  { code: "luc", label: "Lực" },
] as const;
export type LeaderLevelCode = (typeof LEADER_LEVELS)[number]["code"];

export const LEADER_CAMPS = [
  { code: "loc_uyen", label: "Lộc Uyển" },
  { code: "a_duc_son", label: "A Dục Sơn" },
  { code: "huyen_trang", label: "Huyền Trang" },
  { code: "van_hanh", label: "Vạn Hạnh" },
] as const;
export type LeaderCampCode = (typeof LEADER_CAMPS)[number]["code"];

export const leaderLevelOnCol = (code: LeaderLevelCode) => `leader_lv_${code}_on` as const;
export const leaderLevelDecisionCol = (code: LeaderLevelCode) =>
  `leader_lv_${code}_decision_no` as const;
export const leaderCampOnCol = (code: LeaderCampCode) => `leader_camp_${code}_on` as const;
export const leaderCampDecisionCol = (code: LeaderCampCode) =>
  `leader_camp_${code}_decision_no` as const;
