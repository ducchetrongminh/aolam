# Spec 021: Troop study program (Chương trình tu học theo Đoàn)

Trạng thái: Draft
Liên quan: spec 001 (Đoàn, bậc học, quá trình tu học của từng Đoàn sinh), spec 002 (phân quyền phụ trách Đoàn), spec 015 (trang chủ đơn vị); `docs/constitution.md` II, VI, IX; `NQ III.16.4.g`, `NQ V.24`.

## Tại sao
Hiện ứng dụng mới có "Quá trình tu học" gắn trên hồ sơ từng Đoàn sinh (ghi ngày lên bậc, ngày trúng cách — spec 001), nhưng chưa có nơi để Đoàn trưởng và Ban Huynh trưởng lập và theo dõi **chương trình / lịch tu học hằng tuần của cả Đoàn** (hôm nào dạy bài nào, thuộc bậc nào, phân môn nào, Huynh trưởng nào đứng lớp, đã dạy hay hoãn). Hiện các Đoàn phải ghi trên sổ tay hoặc bảng tính rời, khó theo dõi tiến độ từng bậc trong năm.

## Cái gì
Mục **Tu học** (`/don-vi/:unit/tu-hoc`, có lối vào từ ô **Tu học** trong mục "Việc hằng tuần" ở trang chủ đơn vị) dùng để lập và theo dõi lịch học các bậc theo từng Đoàn trong đơn vị:

### 1. Nội dung một bài học (`study_lesson`)
- **Đoàn** (`troop_id`, bắt buộc): mỗi bài học thuộc một Đoàn cụ thể trong đơn vị.
- **Bậc học** (`level`, bắt buộc): chỉ chọn trong 4 bậc thuộc đúng ngành của Đoàn đó (`NQ V.24`):
  - Ngành Đồng (Oanh Vũ): Mở Mắt (`mo_mat`), Cánh Mềm (`canh_mem`), Chân Cứng (`chan_cung`), Tung Bay (`tung_bay`).
  - Ngành Thiếu: Hướng Thiện (`huong_thien`), Sơ Thiện (`so_thien`), Trung Thiện (`trung_thien`), Chánh Thiện (`chanh_thien`).
  - Ngành Thanh: Hòa (`hoa`), Minh (`minh`), Kiến (`kien`), Trực (`truc`).
- **Phân môn** (`subject`, bắt buộc — 5 mã cố định khớp CSDL):
  - `phat_phap` — Phật pháp
  - `tinh_than` — Tinh thần GĐPT
  - `chuyen_mon` — Chuyên môn
  - `hoat_dong` — Hoạt động thanh niên
  - `other` — Khác
- **Tên bài học / Nội dung** (`title`, bắt buộc, tối đa 200 ký tự).
- **Ngày học** (`scheduled_on`, bắt buộc, nhập dạng `dd/mm/yyyy` hoặc chọn lịch trình duyệt).
- **Huynh trưởng đứng lớp** (`instructor`, không bắt buộc, tối đa 120 ký tự, có gợi ý danh sách Huynh trưởng đang sinh hoạt của đơn vị).
- **Trạng thái** (`status`, bắt buộc — 3 mã cố định khớp CSDL, mặc định `planned`):
  - `planned` — Chưa học
  - `done` — Đã học
  - `postponed` — Hoãn
- **Ghi chú / Tài liệu** (`note`, không bắt buộc, tối đa 500 ký tự).

### 2. Hiển thị, lọc và thao tác
- **Chọn Đoàn**: mặc định mở Đoàn đầu tiên mà Huynh trưởng đang phụ trách (nếu có), hoặc Đoàn đầu tiên của đơn vị; có thanh chọn nhanh các Đoàn để xem chéo toàn đơn vị.
- **Bộ chọn bậc học thu gọn**: mặc định hiển thị **Tất cả các bậc** của Đoàn đang xem (kèm tổng số bài `đã học / tổng số`); bấm mở menu để lọc nhanh từng bậc thuộc đúng ngành của Đoàn đó.
- **Tìm kiếm và lọc**: tìm không dấu theo tên bài học, người đứng lớp hoặc ghi chú; lọc theo trạng thái (`Chưa học`, `Đã học`, `Hoãn`).
- **Đổi trạng thái nhanh**: người có quyền sửa có thể bấm trực tiếp vào trạng thái trên dòng bài học để chuyển vòng `Chưa học → Đã học → Hoãn → Chưa học` (hoặc sửa trong biểu mẫu).
- **Xóa bài học**: qua trang xác nhận lần hai (`GET/POST /tu-hoc/:id/xoa`) trước khi xóa.
- **Giao diện đáp ứng (theo quy ước spec 001 / 011)**:
  - Trên **điện thoại** (`360px`, `< 768px`): luôn hiển thị dạng **danh sách dọc**, không cuộn ngang; mọi nút bấm cao tối thiểu `48px` (`min-h-12`), chữ tối thiểu `16px`.
  - Trên **máy tính** (`>= 768px`, `1280px`): mặc định hiển thị dạng **bảng**, có nút chuyển đổi giữa **Danh sách** và **Bảng** (nhớ lựa chọn trong cookie `th-dang`).
