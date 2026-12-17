# Spec 022: Unit and troop documents (Sổ văn thư đơn vị và Đoàn)

Trạng thái: Draft
Liên quan: spec 001 (Đoàn), spec 002 (chức vụ và người quản lý), spec 013 (Tệp Google Drive), spec 015 (Tệp trong từng chức năng).

## Tại sao
Đơn vị và các Đoàn thường xuyên tiếp nhận, ban hành và lưu trữ nhiều loại giấy tờ: báo cáo định kỳ, kế hoạch trại/sinh hoạt, thông báo, văn thư đến/đi, biên bản cuộc họp, quyết định. Kho Tệp (spec 013) lưu file gốc trên Google Drive, nhưng chưa có sổ theo dõi tập trung theo số hiệu, ngày văn bản, loại, nơi gửi/nhận, trạng thái xử lý và phạm vi (Cả đơn vị hay từng Đoàn). Tách riêng khỏi chương trình tu học (spec 021) giúp sổ văn thư gọn, dễ tra cứu và liên kết trực tiếp tới bản scan đã tải lên Drive.

## Cái gì
- **Màn hình Sổ văn thư** (`/don-vi/:unit/van-thu`), có lối vào từ ô **Văn thư** ở trang chủ đơn vị:
  - Phân tách theo phạm vi bằng thanh chọn: **Cả đơn vị** và từng **Đoàn** hiện có của đơn vị (kèm số lượng văn thư).
  - Mỗi văn thư gồm: phạm vi (`Cả đơn vị` hoặc một `Đoàn`), loại văn thư (`Báo cáo`, `Kế hoạch`, `Thông báo`, `Văn thư đến`, `Văn thư đi`, `Biên bản cuộc họp`, `Quyết định`, `Khác`), ngày văn bản, số hiệu (không bắt buộc), trích yếu nội dung, nơi gửi/nhận (không bắt buộc), trạng thái (`Đang soạn`, `Đang thực hiện`, `Đã lưu trữ`), ghi chú (không bắt buộc) và liên kết bản scan trên Google Drive (không bắt buộc).
  - Tìm kiếm không dấu theo số hiệu, trích yếu, nơi gửi/nhận, ghi chú, tên file scan; lọc theo loại văn thư.
  - Đổi trạng thái nhanh (`Đang soạn` → `Đang thực hiện` → `Đã lưu trữ` → `Đang soạn`).
  - Xóa văn thư theo quy trình 2 bước (trang xác nhận rồi mới xóa); xóa dòng trong sổ không xóa file gốc trên Drive.
- **Liên kết tải lên và xem bản scan Google Drive (dùng lại lõi spec 013):**
  - Không tạo cơ chế lưu file mới; dùng lại hoàn toàn kết nối Drive, cây thư mục hệ thống (`Hành chính › Quyết định và công văn`, `Hành chính › Biên bản họp`, `Hành chính › Tài liệu chung`, `Đoàn › <Tên Đoàn>`), trình nén ảnh/PDF trên máy khách và màn xem file an toàn của spec 013.
  - Khi đơn vị đã kết nối Drive:
    - Trong form Thêm/Sửa văn thư có thể chọn gắn một file đã tải lên Drive.
    - Trên mỗi văn thư đã lưu có nút **Tải bản scan lên Drive** (`/don-vi/:unit/van-thu/:id/tai-len`) tự đưa vào đúng thư mục hệ thống theo phạm vi và loại văn thư, rồi tự gắn liên kết về dòng văn thư đó.
    - Văn thư có gắn file hiện nút **Xem bản scan** dẫn thẳng tới màn xem/tải của spec 013 (`/don-vi/:unit/tep/file/:fileId`).
  - Khi đơn vị chưa kết nối Drive hoặc mất kết nối: vẫn dùng sổ văn thư bình thường (lưu số hiệu, trích yếu, trạng thái), phần bản scan hiện gợi ý kết nối Drive.
- **Giao diện đáp ứng theo quy ước ứng dụng:**
  - Điện thoại (`< 768px`, kiểm thử ở `360px` và `390px`): luôn hiển thị dạng danh sách thẻ dọc, thanh lọc xếp gọn không tràn ngang, cỡ chữ tối thiểu `16px`, vùng bấm tối thiểu `48px` (`min-h-12`).
  - Máy tính (`>= 768px`): mặc định hiển thị dạng bảng, có nút chuyển đổi giữa **Danh sách** và **Bảng** (lưu cookie `vt-dang`).
- **Xóa Đoàn có văn thư:**
  - Khi xóa một Đoàn còn văn thư ở `/don-vi/:unit/doan/:id/xoa`, các văn thư không bị xóa mà tự chuyển về phạm vi **Cả đơn vị** (`ON DELETE SET NULL (troop_id)`), kèm thông báo rõ trên màn xác nhận xóa Đoàn.
