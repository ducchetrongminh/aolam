# Spec 020: Administrative units 2026 patch (Cập nhật danh mục hành chính 2026)

Trạng thái: Draft
Liên quan: spec 002 (`drizzle/0007_admin_units_data.sql`, địa bàn đơn vị); `docs/constitution.md` II, VII.

## Tại sao
Danh mục hành chính 2 cấp nạp ở `drizzle/0007_admin_units_data.sql` (theo `vietnam-address-database@1.0.0`,
từ Nghị quyết 202/2025/QH15) đã có ghi chú ngay trong tệp migration rằng cần đối chiếu với danh mục chính thức
và cập nhật bằng migration mới khi có điều chỉnh. Đến năm 2026 có một số thay đổi và sai khác cần vá:
- 28 tỉnh chưa có tiền tố `Tỉnh ` thống nhất theo Quyết định 19/2025/QĐ-TTg (hiệu lực 01/07/2025).
- Ba tỉnh lên thành phố trực thuộc trung ương và 22 xã nâng cấp lên phường trong năm 2026:
  - Nghị quyết 30/2026/QH16 (hiệu lực 30/04/2026): Thành phố Đồng Nai và 10 xã lên phường.
  - Nghị quyết 36/2026/QH16 (hiệu lực 01/09/2026): Thành phố Quảng Ninh.
  - Nghị quyết 39/2026/QH16 & 388/NQ-UBTVQH16 (hiệu lực 20/09/2026): Thành phố Bắc Ninh và 12 xã lên phường.
- Mã định danh `Xã Ia Mơ` (Tỉnh Gia Lai, mã tỉnh `52`) bị nhầm thành `23737` thay vì `23938`.
- Một số tên xã/phường chứa ký tự tổ hợp Unicode NFD hoặc dấu nháy cong `’` (`U+2019`), làm lệnh tìm kiếm
  bằng bàn phím tiếng Việt (NFC, dấu `'`) không khớp.

## Cái gì
Một migration dữ liệu bổ sung cho `0007_admin_units_data.sql` (`drizzle/0040_admin_units_update.sql`),
giữ nguyên số lượng 34 đơn vị cấp tỉnh và 3.321 đơn vị cấp xã, áp dụng trực tiếp trên bảng `province` và
`commune` (bảng dùng cho **địa bàn đơn vị** `unit.commune` khi tạo đơn vị, sửa địa chỉ đơn vị và xuất thông
tin đơn vị):
1. Chuẩn hóa tên 34 đơn vị cấp tỉnh: 9 `Thành phố ...` (Hà Nội, Hải Phòng, Huế, Đà Nẵng, Hồ Chí Minh,
   Cần Thơ, Quảng Ninh, Bắc Ninh, Đồng Nai) và 25 `Tỉnh ...`.
2. Sửa mã `Xã Ia Mơ` (Gia Lai) từ `23737` sang `23938` theo thứ tự an toàn khóa ngoại: thêm/cập nhật mã
   `23938`, cập nhật `unit.commune = '23938'` nếu có đơn vị đang trỏ `23737`, rồi xóa `23737`.
3. Cập nhật tên 22 xã nâng cấp lên phường tại Thành phố Bắc Ninh (12 phường) và Thành phố Đồng Nai (10 phường).
4. Chuẩn hóa toàn bộ tên trong `province` và `commune` sang Unicode NFC và thay dấu nháy cong `’` (`U+2019`)
   bằng dấu nháy ASCII `'`.

## User stories
- Là Huynh trưởng tạo đơn vị mới hoặc sửa địa chỉ đơn vị tại Đồng Nai, Bắc Ninh, Quảng Ninh hoặc Gia Lai,
  tôi muốn chọn đúng tên tỉnh/thành phố và phường/xã hiện hành để hồ sơ đơn vị không bị lỗi thời.
- Là Huynh trưởng tìm tên xã/phường có dấu thanh hoặc dấu nháy (như tên địa danh Tây Nguyên), tôi muốn kết quả
  hiển thị chuẩn Unicode NFC để tìm kiếm khớp chính xác.

## Tiêu chí chấp nhận
- [ ] KHI migration `0040_admin_units_update.sql` chạy trên cơ sở dữ liệu đã có `0007_admin_units_data.sql`
  THÌ bảng `province` có đúng 34 dòng (9 `Thành phố %` và 25 `Tỉnh %`) và bảng `commune` có đúng 3.321 dòng.
- [ ] KHI kiểm tra `Xã Ia Mơ` (Gia Lai) THÌ tồn tại mã `23938`, không còn mã `23737`, và mọi bản ghi `unit`
  trước đó trỏ `23737` đều được chuyển sang `23938` mà không lỗi khóa ngoại.
- [ ] KHI kiểm tra 22 xã được nâng cấp theo NQ 30/2026/QH16 và 388/NQ-UBTVQH16 (ví dụ `26368` Phường Long Thành,
  `09319` Phường Tiên Du) THÌ tên hiển thị đã đổi sang `Phường ...`.
- [ ] KHI kiểm tra toàn bộ bảng `province` và `commune` THÌ có 0 dòng khác chuẩn Unicode NFC và 0 dòng chứa
  dấu nháy cong `U+2019`.
- [ ] KHI vai trò ứng dụng (`aolam_app`) truy vấn `province` và `commune` THÌ vẫn giữ quyền chỉ đọc
  (không bị thay đổi quyền ghi).

## Ngoài phạm vi
- Thay đổi cấu trúc bảng `province`, `commune`, hoặc giao diện chọn tỉnh/xã hiện có ở `/tao-don-vi` và trang
  thông tin đơn vị.
- Địa chỉ tự do trong hồ sơ Đoàn sinh/Huynh trưởng (trường đó là chuỗi văn bản tự nhập, không liên kết tới
  bảng `province`/`commune`).

## Câu hỏi mở
- Không có — danh mục bám theo Quyết định 19/2025/QĐ-TTg và các Nghị quyết Quốc hội / UBTVQH năm 2026.
  (Chờ PO xác nhận thời điểm áp dụng các Nghị quyết 2026 lên production nếu cần tách mốc hiệu lực.)