- **Xóa Đoàn có lịch học**: khi Thường vụ / Quản trị viên mở trang xác nhận xóa một Đoàn (`/doan/:id/xoa`) mà Đoàn đó còn bài học trong chương trình tu học, trang cảnh báo rõ số bài học sẽ bị xóa theo Đoàn (`ON DELETE CASCADE`) trước khi xác nhận.

### 3. Quyền
- **Xem**: mọi Huynh trưởng đang sinh hoạt trong đơn vị đều xem được lịch học của tất cả các Đoàn trong đơn vị mình; không ai thấy dữ liệu đơn vị khác (RLS).
- **Thêm, sửa, đổi trạng thái, xóa bài học**: Thường vụ và Quản trị viên chỉnh được mọi Đoàn; Huynh trưởng phụ trách Đoàn (Đoàn trưởng, Đoàn phó, người được giao tạm) chỉ chỉnh được bài học của đúng Đoàn mình phụ trách. Huynh trưởng khác chỉ xem (ẩn nút sửa, trả `403` khi gửi `POST` trực tiếp).

## User stories
- Là Đoàn trưởng / Đoàn phó, tôi muốn lập lịch bài học cho 4 bậc trong Đoàn mình và đánh dấu "Đã học" ngay sau buổi sinh hoạt trên điện thoại, để biết bậc nào đã học tới đâu.
- Là Liên Đoàn trưởng hoặc Gia trưởng, tôi muốn mở trang Tu học để xem nhanh tiến độ giảng dạy của tất cả các Đoàn trong đơn vị.
- Là Huynh trưởng không phụ trách Đoàn nào, tôi muốn xem lịch học của các Đoàn để chuẩn bị đứng lớp khi được phân công, nhưng không sửa nhầm dữ liệu.

## Tiêu chí chấp nhận
- [ ] KHI mở trang chủ đơn vị THÌ thấy ô **Tu học** dẫn tới `/don-vi/:unit/tu-hoc` cho mọi Huynh trưởng đang sinh hoạt.
- [ ] KHI Đoàn trưởng mở `/don-vi/:unit/tu-hoc` không kèm `?doan=` THÌ mặc định chọn Đoàn đầu tiên người đó phụ trách; bộ chọn bậc mặc định ở **Tất cả các bậc** và chỉ liệt kê 4 bậc thuộc đúng ngành của Đoàn đang chọn.
- [ ] KHI thêm hoặc sửa bài học với bậc không thuộc ngành của Đoàn THÌ bị từ chối (`400`) và không lưu.
- [ ] KHI Thường vụ / QTV hoặc người phụ trách đúng Đoàn thêm, sửa, đổi trạng thái nhanh hoặc xóa (qua trang xác nhận) bài học THÌ dữ liệu lưu đúng; người phụ trách Đoàn khác, Huynh trưởng không phụ trách, hoặc người vừa bị gỡ giao tạm nhận `403` và không đổi dữ liệu.
- [ ] KHI tìm theo tên bài học hoặc tên người đứng lớp (không phân biệt dấu, hoa thường), hoặc lọc theo bậc / trạng thái THÌ danh sách khớp chính xác và cập nhật bộ đếm `Đã học / Tổng`.
- [ ] KHI xem trên điện thoại (`360px`) THÌ hiện dạng danh sách dọc, không cuộn ngang, chữ tối thiểu `16px`, vùng bấm tối thiểu `48px`; trên máy tính (`1280px`) mặc định dạng bảng và chuyển đổi được qua lại giữa Danh sách / Bảng.
- [ ] KHI xóa một Đoàn còn N bài học THÌ trang xác nhận `/doan/:id/xoa` báo rõ N bài học sẽ bị xóa theo, và sau khi xác nhận xóa Đoàn thì toàn bộ bài học của Đoàn đó bị xóa sạch.
- [ ] KHI xóa Huynh trưởng đã lưu bài học THÌ bài học vẫn giữ nguyên (`saved_by = null`).
- [ ] KHI mở bài học hoặc Đoàn của đơn vị khác dưới URL đơn vị này THÌ nhận `404` và không lộ dữ liệu (cách ly RLS).

## Ngoài phạm vi
- **Nhân bản lịch học theo năm** (PO quyết định không cần trong app vì ít dùng; có thể dùng trợ lý AI đọc năm cũ khi cần).
- Liên kết chấm điểm từng Đoàn sinh theo từng buổi học hay tự động lên bậc (quá trình lên bậc của từng Đoàn sinh nằm ở spec 001).
- Kho giáo trình mẫu chung toàn quốc hoặc đính kèm file bài giảng (tệp/giáo án lưu tại mục **Tệp** ở spec 013).
- Công cụ AI (`mcp`) đọc/ghi `study_lesson` (tách spec riêng khi cần mở cho AI).

## Câu hỏi mở
Không còn (PO đã chốt ở review PR #126: tách spec riêng khỏi Văn thư, bổ sung view danh sách trên điện thoại, khớp tên phân môn/trạng thái với CSDL, đưa nhân bản theo năm ra Ngoài phạm vi và làm rõ ảnh hưởng khi xóa Đoàn).
