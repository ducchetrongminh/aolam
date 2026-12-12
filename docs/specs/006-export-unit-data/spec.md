# Spec 006: Export unit data (Xuất toàn bộ dữ liệu đơn vị)

Trạng thái: Implemented
Phê duyệt: khi PO merge https://github.com/ducchetrongminh/aolam/pull/75 (PO trả lời câu hỏi mở 10/12/2026)
Sửa đổi: 10/12/2026 — sheet Đoàn sinh thêm ngày sinh, ngày vào GĐPT, ngày Quy y, trại (năm dự, đạt hay chưa); sheet Huynh trưởng bỏ cột giới tính, vì ứng dụng chưa lưu giới tính Huynh trưởng, khi nào có thì xuất (PO). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/76. Sửa đổi 10/12/2026 (PO, xem mock-up): màn hình gọi là "Xuất dữ liệu", không liệt kê các sheet. Phê duyệt: khi PO merge https://github.com/ducchetrongminh/aolam/pull/78. Sửa đổi 10/12/2026 (spec 007 phần 1, PO): thêm sheet thứ tư "Sĩ số" (mỗi tuần mỗi Đoàn một dòng, cộng dòng Ban Thường vụ); sheet này không có cột "Mã" của dòng, vì mỗi lần lưu tuần ghi lại các dòng, mà có "Mã Đoàn"; dòng nhận bằng ngày sinh hoạt và Đoàn. Phê duyệt: khi PO merge https://github.com/ducchetrongminh/aolam/pull/80. Sửa đổi 11/12/2026 (spec 007 phần 2, PO): thêm sheet thứ năm "Điểm danh" (mỗi người trong mỗi bản điểm danh một dòng: ngày sinh hoạt, Đoàn, Mã, họ tên, Đoàn sinh hay Huynh trưởng, trạng thái); "Mã" là mã của người trong sheet Đoàn sinh hoặc Huynh trưởng. Phê duyệt: khi PO merge PR này. Sửa đổi 11/12/2026 (spec 009): cột "Ngày Quy y" của sheet Đoàn sinh đang chứa ngày phát nguyện, sửa nhãn thành "Ngày phát nguyện" và thêm cột "Ngày Quy y" thật; thêm các cột mới của spec 009 (sheet Đoàn sinh, Huynh trưởng). Phê duyệt: khi PO merge PR của spec 009. Sửa đổi 12/12/2026 (spec 009, PO): cột trại của sheet Đoàn sinh là "Ngày dự trại …" (ngày đủ) thay cho "Năm dự trại …". Sửa đổi 12/12/2026 (spec 012): thêm sheet thứ sáu "Hoạt động" (mỗi hoạt động một dòng: tên, loại, ngày bắt đầu, ngày kết thúc, địa điểm, số khách, ghi chú) và sheet thứ bảy "Tham dự hoạt động" (mỗi người mỗi hoạt động một dòng: hoạt động, ngày, Mã, họ tên, Đoàn sinh hay Huynh trưởng, Đoàn lúc ghi). Phê duyệt: khi PO merge PR của spec 012. Sửa đổi 12/12/2026 (spec 011, PO): thêm sheet "Khí mãnh" (đứng sau Điểm danh, trước Hoạt động) (mỗi khí mãnh một dòng: tên, Thuộc về, loại, số lượng, vị trí, ghi chú; "Cả đơn vị" hoặc tên Đoàn ở cột Thuộc về). Phê duyệt: khi PO merge PR của spec 011.
Sửa đổi: 12/12/2026 — sheet Đơn vị thêm cột "Giới thiệu đơn vị" (giá trị đang hiện ở trang chủ đơn vị; ô trống nếu đã xóa hết) vì spec 015 thêm trường này. Phê duyệt sửa đổi: khi PO merge PR chứa sửa đổi này.
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/47; spec 005 (nút "Tải dữ liệu" đang tắt trên trang xác nhận xóa); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0013 (đọc, ghi file bảng tính); ADR 0015 (mã số nguyên); issue https://github.com/ducchetrongminh/aolam/issues/12 (xuất dữ liệu một người, làm riêng).

## Tại sao
Dữ liệu là của đơn vị; đơn vị phải lấy ra được, đọc được mà không cần ứng dụng. Hiện không có cách nào, phải chép tay từ màn hình. Ba trường hợp (PO):
- Đơn vị chuyển sang quản lý bằng Excel/Google Sheets, không dùng ứng dụng nữa.
- Đơn vị chủ động sao lưu dữ liệu của mình.
- Đơn vị tải dữ liệu về trước khi xóa đơn vị (spec 005).

