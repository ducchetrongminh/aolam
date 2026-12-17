# Spec 023: Simple finance book for treasurer (Sổ thu chi gọn nhẹ cho Thủ quỹ)

Trạng thái: Draft
Liên quan: spec 002 (chức vụ và người quản lý), spec 012 (hoạt động), spec 013 (Tệp Google Drive).

## Tại sao
Theo Nội quy GĐPT (`NQ III.16.4.e`), Thủ quỹ phụ trách thu chi, sổ sách kế toán và báo cáo tài chính định kỳ của đơn vị. Nhiều đơn vị quen lập bảng tính phức tạp bằng Excel/Google Sheets rồi sao lưu lên thư mục `Hành chính › Tài chính` trên Drive; tuy nhiên, các đơn vị nhỏ hoặc Thủ quỹ mới nhận việc cần một phiên bản sổ thu chi **đơn giản, gọn nhẹ** ngay trong ứng dụng để ghi nhanh quỹ hiện còn, từng khoản thu chi và tách riêng sổ cho từng hoạt động lớn (Trại hè, Phật đản, Chu niên…), đồng thời công khai số liệu minh bạch cho toàn Ban Huynh trưởng xem.

## Cái gì
- **Tính năng tùy chọn, gọn nhẹ** (`/don-vi/:unit/thu-chi`), có lối vào từ ô **Thu chi** ở trang chủ đơn vị và nút tắt mở thư mục **Hành chính › Tài chính** trên Google Drive (dành cho đơn vị muốn lưu chứng từ hoặc tự quản bằng Excel/Google Sheets).
- **Quỹ chung đơn vị (`Quỹ hiện còn`):**
  - Tự động hiển thị: **Số dư đầu kỳ**, **Tổng thu**, **Tổng chi**, và **Hiện còn** (`Số dư đầu kỳ + Tổng thu − Tổng chi`).
  - Thủ quỹ cập nhật được số dư đầu kỳ và ghi chú của quỹ chung.
  - Không ghi dữ liệu vào CSDL khi chỉ mở xem `GET /thu-chi`; bản ghi quỹ chung chỉ được tạo khi Thủ quỹ lần đầu lưu số dư đầu kỳ hoặc ghi khoản thu/chi đầu tiên.
- **Sổ thu chi theo hoạt động:**
  - Thủ quỹ mở thêm được các sổ riêng cho từng hoạt động (VD: Trại hè, Đại lễ Phật đản, Chu niên đơn vị…), có tên sổ, kinh phí ứng ban đầu (không bắt buộc) và ghi chú.
  - Mỗi sổ hiển thị thanh chuyển đổi riêng, tổng hợp 4 chỉ số và danh sách khoản thu/chi độc lập với quỹ chung.
  - Xóa sổ hoạt động theo quy trình 2 bước (trang xác nhận nêu rõ số khoản thu/chi sẽ bị xóa cùng sổ); không cho xóa sổ quỹ chung.
- **Các khoản thu / chi:**
  - Mỗi khoản gồm: loại (`Thu` / `Chi`), ngày (`dd/mm/yyyy`), số tiền (số nguyên dương VNĐ, tối đa `2.000.000.000 đ`), nội dung, hạng mục (`Đoàn phí / Quỹ định kỳ`, `Cúng dường / Đóng góp`, `Tài trợ`, `Tổ chức sinh hoạt / Hoạt động`, `Mua sắm khí mãnh`, `Ẩm thực / Hậu cần`, `Khác`), người nộp / nhận (không bắt buộc) và ghi chú (không bắt buộc).
  - Tìm kiếm không dấu theo nội dung, người nộp/nhận, ghi chú, hạng mục; lọc theo loại Thu / Chi.
  - Xóa khoản thu/chi theo quy trình 2 bước (trang xác nhận).
- **Giao diện đáp ứng theo quy ước ứng dụng:**
  - Điện thoại (`< 768px`, kiểm thử `360px` và `390px`): luôn hiện danh sách thẻ dọc, 4 ô tổng hợp xếp lưới 2×2 gọn gàng, thanh lọc xếp chồng không tràn ngang, cỡ chữ `>= 16px`, vùng bấm `>= 48px` (`min-h-12`).
  - Máy tính (`>= 768px`): mặc định dạng bảng, có nút chuyển giữa **Danh sách** và **Bảng** (cookie `tc-dang`).
