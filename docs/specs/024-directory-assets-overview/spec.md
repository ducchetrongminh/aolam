# Spec 024: Extended member directory and asset overview (Mở rộng sổ danh bộ và tổng hợp khí mãnh)

Trạng thái: Draft
Liên quan: spec 001 (danh sách Đoàn sinh), spec 002 (Huynh trưởng và chức vụ), spec 009 (Đoàn phả và Số danh bộ), spec 011 (Khí mãnh).

## Tại sao
- **Sổ danh bộ Đoàn sinh và Huynh trưởng:** Dữ liệu Số danh bộ Gia đình, Số danh bộ BHD, ngày sinh, địa chỉ và bậc học Huynh trưởng đã có sẵn trong hồ sơ (spec 009, tự đánh số bởi `src/register-no.ts`). Tuy nhiên, trên màn danh sách `/doan-sinh` chưa chọn hiện được các cột Số danh bộ / Ngày sinh / Địa chỉ và chưa tìm được theo Số danh bộ hay SĐT; trang `/huynh-truong` chưa có ô tìm kiếm và chưa có chế độ xem bảng cho máy tính để Thư ký đối chiếu nhanh danh bộ Huynh trưởng.
- **Tổng hợp khí mãnh toàn đơn vị:** Theo Nội quy GĐPT (`NQ III.16.4.e`), Thủ quỹ phụ trách giữ tài sản đơn vị và cần nhìn nhanh toàn bộ khí mãnh đang rải ở `Cả đơn vị` lẫn từng `Đoàn` trên một màn hình thay vì bấm từng tab. Ngoài ra, trang Khí mãnh hiện hiển thị thẻ trên điện thoại và bảng trên máy tính nhưng chưa có nút chuyển đổi giữa Danh sách và Bảng trên máy tính theo quy ước chung của ứng dụng.

## Cái gì
- **Mở rộng danh sách Đoàn sinh (`/don-vi/:unit/doan-sinh`):**
  - Thêm 4 cột tùy chọn trong bộ chọn **Cột** ở chế độ bảng (dùng đúng thuật ngữ **Số danh bộ** theo glossary): `Số danh bộ Gia đình`, `Số danh bộ BHD`, `Ngày sinh`, `Địa chỉ`. Giữ nguyên các cột mặc định hiện có và mặc định dạng Danh sách.
  - Mở rộng ô tìm kiếm không dấu tìm thêm theo `Số danh bộ Gia đình`, `Số danh bộ BHD`, và `Điện thoại phụ huynh` (nhập liền số không có khoảng trắng vẫn khớp).
- **Mở rộng danh sách Huynh trưởng (`/don-vi/:unit/huynh-truong`):**
  - Thêm ô tìm kiếm không dấu theo họ tên, pháp danh, Số danh bộ Gia đình, Số danh bộ BHD, bậc học Huynh trưởng (`Kiên`, `Trì`, `Định`, `Lực`), chức vụ, địa chỉ và email.
  - Thêm nút chuyển đổi **Danh sách / Bảng** trên máy tính (`>= 768px`, lưu cookie `ht-dang`, mặc định vẫn là **Danh sách**). Điện thoại (`< 768px`) luôn hiển thị dạng danh sách dọc.
  - Chế độ bảng hiển thị: `Họ và tên`, `Pháp danh`, `Số danh bộ Gia đình`, `Số danh bộ BHD`, `Bậc học HT`, `Chức vụ`, `Địa chỉ`. Giữ nguyên phân quyền mở chi tiết hồ sơ (chỉ người quản lý mở mọi người; Huynh trưởng khác chỉ mở trang của chính mình).
- **Tổng hợp khí mãnh và nút chuyển đổi trên `/don-vi/:unit/khi-manh`:**
  - Thêm tab **Tổng hợp** (`?doan=tong-hop`) gom toàn bộ khí mãnh của `Cả đơn vị` và các `Đoàn`, nhóm theo Loại, kèm nhãn/cột **Thuộc về** bấm vào đi thẳng tới tab phạm vi đó. Tab mặc định khi không truyền `doan` (hoặc `doan` không hợp lệ) vẫn giữ là `Cả đơn vị`.
  - Mở rộng tìm kiếm trên tab Tổng hợp tìm không dấu theo tên, vị trí, ghi chú, loại và phạm vi (`Thuộc về`).
  - Thêm nút chuyển đổi **Danh sách / Bảng** trên máy tính (`>= 768px`, lưu cookie `km-dang`, mặc định là **Bảng** như hiện tại; điện thoại luôn hiển thị thẻ dọc).
  - Giữ nguyên toàn bộ quyền sửa khí mãnh, quyền Quản trị viên (độc lập với Thư ký), quyền Hoạt động, Sĩ số và Ban Thường vụ theo các spec đã phê duyệt; giữ nguyên chiều cao nút `min-h-12` (`48px`) và cỡ chữ tối thiểu `16px`.

