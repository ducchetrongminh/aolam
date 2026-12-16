# Áo Lam — Nhánh `feat/doan-workspace-tu-hoc-van-thu`

Nhánh phát triển các tính năng và cải tiến chung áp dụng cho **toàn bộ các đơn vị Gia Đình Phật Tử** hoạt động trên hệ thống **Áo Lam** (đóng góp bởi **Trần Lê Bảo Cường / `@tranlebaocuong`**), dựa trên `main` (`056749d`).

---

## Tài liệu Spec & Plan kèm theo (`docs/specs/`)

| Spec | Nội dung | Tài liệu |
|---|---|---|
| **018** | Đăng ký/đăng nhập email + mật khẩu (PBKDF2-SHA256) và địa giới hành chính 2025–2026 | `docs/specs/018-password-auth-and-admin-units/` |
| **019** | Phân cấp 7 chức vụ đơn vị & thanh điều hướng theo chức vụ có `Trang chủ` | `docs/specs/019-role-hierarchy-and-navigation/` |
| **020** | Chương trình **Tu học** theo bậc/ngành và **Văn thư** (Đơn vị & Đoàn) | `docs/specs/020-tu-hoc-and-van-thu/` |
| **021** | **Sổ danh bộ** chi tiết (2 tab ĐS & HT) và **Khí mãnh tổng hợp toàn đơn vị** | `docs/specs/021-so-danh-bo-and-asset-overview/` |
| **022** | **Thu chi** đơn vị (`Quỹ hiện còn` mặc định + mở trang sổ sự kiện) | `docs/specs/022-finance-book-thu-chi/` |
| **023** | Kế hoạch & câu hỏi mở thiết lập **môi trường Staging** (chưa triển khai, chờ duyệt) | `docs/specs/023-staging-environment/` |

---

## Tóm tắt các tính năng & cải tiến mới trên nhánh này

### 1. Cập nhật đơn vị hành chính Việt Nam 2 cấp (2025–2026)
- **Migration**: `drizzle/0040_admin_units_update.sql`
- Cập nhật danh mục 34 đơn vị hành chính cấp tỉnh (9 Thành phố + 25 Tỉnh), cập nhật 22 xã lên phường theo Quyết định 19/2025/QĐ-TTg và các Nghị quyết Quốc hội năm 2026, chuẩn hóa NFC và sửa mã Xã Ia Mơ (`23737 → 23938`).

### 2. Đăng ký & đăng nhập bằng Email + Mật khẩu (song song với Google)
- **Migration**: `drizzle/0041_user_credential.sql`
- **Tệp chính**: `src/password.ts`, `src/auth.tsx`, `src/home.tsx`
- Bổ sung `/dang-ky` và `/dang-nhap` dùng Email + Mật khẩu (băm PBKDF2-SHA256); `aolam_app` chỉ thao tác qua hàm `SECURITY DEFINER`.

### 3. Phân cấp 7 chức vụ đơn vị & thanh điều hướng có `Trang chủ`
- **Tệp chính**: `src/member-access.ts`, `src/layout.tsx`, `src/unit.tsx`, `src/unit-home-view.tsx`, `src/leaders.tsx`, `src/positions.tsx`, `src/doan-sinh-actions.tsx`
- **Quyền xem chung & Tệp**: Tất cả 7 chức vụ đang sinh hoạt đều xem được toàn bộ 8 mục chung + Thu chi + Sổ danh bộ và có quyền tải ảnh/tệp lên `Tệp`.
- **Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó**: chỉ xem (read-only), không can thiệp sửa số liệu nghiệp vụ.
- **Thư ký** (tạm kiêm quản trị viên): quản trị đơn vị, **Sổ danh bộ** (ĐS & HT), **Văn thư đơn vị**, **Hoạt động**; thanh nav `Trang chủ · Sổ danh bộ · Văn thư · Hoạt động`.
- **Thủ quỹ**: **Khí mãnh tổng hợp** (sửa khí mãnh cả đơn vị) và **Thu chi**; thanh nav `Trang chủ · Khí mãnh tổng · Thu chi`.
- **Đoàn trưởng / Đoàn phó / Giao tạm**: quản lý 5 chức năng của đúng Đoàn mình phụ trách (**Danh sách** gồm thêm/sửa/cho nghỉ/xóa Đoàn sinh, **Điểm danh**, **Tu học**, **Khí mãnh Đoàn**, **Văn thư Đoàn**); thanh nav `Trang chủ · Danh sách · Điểm danh · Tu học · Khí mãnh · Văn thư` (chỉ hiện menu chọn Đoàn khi kiêm ≥ 2 Đoàn).
- Máy tính: thanh nav căn giữa ngang hàng tên đơn vị; Điện thoại (`< 768px`): ghim dưới đáy màn hình.

