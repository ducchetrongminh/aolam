# Plan 024: Extended member directory and asset overview

## Data model
- No database migrations required: `family_register_no`, `bhd_register_no`, `birth_date`, `address`, `guardian_phone`, and `leader_lv_*_on` already exist on `member` (spec 001, spec 009).

## Changes
1. **`src/doan-sinh.tsx`:**
   - Append four optional columns to `COLUMNS`: `so-gia-dinh` (Số danh bộ Gia đình), `so-bhd` (Số danh bộ BHD), `ngay-sinh` (Ngày sinh), and `dia-chi` (Địa chỉ), keeping `DEFAULT_COLUMNS` and default list view unchanged.
   - Extend search filtering in `GET /doan-sinh` to match `familyRegisterNo`, `bhdRegisterNo`, `guardianPhone` (raw folded text and stripped digit substring when the query has >= 3 digits), and update the search placeholder/aria-label.
2. **`src/leaders.tsx`:**
   - Query `familyRegisterNo`, `bhdRegisterNo`, `address`, and `leader_lv_*_on` alongside existing leader fields for `GET /huynh-truong`.
   - Compute each leader's highest achieved Huynh trưởng bậc (`Bậc Kiên`..`Bậc Lực`).
   - Add mobile-safe search bar (`?q=`) and desktop List/Table view toggle (`?dang=ds|bang`, cookie `ht-dang`, defaulting to `ds`). Mobile (`< 768px`) always shows the existing vertical list.
   - Preserve exact profile link permissions (`u.roles.isManager || mine`).
3. **`src/assets.tsx`:**
   - Extend `tabOf` to recognize `?doan=tong-hop` as `"all"` while keeping missing/unknown values falling back to `null` (`Cả đơn vị`).
   - Add a `Tổng hợp` tab showing all unit and Đoàn assets grouped by `Loại`, displaying a clickable `Thuộc về` badge/column linking to each asset's scope tab, and showing `Sửa` per row only when `canEditAsset(roles, r.troopId)` holds.
   - Add desktop List/Table toggle (`?dang=ds|bang`, cookie `km-dang`, defaulting to `bang` so inline batch editing on scope tabs works unchanged). Mobile (`< 768px`) always renders cards.
   - Keep `min-h-12`, `>= 16px` text, and mobile-safe filter toolbar stacking.
