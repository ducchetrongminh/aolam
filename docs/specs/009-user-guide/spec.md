# Spec 009: User guide (Tài liệu hướng dẫn sử dụng)

Trạng thái: Approved
Phê duyệt: 12/12/2026, PO duyệt trong PR https://github.com/ducchetrongminh/aolam/pull/85
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/55; hiến pháp IV (không phải sản phẩm chính thức), V (giao diện tiếng Việt), VI (bảo vệ dữ liệu), IX (điện thoại và máy tính); spec 004 (trang giới thiệu)

## Tại sao
Huynh trưởng mới dùng ứng dụng không có chỗ nào đọc cách làm: tạo đơn vị, mời Huynh trưởng, nhập danh sách Đoàn sinh từ Excel, điểm danh hằng tuần. Họ phải hỏi người khác, nhất là Huynh trưởng lớn tuổi ít quen công nghệ. Người vận hành mất công trả lời cùng câu hỏi nhiều lần.

## Cái gì
Một trang **Hướng dẫn sử dụng** bằng tiếng Việt, mở được từ trong ứng dụng (mục "Hướng dẫn" ở thanh điều hướng) và từ trang giới thiệu. Trang chia theo việc cần làm, mỗi việc có các bước ngắn, viết cho người không rành công nghệ:
- Bắt đầu: đăng nhập Google, tạo đơn vị hoặc vào đơn vị qua link mời.
- Huynh trưởng: duyệt người xin vào, gán chức vụ, phụ trách Đoàn (spec 002).
- Đoàn sinh: xem, thêm, sửa, chuyển Đoàn, đổi trạng thái (spec 001); nhập từ Excel/Google Sheets (spec 003).
- Sinh hoạt hằng tuần: đặt ngày sinh hoạt, ghi sĩ số, điểm danh (spec 007).
- Xuất dữ liệu của đơn vị (spec 006), xóa đơn vị (spec 005).
- Góp ý / Báo lỗi (spec 008) và câu hỏi thường gặp.

Chung:
- Đọc được khi chưa đăng nhập (người mới cần đọc trước khi tạo đơn vị).
- Có mục lục, bấm nhảy tới từng việc; có ô tìm trong trang.
- Mỗi việc ghi rõ **ai làm được** (theo tác nhân trong `actors.md`), để người không đủ quyền biết cần nhờ ai.
- Hình minh họa là ảnh chụp màn hình bằng **dữ liệu giả** (hiến pháp VI); không dùng dữ liệu thật của Đoàn sinh, phụ huynh.
- Trang nói rõ ứng dụng là dự án cộng đồng, không phải sản phẩm chính thức (hiến pháp IV).
- Nội dung nằm trong kho mã, cập nhật cùng spec: spec đổi hành vi thì hướng dẫn phải đổi theo.

## User stories
- Là Huynh trưởng mới, tôi muốn đọc từng bước tạo đơn vị và mời các Huynh trưởng khác để tự làm được mà không phải hỏi.
- Là Thư ký, tôi muốn biết cách nhập danh sách Đoàn sinh từ Excel và sửa lỗi khi nhập để không phải gõ tay từng người.
- Là Đoàn trưởng, tôi muốn biết cách điểm danh trên điện thoại ngay tại buổi sinh hoạt.
- Là người vận hành, tôi muốn gửi một đường link cho người hỏi thay vì trả lời lại từng lần.

## Tiêu chí chấp nhận
- [ ] KHI chưa đăng nhập VÀ mở trang hướng dẫn THÌ xem được toàn bộ nội dung, không bị chuyển sang đăng nhập.
- [ ] KHI đã đăng nhập THÌ thấy mục "Hướng dẫn" ở thanh điều hướng của mọi màn hình; bấm vào mở trang hướng dẫn.
- [ ] KHI ở trang giới thiệu THÌ có liên kết tới trang hướng dẫn.
- [ ] Trang có mục lục; bấm một mục thì nhảy tới đúng phần.
- [ ] Trang có đủ các phần: bắt đầu, Huynh trưởng, Đoàn sinh, nhập từ Excel, sinh hoạt hằng tuần, xuất dữ liệu, xóa đơn vị, góp ý / báo lỗi, câu hỏi thường gặp.
- [ ] Mỗi phần ghi rõ những tác nhân làm được việc đó, khớp với `actors.md`.
- [ ] Mọi chữ trên trang là tiếng Việt.
- [ ] Trang ghi rõ ứng dụng không phải sản phẩm chính thức của tổ chức.
- [ ] Hình minh họa chỉ dùng dữ liệu giả; kiểm thử không tìm thấy họ tên hay dữ liệu thật.
- [ ] KHI mở trên điện thoại THÌ không phải cuộn ngang, chữ đọc được; trên máy tính dòng chữ không giãn kín màn hình rộng.
- [ ] Mọi liên kết trong trang (nội bộ và tới màn hình khác) đều mở đúng nơi, không dẫn tới trang lỗi.

## Ngoài phạm vi
- Video hướng dẫn.
- Hướng dẫn từng bước hiện ngay trên màn hình (tour, gợi ý nổi).
- Bản dịch ngoài tiếng Việt (ADR 0002).
- Hướng dẫn cho Đoàn sinh, phụ huynh (họ không đăng nhập).
- Tài liệu cho người vận hành / lập trình viên (đã có `docs/operations/`).
- Chatbot hỏi đáp.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. Một trang dài có mục lục, hay nhiều trang nhỏ (mỗi việc một trang)? Đề xuất: một trang dài, dễ tìm bằng Ctrl+F và dễ in.
2. Có cần hình chụp màn hình không? Hình giúp dễ hiểu nhưng cũ nhanh khi giao diện đổi. Đề xuất: có hình cho vài bước khó (nhập Excel, điểm danh), còn lại chỉ chữ.
3. Có cần bản in / PDF không? Đề xuất: không, trình duyệt tự in được.
4. Ngoài các phần liệt kê ở trên, Huynh trưởng hay hỏi gì nữa để đưa vào câu hỏi thường gặp?
5. Ai viết nội dung: Claude soạn từ các spec đã có rồi PO đọc duyệt, hay PO tự viết?