### 4. Các phân hệ mới & cải tiến bảng ngang
- **Chương trình tu học** (`drizzle/0042_study_lesson.sql`, `src/tu-hoc-page.tsx`): lịch học theo từng bậc của đúng ngành Đoàn, bộ lọc bậc thu gọn mặc định (`#level-menu`), đổi nhanh `Chưa học / Đã học`.
- **Sổ Văn thư** (`drizzle/0043_troop_document.sql`, `drizzle/0044_finance_and_doc_kinds.sql`, `src/van-thu.tsx`): phân loại riêng cho đơn vị (`Báo cáo, Kế hoạch, Văn thư đến, Văn thư đi, Biên bản cuộc họp`) và Đoàn (`Báo cáo, Kế hoạch, Thông báo`).
- **Sổ danh bộ** (`src/so-danh-bo.tsx`): 2 tab riêng cho **Đoàn sinh** (kèm mã định danh / số danh bộ) và **Huynh trưởng**.
- **Khí mãnh tổng hợp** (`src/assets.tsx`): tab mặc định `Tổng hợp toàn đơn vị` gộp khí mãnh đơn vị + các Đoàn kèm cột `Thuộc về` và tìm kiếm không dấu tiếng Việt.
- **Thu chi** (`drizzle/0044_finance_and_doc_kinds.sql`, `src/thu-chi.tsx`): 1 trang sổ chính `Quỹ hiện còn` + mở thêm các trang sự kiện (`Trại hè`, `Phật đản`...), mọi chức vụ xem minh bạch, chỉ Thủ quỹ chỉnh sửa.
- **UX/UI & Accessibility**: bảng ngang đồng bộ, thang cỡ chữ hài hòa (`src/styles.css`), canh giữa chữ trong toàn bộ nút/tab, vùng bấm `>= 40px` và đầy đủ `aria-label`.

---

## Migrations mới cần chạy

Chạy `npm run db:migrate` với `MIGRATE_DATABASE_URL` (`aolam_owner`) để áp dụng 5 migration:
1. `0040_admin_units_update.sql`
2. `0041_user_credential.sql`
3. `0042_study_lesson.sql`
4. `0043_troop_document.sql`
5. `0044_finance_and_doc_kinds.sql`

---

## Development (Node 22, PostgreSQL 16)

```bash
npm ci
docker compose up -d db   # or: createdb aolam && psql -f docker/roles.sql
npm run db:migrate
npm run typecheck && npm run lint && npm test && npm run e2e -- --trace off
npm run dev               # http://localhost:8787, needs DATABASE_URL (see playwright.config.ts)
```

- Migrations run as `aolam_owner` (`MIGRATE_DATABASE_URL`), the app and tests as `aolam_app` (`DATABASE_URL`).
- Local login without Google: `TEST_LOGIN=1` enables `/dang-nhap-thu-nghiem?email=…`.
- On Windows, set `TZ=UTC` before running `npx vitest run` so PostgreSQL `date` columns do not shift by local timezone offset.