## User stories
- Là Thư ký, tôi muốn tra cứu nhanh một Đoàn sinh bằng Số danh bộ hoặc số điện thoại phụ huynh và bật thêm cột Số danh bộ, Ngày sinh, Địa chỉ khi xem dạng bảng trên máy tính.
- Là Thư ký hoặc Thường vụ, tôi muốn tìm Huynh trưởng theo tên, bậc học hoặc Số danh bộ và chuyển sang chế độ bảng trên máy tính để kiểm tra danh bộ Huynh trưởng.
- Là Thủ quỹ hoặc Huynh trưởng, tôi muốn mở tab Tổng hợp ở trang Khí mãnh để kiểm tra tất cả vật dụng của cả Gia đình và các Đoàn kèm thông tin đang thuộc về đâu.

## Tiêu chí chấp nhận
- [ ] **AC1 — Cột và tìm kiếm Đoàn sinh:** Ở `/doan-sinh`, người dùng tìm được Đoàn sinh theo Số danh bộ Gia đình, Số danh bộ BHD và SĐT phụ huynh (có hoặc không có khoảng trắng); chế độ bảng có thêm 4 cột tùy chọn (`Số danh bộ Gia đình`, `Số danh bộ BHD`, `Ngày sinh`, `Địa chỉ`) và sắp xếp được.
- [ ] **AC2 — Tìm kiếm và chế độ bảng Huynh trưởng:** Ở `/huynh-truong`, tìm kiếm không dấu hoạt động theo tên, pháp danh, số danh bộ, bậc học HT, chức vụ; trên máy tính chuyển đổi được Danh sách / Bảng (cookie `ht-dang`, mặc định Danh sách) và giữ đúng quyền mở hồ sơ.
- [ ] **AC3 — Tab Tổng hợp và chuyển đổi Khí mãnh:** Ở `/khi-manh?doan=tong-hop`, hiển thị toàn bộ khí mãnh của Cả đơn vị và mọi Đoàn kèm nhãn/cột Thuộc về dẫn về tab tương ứng; nút `Sửa` chỉ hiện ở dòng người dùng có quyền; nút chuyển đổi Danh sách / Bảng (cookie `km-dang`) hoạt động trên máy tính mà không làm vỡ chế độ sửa bảng hàng loạt ở tab Cả đơn vị / Đoàn.
- [ ] **AC4 — Tương thích ngược và giao diện:** Không thay đổi quyền của Quản trị viên, Thường vụ, Sĩ số, Hoạt động; không phát sinh migration CSDL; ở `360px` không tràn ngang, cỡ chữ `>= 16px`, vùng bấm `>= 48px`.

## Ngoài phạm vi
- Thay đổi quy tắc phân quyền sửa khí mãnh (thu hẹp khí mãnh Cả đơn vị chỉ cho Thủ quỹ) hoặc thu hẹp quyền chỉnh sửa của Gia trưởng / Liên Đoàn trưởng / Liên Đoàn phó.
- Thêm thanh điều hướng đáy mới trên điện thoại hoặc thay đổi cấu trúc header hiện có (cần spec riêng nếu có nhu cầu sau khi chốt điều hướng `<= 5` mục).
- Thay đổi cơ chế tự đánh số danh bộ (đã có ở spec 009).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- Có muốn sửa đổi spec 011 để thu hẹp quyền sửa khí mãnh **Cả đơn vị** chỉ còn cho **Thủ quỹ** (cùng Quản trị viên dự phòng cho đơn vị nhỏ) thay vì toàn Ban Thường vụ không?
- Khi xem tab **Tổng hợp** ở trang Khí mãnh, có cần đặt tab này làm mặc định cho riêng Thủ quỹ hay giữ mặc định là **Cả đơn vị** cho tất cả mọi người?
