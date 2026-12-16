# Spec 021: Member registry and unit-wide asset overview (Sổ danh bộ chi tiết và Khí mãnh tổng hợp toàn đơn vị)

Trạng thái: Draft
Phê duyệt: Chờ PO / Engineering Owner duyệt PR (đã cài đặt và kiểm thử trên local)
Liên quan: spec 001 (danh sách Đoàn sinh); spec 002 (Huynh trưởng và chức vụ); spec 011 (khí mãnh); spec 019 (phân cấp 7 chức vụ); ADR 0006, ADR 0021; `docs/constitution.md` VI.

## Tại sao
1. **Sổ danh bộ cho Thư ký**: Danh sách Đoàn sinh hằng tuần ưu tiên gọn nhẹ cho việc sinh hoạt của Đoàn, trong khi **Thư ký đơn vị** cần một **Sổ danh bộ đầy đủ hơn** có **mã định danh (số danh bộ)** của từng Đoàn sinh, kèm đầy đủ thông tin lý lịch, phụ huynh, địa chỉ và **một tab riêng cho Sổ danh bộ Huynh trưởng** (kèm số danh bộ Ban Hướng dẫn, cấp bậc, chức vụ).
2. **Khí mãnh tổng hợp cho Thủ quỹ**: Trước đây mở trang Khí mãnh chỉ xem từng tab riêng lẻ (`Cả đơn vị` hoặc từng Đoàn), Thủ quỹ khó bao quát tổng tài sản toàn đơn vị trong một bảng duy nhất. Cần có **trang tổng hợp toàn đơn vị** gom toàn bộ khí mãnh của các Đoàn và cả đơn vị, đồng thời cho phép Thủ quỹ thêm/sửa khí mãnh của cả đơn vị.

## Cái gì
### 1. Sổ danh bộ (`/don-vi/:unit/so-danh-bo`)
- Chia 2 tab rõ ràng:
  1. **Sổ danh bộ Đoàn sinh** (mặc định): bảng ngang chi tiết gồm STT, Mã định danh (`family_register_no`), Họ tên, Pháp danh, Ngày sinh, Tuổi, Giới tính, Đoàn, Đội/Chúng/Đàn, Bậc học, Ngày gia nhập, Ngày phát nguyện, Phụ huynh, SĐT phụ huynh, Địa chỉ; hỗ trợ tìm kiếm theo mã định danh / tên / pháp danh / SĐT, lọc theo Đoàn và trạng thái (`Đang sinh hoạt` / `Tất cả gồm đã nghỉ`).
  2. **Sổ danh bộ Huynh trưởng** (`?loai=huynh-truong`): bảng ngang gồm STT, Họ tên, Pháp danh, Cấp bậc, Chức vụ đang giữ, Ngày sinh, Ngày gia nhập, Số danh bộ BHD (`bhd_register_no`), Email, Địa chỉ, Trạng thái; hỗ trợ tìm kiếm và lọc trạng thái.
- **Quyền**: Mọi Huynh trưởng đang sinh hoạt của đơn vị đều xem được; **chỉ Thư ký / Quản trị viên** thấy nút `+ Thêm Đoàn sinh`, `+ Mời Huynh trưởng` và liên kết `Sửa` / `Sửa lý lịch`.

### 2. Khí mãnh tổng hợp toàn đơn vị (`/don-vi/:unit/khi-manh`)
- Tab mặc định đổi thành **`Tổng hợp toàn đơn vị`** hiển thị 1 bảng ngang gộp toàn bộ khí mãnh của `Cả đơn vị` và tất cả các Đoàn, có cột **`Thuộc về`** (bấm vào để nhảy sang tab tương ứng), nhóm theo `Loại`, tìm kiếm **không phân biệt hoa/thường và không dấu tiếng Việt**.
- Vẫn giữ các tab **`Cả đơn vị`** (`?doan=don-vi`) và **từng Đoàn** (`?doan=<id>`) để chỉnh sửa nhanh theo dạng bảng lưới.
- **Quyền**:
  - Mọi Huynh trưởng xem được toàn bộ.
  - **Thủ quỹ** thêm/sửa/xóa khí mãnh của **`Cả đơn vị`** (nút `+ Thêm khí mãnh đơn vị`); không sửa khí mãnh của từng Đoàn.
  - **Đoàn trưởng / Đoàn phó / Giao tạm** thêm/sửa/xóa khí mãnh của **đúng Đoàn mình phụ trách**.
  - **Thư ký**, **Gia trưởng**, **Liên Đoàn trưởng**, **Liên Đoàn phó** chỉ xem.

## User stories
- Là **Thư ký**, tôi muốn mở Sổ danh bộ có 2 tab riêng (Đoàn sinh kèm mã định danh và Huynh trưởng) để quản lý, tra cứu và cập nhật hồ sơ nhân sự tập trung cho toàn đơn vị.
- Là **Thủ quỹ**, tôi muốn mở Khí mãnh là thấy ngay bảng `Tổng hợp toàn đơn vị` gộp đủ khí mãnh các Đoàn lẫn đơn vị, và thêm/sửa ngay khí mãnh của cả đơn vị.
- Là **Ban Thường vụ hoặc Huynh trưởng**, tôi muốn tra cứu Sổ danh bộ và tìm kiếm khí mãnh không dấu tiếng Việt trên toàn đơn vị.

## Tiêu chí chấp nhận
- [x] KHI bất kỳ Huynh trưởng nào mở `/so-danh-bo` THÌ xem được cả tab `Sổ danh bộ Đoàn sinh` (có cột mã định danh) và tab `Sổ danh bộ Huynh trưởng`; chỉ Thư ký / Quản trị viên thấy các nút thêm/sửa.
- [x] KHI mở `/khi-manh` (không có tham số `doan`) THÌ mặc định hiển thị tab `Tổng hợp toàn đơn vị` gộp cả khí mãnh đơn vị lẫn các Đoàn kèm cột `Thuộc về`.
- [x] KHI tìm kiếm từ khóa không dấu (vd. `TRONG`) ở tab `Tổng hợp toàn đơn vị` THÌ vẫn tìm ra `Trống lớn`.
- [x] KHI Thủ quỹ thêm/sửa/xóa khí mãnh `Cả đơn vị` THÌ thành công; KHI Thủ quỹ cố sửa khí mãnh của một Đoàn hoặc Thư ký cố sửa bất kỳ khí mãnh nào THÌ bị từ chối (HTTP 403).

## Ngoài phạm vi
- Tự động cấp/sinh mã định danh theo quy tắc đánh số riêng của từng tỉnh/đơn vị (hiện dùng trường số danh bộ có sẵn trong hồ sơ).
- Xuất file Excel riêng chỉ cho Sổ danh bộ (hiện đã có chức năng Xuất dữ liệu đơn vị tổng thể ở spec 006).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- PO có muốn bổ sung chức năng tự động sinh mã định danh (số danh bộ) theo mẫu riêng của đơn vị khi thêm Đoàn sinh mới không?
- Trên bảng `Tổng hợp toàn đơn vị` của Khí mãnh, có cần thêm dòng tổng cộng số lượng theo từng loại khí mãnh hay giữ bảng chi tiết hiện tại là đủ?
