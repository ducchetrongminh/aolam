# Spec 006: Export unit data (Xuất toàn bộ dữ liệu đơn vị)

Trạng thái: Draft
Phê duyệt: chưa
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/47; spec 005 (nút "Tải dữ liệu" đang tắt trên trang xác nhận xóa); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0013 (đọc, ghi file bảng tính); issue https://github.com/ducchetrongminh/aolam/issues/12 (xuất dữ liệu một người, làm riêng).

## Tại sao
Đơn vị có thể ngừng dùng ứng dụng: chuyển sang Excel/Google Sheets, hoặc xóa đơn vị (spec 005). Hiện không có cách lấy dữ liệu ra, phải chép tay từ màn hình. Dữ liệu là của đơn vị; đơn vị phải mang đi được, đọc được mà không cần ứng dụng.

## Cái gì
Người quản lý (Thường vụ, Quản trị viên) tải về **một tệp Excel (.xlsx)** chứa toàn bộ dữ liệu của đơn vị đang mở (PO).
- **Mỗi bảng một sheet** (PO). Tên sheet, tên cột bằng tiếng Việt.
- **Mã là số nguyên** (PO): mỗi sheet có cột "STT" 1, 2, 3…; sheet khác tham chiếu tới dòng nào thì ghi STT đó. Mã chỉ có nghĩa trong tệp này.
- **Chỉ bảng liên quan** (PO): không xuất danh mục tỉnh thành, phường xã, phiên đăng nhập, link chung. Phường/xã, tỉnh ghi thành tên.
- **Danh sách nhỏ ghi thành tên** (PO): Đoàn, Đội/Chúng/Đàn ghi tên ngay trong dòng của người, không cần sheet riêng để tra mã.
- Giá trị mã hóa ghi thành chữ tiếng Việt như trên màn hình (vd. "Đang sinh hoạt", "Nam", "Oanh Vũ"); ngày ghi kiểu ngày của Excel, hiển thị dd/mm/yyyy.
- Sheet dự kiến (PO duyệt ở câu hỏi mở):
  - **Đơn vị**: tên, phường/xã, tỉnh, tên chùa, địa chỉ chùa, ngày tạo.
  - **Đoàn sinh**: STT, họ tên, pháp danh, giới tính, tình trạng, Đoàn, Đội/Chúng/Đàn, vai trò trong Đội, bậc hiện tại, ngày lên từng bậc, ngày thi từng bậc, tên và số điện thoại phụ huynh, ngày thêm.
  - **Huynh trưởng**: STT, họ tên, pháp danh, giới tính, tình trạng, email đăng nhập, Quản trị viên (Có/Không), ngày thêm.
  - **Chức vụ**: STT Huynh trưởng, họ tên (để đọc), chức vụ, Đoàn (nếu chức vụ theo Đoàn).
  - **Phụ trách Đoàn**: STT Huynh trưởng, họ tên, Đoàn.
- Tải được ở: trang cài đặt đơn vị, và nút "Tải dữ liệu" trên trang xác nhận xóa (spec 005), kể cả khi đơn vị đang chờ xóa.
- Trước khi tải, nhắc: tệp chứa dữ liệu cá nhân của trẻ em; giữ cẩn thận, không gửi lên nhóm chung.

## User stories
- Là người quản lý, tôi muốn tải toàn bộ dữ liệu đơn vị thành một tệp Excel để tiếp tục quản lý bằng Excel/Google Sheets mà không cần ứng dụng.
- Là người quản lý, tôi muốn tải dữ liệu trước khi xóa đơn vị để đơn vị còn giữ bản của mình.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý bấm "Tải dữ liệu" THÌ nhận một tệp .xlsx mở được bằng Excel và Google Sheets, đủ các sheet ở trên.
- [ ] KHI mở tệp THÌ không có mã UUID nào; mỗi sheet có STT số nguyên bắt đầu từ 1; STT tham chiếu trỏ đúng người.
- [ ] KHI Đoàn sinh thuộc một Đoàn và Đội THÌ dòng của Đoàn sinh ghi tên Đoàn, tên Đội.
- [ ] KHI tệp có dữ liệu đơn vị A THÌ không có dòng nào của đơn vị B.
- [ ] KHI Huynh trưởng không phải người quản lý THÌ không thấy nút tải và gọi trực tiếp bị từ chối.
- [ ] KHI đơn vị đang chờ xóa THÌ người quản lý vẫn tải được từ trang chờ xóa.
- [ ] Đoàn sinh đã nghỉ và Huynh trưởng ngừng sinh hoạt cũng có trong tệp.
- [ ] Ngày trong tệp là ô ngày của Excel, hiển thị dd/mm/yyyy.
- [ ] Màn hình tải dùng được trên điện thoại và máy tính.

## Ngoài phạm vi
- Xuất dữ liệu một người cho chủ thể dữ liệu (issue #12).
- Định dạng khác (CSV, PDF), báo cáo theo Nội quy, in danh bộ.
- Nhập lại tệp này vào ứng dụng.
- Lịch sử thay đổi (ứng dụng không lưu).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. Danh sách sheet và cột ở trên đủ chưa, có bỏ gì không?
2. Chức vụ, phụ trách Đoàn: để sheet riêng như trên, hay gộp thành chữ trong dòng Huynh trưởng (vd. "Đoàn trưởng Oanh Vũ Nam; Thư ký")? Gộp thì Excel dễ đọc hơn, sheet riêng thì dễ lọc.
3. Có xuất danh sách email được phép vào và yêu cầu tham gia đang chờ không? Đề xuất: không (chỉ dùng để vận hành ứng dụng).
4. Có xuất bản ghi đồng ý điều khoản (phiên bản, ngày, email người đồng ý) vào sheet Đơn vị không? Đề xuất: có.
5. Ai được tải: chỉ người quản lý (đề xuất), hay mọi Huynh trưởng?