## Cái gì
Thường vụ và Quản trị viên (người quản lý) tải về **một tệp Excel (.xlsx)** chứa toàn bộ dữ liệu của đơn vị đang mở (PO).
- **Mỗi bảng một sheet** (PO). Tên sheet, tên cột bằng tiếng Việt.
- **Mã là số nguyên** (PO): mỗi sheet có cột "Mã", là mã của dòng trong ứng dụng (ADR 0015), giữ nguyên giữa các lần xuất, nên so được hai bản sao lưu.
- **Chỉ bảng liên quan** (PO): không xuất danh mục tỉnh thành, phường xã, phiên đăng nhập, link chung, danh sách email được phép vào, yêu cầu tham gia, bản ghi đồng ý điều khoản (PO, 10/12/2026). Phường/xã, tỉnh ghi thành tên.
- **Danh sách nhỏ ghi thành tên** (PO): Đoàn, Đội/Chúng/Đàn, chức vụ ghi thành chữ ngay trong dòng của người; nhiều giá trị nối bằng dấu phẩy (PO, 10/12/2026).
- Giá trị mã hóa ghi thành chữ tiếng Việt như trên màn hình (vd. "Đang sinh hoạt", "Nam", "Oanh Vũ"); ngày ghi kiểu ngày của Excel, hiển thị dd/mm/yyyy.
- Ba sheet (PO, 10/12/2026):
  - **Đơn vị**: mã, tên, phường/xã, tỉnh, tên chùa, địa chỉ chùa, ngày tạo.
  - **Đoàn sinh**: mã, họ tên, pháp danh, ngày sinh, giới tính, tình trạng, ngày vào GĐPT, ngày Quy y, Đoàn, Đội/Chúng/Đàn, vai trò trong Đội, bậc hiện tại, ngày lên từng bậc, ngày thi từng bậc, năm dự và đạt (Có/Không) từng trại, tên và số điện thoại phụ huynh, ngày thêm.
  - **Huynh trưởng**: mã, họ tên, pháp danh, tình trạng, email đăng nhập, Quản trị viên (Có/Không), chức vụ (vd. "Liên Đoàn trưởng, Đoàn trưởng Oanh Vũ Nam"), phụ trách Đoàn (vd. "Thiếu Nam, Thiếu Nữ"), ngày thêm.
- Tải được ở: trang cài đặt đơn vị, và link "Xuất dữ liệu đơn vị" trên trang xác nhận xóa (spec 005), kể cả khi đơn vị đang chờ xóa.
- Trước khi tải, nhắc: tệp chứa dữ liệu cá nhân của trẻ em; giữ cẩn thận, không gửi lên nhóm chung.

## User stories
- Là người quản lý, tôi muốn tải toàn bộ dữ liệu đơn vị thành một tệp Excel để tiếp tục quản lý bằng Excel/Google Sheets mà không cần ứng dụng.
- Là người quản lý, tôi muốn tải dữ liệu định kỳ để đơn vị tự giữ bản sao lưu.
- Là người quản lý, tôi muốn tải dữ liệu trước khi xóa đơn vị để đơn vị còn giữ bản của mình.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý bấm "Xuất dữ liệu đơn vị" rồi "Tải tệp Excel" THÌ nhận một tệp .xlsx mở được bằng Excel và Google Sheets, có đúng ba sheet Đơn vị, Đoàn sinh, Huynh trưởng (spec 007 thêm sheet Sĩ số và Điểm danh, xem Sửa đổi).
- [ ] KHI mở tệp THÌ cột Mã là số nguyên, không có UUID; tải hai lần liên tiếp THÌ cùng một người có cùng mã.
- [ ] KHI Đoàn sinh thuộc một Đoàn và Đội THÌ dòng của Đoàn sinh ghi tên Đoàn, tên Đội.
- [ ] KHI Huynh trưởng giữ nhiều chức vụ hoặc phụ trách nhiều Đoàn THÌ một dòng, các giá trị nối bằng dấu phẩy.
- [ ] KHI tệp có dữ liệu đơn vị A THÌ không có dòng nào của đơn vị B.
- [ ] KHI Huynh trưởng không phải Thường vụ hay Quản trị viên THÌ không thấy nút tải và gọi trực tiếp bị từ chối.
- [ ] KHI đơn vị đang chờ xóa THÌ người quản lý vẫn tải được.
- [ ] Đoàn sinh đã nghỉ và Huynh trưởng ngừng sinh hoạt cũng có trong tệp.
- [ ] Tệp không có email được phép vào, yêu cầu tham gia, link chung, bản ghi đồng ý điều khoản.
- [ ] Ngày trong tệp là ô ngày của Excel, hiển thị dd/mm/yyyy.
- [ ] Màn hình tải dùng được trên điện thoại và máy tính.

## Ngoài phạm vi
- Xuất dữ liệu một người cho chủ thể dữ liệu (issue #12).
- Định dạng khác (CSV, PDF), báo cáo theo Nội quy, in danh bộ.
- Khôi phục: nhập lại tệp này vào ứng dụng.
- Sao lưu tự động theo lịch.
  *(12/12/2026, spec 013: thêm nút "Lưu bản sao lưu lên Drive" trên trang này, gửi đúng tệp Excel này lên Tệp › Hành chính › Sao lưu. Vẫn không tự động theo lịch.)*
- Lịch sử thay đổi (ứng dụng không lưu).

## Câu hỏi mở
Không còn. PO đã trả lời ngày 10/12/2026: danh sách sheet ổn; chức vụ và phụ trách Đoàn gộp vào sheet Huynh trưởng, nối bằng dấu phẩy; không xuất email được phép vào, yêu cầu tham gia, bản ghi đồng ý điều khoản; Thường vụ và Quản trị viên được tải; thêm mục đích sao lưu; mã dùng số nguyên trong cơ sở dữ liệu (ADR 0015).