- **Quyền:**
  - **Xem:** mọi Huynh trưởng đang sinh hoạt trong đơn vị đều xem được toàn bộ số liệu và các khoản thu/chi để minh bạch tài chính.
  - **Ghi (thêm, sửa, xóa khoản và mở/sửa/xóa sổ hoạt động):** **Thủ quỹ** (`treasurer`) và **Quản trị viên** (`is_admin`, tránh khóa đơn vị nhỏ chưa gán Thủ quỹ). Mọi Huynh trưởng khác (kể cả Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Đoàn trưởng, Huynh trưởng thường không phải QTV) chỉ xem và nhận lỗi `403` ở mọi `POST`.

## User stories
- Là Thủ quỹ, tôi muốn ghi nhanh từng khoản thu, khoản chi và xem ngay quỹ hiện còn của đơn vị mà không cần tạo bảng tính phức tạp.
- Là Thủ quỹ, tôi muốn mở riêng một sổ thu chi cho kỳ Trại hè hoặc Đại lễ Phật đản để tổng kết thu chi hoạt động đó rành mạch.
- Là Huynh trưởng trong đơn vị, tôi muốn xem sổ thu chi trên điện thoại bất cứ lúc nào để nắm tình hình tài chính minh bạch.

## Tiêu chí chấp nhận
- [ ] **AC1 — Xem minh bạch & tính số dư đúng:** Mọi Huynh trưởng mở được `/don-vi/:unit/thu-chi`; số liệu `Hiện còn = Số dư đầu kỳ + Tổng thu − Tổng chi` tính chính xác cho cả Quỹ hiện còn lẫn từng sổ hoạt động; mở trang lần đầu (`GET`) không ghi dữ liệu thừa vào CSDL.
- [ ] **AC2 — Quản lý sổ hoạt động và khoản thu/chi:** Thủ quỹ cập nhật được số dư đầu kỳ quỹ chính, mở/sửa/xóa 2 bước sổ hoạt động, thêm/sửa/xóa 2 bước khoản thu/chi, lọc theo Thu/Chi và tìm không dấu; dữ liệu sai (số tiền `<= 0`, thiếu nội dung, ngày sai) báo lỗi `422`.
- [ ] **AC3 — Phân quyền chặt:** Thủ quỹ và Quản trị viên ghi được; Gia trưởng / Thư ký / Đoàn trưởng / Huynh trưởng thường (không phải Thủ quỹ hay QTV) chỉ xem, ẩn mọi nút ghi và bị chặn `403` ở mọi `POST`.
- [ ] **AC4 — Bảo toàn quỹ chung & liên kết Drive:** Không thể xóa sổ quỹ chung (`409`); khi đơn vị kết nối Drive có nút mở thẳng thư mục `Hành chính › Tài chính`.
- [ ] **AC5 — Cách ly đơn vị và RLS:** Hai bảng `finance_book` và `finance_entry` có RLS `unit_isolation`, quyền tối thiểu cho `aolam_app`, `ON DELETE SET NULL` khi xóa người ghi và không đọc/ghi chéo đơn vị.
- [ ] **AC6 — Giao diện điện thoại và máy tính:** Ở `360px` không tràn ngang, hiện danh sách dọc, chữ `>= 16px`, nút `>= 48px`; ở máy tính mặc định dạng bảng và chuyển đổi được Danh sách / Bảng.

## Ngoài phạm vi
- Đính kèm hóa đơn/chứng từ trực tiếp trên từng dòng thu chi (người dùng lưu chứng từ vào thư mục `Hành chính › Tài chính` trên Drive).
- Xuất báo cáo tài chính định kỳ ra Excel/PDF, duyệt chi nhiều bước, nhiều quỹ tiền mặt/ngân hàng hoặc đối soát sao kê.
- Tích hợp công cụ AI cho dữ liệu tài chính (spec 017).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- Quyền chỉnh sửa Thu chi nên để **Thủ quỹ + Quản trị viên** (để đơn vị nhỏ chưa gán Thủ quỹ vẫn dùng được), thu hẹp **chỉ Thủ quỹ**, hay mở cho cả **Thường vụ + Quản trị viên**?
- Có cần gắn trực tiếp sổ thu chi hoạt động với một mục `Hoạt động` (spec 012) đã tạo sẵn thay vì nhập tên tự do không?