- **Quyền:**
  - Mọi Huynh trưởng đang sinh hoạt trong đơn vị đều **xem** được toàn bộ sổ văn thư (cả đơn vị và các Đoàn).
  - Văn thư **Cả đơn vị**: Ban Thường vụ và Quản trị viên thêm, sửa, đổi trạng thái, gắn/tải bản scan và xóa.
  - Văn thư của một **Đoàn**: Ban Thường vụ, Quản trị viên và Huynh trưởng phụ trách Đoàn đó (Đoàn trưởng, Đoàn phó, giao tạm) thêm, sửa, đổi trạng thái, gắn/tải bản scan và xóa. Huynh trưởng không có quyền gửi yêu cầu ghi nhận lỗi `403`.

## User stories
- Là Thư ký hoặc Thường vụ, tôi muốn ghi sổ công văn đến/đi, biên bản họp, quyết định của đơn vị và tải bản scan lên Drive ngay từ dòng văn thư để cả Ban Huynh trưởng tra cứu nhanh.
- Là Đoàn trưởng hoặc Đoàn phó, tôi muốn quản lý báo cáo, kế hoạch, thông báo của Đoàn mình và đính kèm bản scan mà không ảnh hưởng đến văn thư của Đoàn khác hay Cả đơn vị.
- Là Huynh trưởng xem trên điện thoại, tôi muốn tra cứu văn thư theo dạng danh sách dễ đọc, không phải kéo ngang và mở được bản scan chỉ với một chạm.

## Tiêu chí chấp nhận
- [ ] **AC1 — Xem sổ và lọc:** Mọi Huynh trưởng đang sinh hoạt mở được `/don-vi/:unit/van-thu`, chuyển giữa tab Cả đơn vị và từng Đoàn, tìm không dấu theo số hiệu/trích yếu/nơi gửi nhận và lọc theo loại văn thư.
- [ ] **AC2 — Thêm, sửa, đổi trạng thái, xóa 2 bước:** Người có quyền thêm mới, sửa, đổi vòng trạng thái (`Đang soạn` / `Đang thực hiện` / `Đã lưu trữ`) và xóa qua trang xác nhận 2 bước; dữ liệu không hợp lệ báo lỗi `422`.
- [ ] **AC3 — Phân quyền chặt:** Huynh trưởng thường không có quyền ghi trên cả đơn vị lẫn Đoàn (`403` ở mọi `POST` và ẩn nút ghi); Đoàn trưởng chỉ sửa/xóa/tải scan được ở Đoàn mình phụ trách, bị chặn `403` với Cả đơn vị và Đoàn khác.
- [ ] **AC4 — Tích hợp bản scan Google Drive:** Gắn được file đã có trong kho Tệp của đơn vị vào văn thư, mở xem qua `/tep/file/:fileId`, và tải mới bản scan tại `/van-thu/:id/tai-len` tự lưu vào thư mục spec 013 tương ứng rồi gắn vào văn thư; xóa file trên Tệp chỉ bỏ liên kết (`drive_file_id = null`), không xóa dòng văn thư.
- [ ] **AC5 — Bảo toàn văn thư khi xóa Đoàn:** Xóa một Đoàn có N văn thư hiện cảnh báo rõ trên `/doan/:id/xoa`; sau khi xóa Đoàn, các văn thư đó được giữ nguyên và chuyển về phạm vi **Cả đơn vị**.
- [ ] **AC6 — Cách ly đơn vị và RLS:** Bảng `troop_document` có RLS `unit_isolation`, quyền tối thiểu cho `aolam_app`, khóa ngoại theo `(unit_id, ...)` và không thể xem hoặc sửa văn thư của đơn vị khác.
- [ ] **AC7 — Giao diện điện thoại và máy tính:** Ở `360px` không tràn ngang, hiện danh sách dọc, mọi nút/ô nhập `>= 48px`, chữ `>= 16px`; ở máy tính (`1280px`) mặc định dạng bảng và chuyển đổi được giữa Danh sách / Bảng.

## Ngoài phạm vi
- Đánh số công văn tự động hoặc quy trình duyệt ký số nhiều cấp.
- Xuất sổ văn thư ra file Excel/PDF riêng hoặc tích hợp công cụ đọc/ghi cho Trợ lý AI (spec 017 — làm ở spec riêng nếu cần).
- Lưu nhiều file đính kèm cho cùng một dòng văn thư (bản đầu gắn 1 bản scan chính; các file phụ lưu chung trong thư mục Drive của mục đó).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- Văn thư phạm vi **Cả đơn vị** nên giữ quyền chỉnh sửa cho toàn Ban Thường vụ + Quản trị viên (giống Khí mãnh và danh sách Đoàn sinh để đơn vị thiếu người không bị kẹt) hay thu hẹp riêng cho **Thư ký**?
- Có cần mở rộng gắn nhiều file bản scan trên một dòng văn thư ở đợt sau không?
