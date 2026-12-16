# Áo Lam — Nhánh `feat/doan-workspace-tu-hoc-van-thu`

Nhánh phát triển các tính năng và cải tiến chung áp dụng cho **toàn bộ các đơn vị Gia Đình Phật Tử** hoạt động trên hệ thống **Áo Lam** (đóng góp bởi **Trần Lê Bảo Cường / `@tranlebaocuong`**), dựa trên `main` (`056749d`).

---

## Các tính năng & cải tiến mới trên nhánh này

### 1. Cập nhật đơn vị hành chính Việt Nam 2 cấp (2025–2026)
- **Migration**: `drizzle/0040_admin_units_update.sql`
- Cập nhật danh mục 34 đơn vị hành chính cấp tỉnh (9 Thành phố + 25 Tỉnh), cập nhật 22 xã lên phường theo Quyết định 19/2025/QĐ-TTg và các Nghị quyết Quốc hội năm 2026 (`30/2026/QH16`, `36/2026/QH16`, `39/2026/QH16`, `388/NQ-UBTVQH16`), chuẩn hóa NFC và sửa mã Xã Ia Mơ (`23737 → 23938`).

### 2. Đăng ký & đăng nhập bằng Email + Mật khẩu (song song với Google)
- **Migration**: `drizzle/0041_user_credential.sql`
- **Tệp chính**: `src/password.ts`, `src/auth.tsx`, `src/home.tsx`
- Bổ sung trang `/dang-ky` và `/dang-nhap` dùng Email + Mật khẩu (băm PBKDF2-SHA256).
- Bảng `user_credential` tách biệt quyền `owner-only`; ứng dụng (`aolam_app`) chỉ gọi qua 2 hàm `SECURITY DEFINER` (`credential_create`, `credential_hash`) để bảo đảm cô lập dữ liệu và an toàn mật khẩu.

### 3. Siết chặt phân quyền Ban Thường vụ ↔ Huynh trưởng Đoàn
- **Tệp chính**: `src/member-access.ts`, `src/headcount.tsx`, `src/activity.tsx`, `src/doan-sinh-form.tsx`
- **Ban Thường vụ** (Gia Trưởng, Liên Đoàn Trưởng, Liên Đoàn Phó, Thủ quỹ, Thư ký, Quản trị viên): theo dõi và quản lý toàn bộ hoạt động của tất cả các Đoàn.
- **Đoàn trưởng / Đoàn phó**: chỉ điều chỉnh thông tin thuộc Đoàn mình phụ trách; không thể thêm/sửa/xóa hay điểm danh dữ liệu của Đoàn khác.

### 4. Không gian làm việc 5 mục cho Đoàn & Bộ chuyển đa chức vụ
- **Tệp chính**: `src/unit.tsx`, `src/layout.tsx`, `src/unit-home-view.tsx`, `src/troops.tsx`
- Thanh điều hướng 5 mục chính dành cho không gian Đoàn: **Danh sách · Điểm danh · Tu học · Khí mãnh · Văn thư**:
  - **Máy tính**: căn giữa ngang hàng tên đơn vị trên thanh tiêu đề (tự tách 2 dòng gọn trên cửa sổ hẹp `768px–1023px`, không chồng chữ).
  - **Điện thoại (`< 768px`)**: ghim dưới đáy màn hình để dễ thao tác bằng ngón cái.
- **Bộ chuyển chế độ cho người kiêm nhiều chức vụ** (`POST /don-vi/:unit/che-do`, lưu cookie `ui_scope_<unitId>` chỉ phục vụ giao diện; phân quyền thật luôn kiểm tra lại từ PostgreSQL trên mỗi request):
  - Ban Thường vụ kiêm Đoàn trưởng/Đoàn phó (hoặc cần xem nhanh bất kỳ Đoàn nào): chuyển 1 chạm giữa **Ban Thường vụ (Toàn đơn vị)** và từng Đoàn.
  - Huynh trưởng phụ trách từ 2 Đoàn trở lên: chuyển nhanh qua lại giữa các Đoàn mình phụ trách.

### 5. Đồng bộ bảng ngang & bổ sung 2 phân hệ mới (Chương trình tu học + Sổ Văn thư)
- **Danh sách Đoàn sinh** (`src/doan-sinh.tsx`): mặc định chế độ **bảng ngang** trên mọi kích thước màn hình, sửa lỗi khung lọc che bảng, nút **Thêm** tự chọn sẵn đúng Đoàn đang xem.
- **Điểm danh** (`src/roll-call.tsx`): chuyển trang tổng quan và trang điểm danh Đoàn sang **bảng ngang** (`STT · Họ và tên · Đội/Chúng/Đàn · Trạng thái`), thêm thanh chuyển tuần ngay trong trang Đoàn.
- **Chương trình tu học** (`drizzle/0042_study_lesson.sql`, `src/tu-hoc-page.tsx`): theo dõi **lịch học các bậc** theo đúng ngành của từng Đoàn (Đồng: *Mở Mắt, Cánh Mềm, Chân Cứng, Tung Bay*; Thiếu: *Hướng Thiện, Sơ Thiện, Trung Thiện, Chánh Thiện*; Thanh: *Hòa, Minh, Kiến, Trực*), menu chọn bậc thu gọn mặc định hiển thị tất cả.
- **Khí mãnh** (`src/assets.tsx`): hiển thị **bảng ngang** trên mọi màn hình và gom gọn tab theo Đoàn đang mở.
- **Sổ Văn thư** (`drizzle/0043_troop_document.sql`, `src/van-thu.tsx`): lưu công văn đến/đi, biên bản, kế hoạch, quyết định theo từng Đoàn và cả đơn vị (bảng ngang, lọc theo loại, đổi trạng thái 1 chạm), đồng thời giữ liên kết sang kho tệp Google Drive (`/tep`).

### 6. Tinh chỉnh thang cỡ chữ & thẩm mĩ giao diện
- **Tệp chính**: `src/styles.css`, `src/layout.tsx`, `src/unit-home-view.tsx`
- Chuẩn hóa thang cỡ chữ gọn gàng (`14px` cho nội dung/bảng, `13px` cho nút/nhãn phụ, `20px` cho tên đơn vị trên thanh tiêu đề, `28px` cho tiêu đề chính) và giảm chiều cao nút/ô nhập xuống `40px`.

---

## Migrations mới cần chạy

Khi chuyển sang nhánh này, chạy `npm run db:migrate` với `MIGRATE_DATABASE_URL` (`aolam_owner`) để áp dụng 4 migration:
1. `0040_admin_units_update.sql`
2. `0041_user_credential.sql`
3. `0042_study_lesson.sql`
4. `0043_troop_document.sql`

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
- New migration: edit `src/db/schema.ts`, then `npx drizzle-kit generate` (`--custom` for SQL functions).
- Local login without Google: `TEST_LOGIN=1` enables `/dang-nhap-thu-nghiem?email=…`.
- On Windows, set `TZ=UTC` before running `npx vitest run` so PostgreSQL `date` columns do not shift by local timezone offset.
