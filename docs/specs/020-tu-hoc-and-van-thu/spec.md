# Spec 020: Study curriculum and official documents (Chương trình tu học và Văn thư)

Trạng thái: Draft
Phê duyệt: Chờ PO / Engineering Owner duyệt PR (đã cài đặt và kiểm thử trên local)
Liên quan: spec 001 (Đoàn, ngành, bậc học); spec 019 (phân cấp 7 chức vụ và thanh điều hướng); ADR 0006; `docs/domain/noi-quy-gdpt.md`.

## Tại sao
1. **Chương trình tu học**: Trước đây hệ thống mới chỉ lưu bậc hiện tại trên từng hồ sơ Đoàn sinh, chưa có nơi để Huynh trưởng Đoàn lên **lịch học và theo dõi tiến độ các bài học theo từng bậc** của Đoàn mình (Phật pháp, Lịch sử, Hoạt động thanh niên, ...).
2. **Văn thư**: Đơn vị (Thư ký) và từng Đoàn (Đoàn trưởng/Đoàn phó) hằng tuần/hằng quý đều cần lưu theo dõi báo cáo, kế hoạch, công văn đến/đi, biên bản cuộc họp hoặc thông báo của Đoàn để tra cứu nhanh mà không bị thất lạc sổ giấy.

## Cái gì
### 1. Chương trình tu học (`/don-vi/:unit/tu-hoc`)
- Theo dõi **lịch học và chương trình bài học theo từng bậc** của từng Đoàn (không phải danh sách điểm số cá nhân của từng em):
  - **Ngành Đồng (Oanh Vũ)**: `Mở Mắt`, `Cánh Mềm`, `Chân Cứng`, `Tung Bay`.
  - **Ngành Thiếu**: `Hướng Thiện`, `Sơ Thiện`, `Trung Thiện`, `Chánh Thiện`.
  - **Ngành Thanh**: `Hòa`, `Minh`, `Kiến`, `Trực`.
- Khi mở trang từ một Đoàn cụ thể (vd. Oanh Vũ Nam), trang **chỉ hiển thị các bậc thuộc ngành của Đoàn đó**; bộ lọc bậc được thu gọn trong nút dropdown **`Tất cả các bậc`** (mặc định hiển thị toàn bộ lịch học các bậc của Đoàn, nhấp vào mới bung danh sách bậc để lọc nhanh).
- Bảng ngang gồm: STT, Ngày học, Bậc, Môn/Phân môn, Tên bài học & ghi chú, Huynh trưởng phụ trách giảng dạy, Trạng thái (`Chưa học` / `Đã học` — bấm 1 lần để đổi nhanh), Thao tác (`Sửa` / `Xóa`).
- **Quyền**: Mọi Huynh trưởng đều xem được; **chỉ Đoàn trưởng, Đoàn phó hoặc người được giao tạm của Đoàn đó** mới thêm/sửa/xóa hoặc đổi trạng thái bài học.

### 2. Văn thư (`/don-vi/:unit/van-thu`)
- Hỗ trợ các tab phạm vi: **`Cả đơn vị`** (Thư ký phụ trách) và **từng Đoàn** (Đoàn trưởng/Đoàn phó phụ trách).
- Phân loại văn thư bám sát nghiệp vụ thực tế:
  - **Phạm vi đơn vị (Thư ký)**: `Báo cáo`, `Kế hoạch`, `Văn thư đến`, `Văn thư đi`, `Biên bản cuộc họp` (kèm nhóm Quyết định/Khác cho dữ liệu cũ nếu có).
  - **Phạm vi Đoàn (Đoàn trưởng/Đoàn phó)**: `Báo cáo`, `Kế hoạch`, `Thông báo`.
- Bảng ngang gồm: STT, Số hiệu, Ngày ban hành, Loại văn thư, Trích yếu & ghi chú, Nơi gửi/nhận, Trạng thái (bấm 1 lần để đổi nhanh), Thao tác (`Sửa` / `Xóa`).
- Tìm kiếm theo số hiệu, trích yếu, nơi gửi/nhận và lọc theo loại văn thư.
- **Quyền**: Mọi Huynh trưởng đều xem được; **Thư ký / Quản trị viên** thêm/sửa/xóa văn thư `Cả đơn vị`; **Đoàn trưởng / Đoàn phó / Giao tạm** thêm/sửa/xóa văn thư của đúng Đoàn mình.

## User stories
- Là **Đoàn trưởng / Đoàn phó**, tôi muốn lập lịch bài học các bậc đúng với ngành của Đoàn mình và bấm đánh dấu `Đã học` sau mỗi buổi sinh hoạt để cả Đoàn nắm tiến độ tu học.
- Là **Thư ký**, tôi muốn lưu và tra cứu tập trung toàn bộ Báo cáo, Kế hoạch, Văn thư đến/đi và Biên bản cuộc họp của đơn vị theo bảng ngang dễ lọc.
- Là **Đoàn trưởng / Đoàn phó**, tôi muốn quản lý riêng Báo cáo, Kế hoạch và Thông báo của Đoàn mình mà không ảnh hưởng sổ văn thư chung của đơn vị hay các Đoàn khác.

## Tiêu chí chấp nhận
- [x] KHI Đoàn trưởng/Đoàn phó mở `/tu-hoc` cho Đoàn mình THÌ chỉ thấy các bậc thuộc đúng ngành của Đoàn đó, dropdown `Tất cả các bậc` thu gọn mặc định và hiển thị toàn bộ lịch học các bậc.
- [x] KHI Đoàn trưởng/Đoàn phó thêm bài học, đổi trạng thái `Chưa học` ↔ `Đã học` hoặc sửa/xóa bài học của Đoàn mình THÌ dữ liệu lưu đúng; KHI cố ghi cho Đoàn khác THÌ trả về HTTP 403.
- [x] KHI Thư ký thêm/sửa/xóa văn thư ở phạm vi `Cả đơn vị` với các loại `Báo cáo, Kế hoạch, Văn thư đến, Văn thư đi, Biên bản cuộc họp` THÌ thành công; KHI cố ghi vào văn thư của Đoàn không phụ trách THÌ bị từ chối.
- [x] KHI Đoàn trưởng/Đoàn phó thêm/sửa/xóa văn thư của Đoàn mình với các loại `Báo cáo, Kế hoạch, Thông báo` THÌ thành công; KHI cố ghi vào `Cả đơn vị` hoặc Đoàn khác THÌ bị từ chối (HTTP 403 / 422).
- [x] KHI Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thủ quỹ hoặc Huynh trưởng không phụ trách Đoàn mở `/tu-hoc` hoặc `/van-thu` THÌ chỉ xem được, không thấy nút thêm/sửa/xóa.

## Ngoài phạm vi
- Đính kèm trực tiếp tệp PDF/Word vào từng dòng văn thư (hiện lưu tài liệu chung ở mục `Tệp` / Google Drive, sẽ tích hợp liên kết ở bước sau).
- Chấm điểm kiểm tra hoặc cấp chứng nhận vượt bậc cho từng Đoàn sinh (đã có phần lý lịch bậc học trong hồ sơ Đoàn sinh).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- Bộ môn học mặc định của chương trình tu học (`Phật pháp`, `Lịch sử`, `Hoạt động thanh niên`, `Kỹ năng chuyên môn`, `Khác`) đã đủ sát chương trình tu học các bậc GĐPT hay cần bổ sung phân môn riêng?
- Có cần thêm chức năng nhân bản chương trình tu học theo năm học mới không?
