# Spec 010: User guide (Tài liệu hướng dẫn sử dụng)

Trạng thái: Approved
Phê duyệt: 12/12/2026, PO duyệt spec, plan, tasks trong PR https://github.com/ducchetrongminh/aolam/pull/85 (PO chuyển số từ 009 thành 010)
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/55; hiến pháp IV (không phải sản phẩm chính thức), V (giao diện tiếng Việt), VI (bảo vệ dữ liệu), IX (điện thoại và máy tính); spec 004 (trang giới thiệu)

## Tại sao
Huynh trưởng mới dùng ứng dụng không có chỗ nào đọc cách làm: tạo đơn vị, mời Huynh trưởng, nhập danh sách Đoàn sinh từ Excel, điểm danh hằng tuần. Họ phải hỏi người khác, nhất là Huynh trưởng lớn tuổi ít quen công nghệ. Người vận hành mất công trả lời cùng câu hỏi nhiều lần.

## Cái gì
Mục **Hướng dẫn sử dụng** bằng tiếng Việt, mở được từ trong ứng dụng (mục "Hướng dẫn" ở thanh điều hướng) và từ trang giới thiệu. Gồm một **trang mục lục** liệt kê các **bài hướng dẫn**; mỗi bài là một trang nhỏ riêng cho một việc cần làm, có các bước ngắn, viết cho người không rành công nghệ. Bài mới thêm dần theo thời gian (PO, 12/12/2026: sau này còn mở rộng). Các bài đầu tiên:
- Bắt đầu: đăng nhập Google, tạo đơn vị hoặc vào đơn vị qua link mời.
- Huynh trưởng: duyệt người xin vào, gán chức vụ, phụ trách Đoàn (spec 002).
- Đoàn sinh: xem, thêm, sửa, chuyển Đoàn, đổi trạng thái (spec 001).
- Hồ sơ và số danh bộ: ghi lý lịch, tu học, đặt số danh bộ, xuất hồ sơ ra Word (spec 009; bài thêm 12/12/2026 khi spec 009 vào).
- Nhập danh sách Đoàn sinh từ Excel/Google Sheets (spec 003).
- Sinh hoạt hằng tuần: đặt ngày sinh hoạt, ghi sĩ số, điểm danh (spec 007).
- Xuất dữ liệu của đơn vị (spec 006) và xóa đơn vị (spec 005).
- Góp ý / Báo lỗi (spec 008).
- Hỏi đáp: vài câu hỏi thường gặp rút từ các spec; PO bổ sung dần khi biết người dùng hay hỏi gì.

Chung:
- Đọc được khi chưa đăng nhập (người mới cần đọc trước khi tạo đơn vị).
- Trang mục lục có ô tìm bài theo chữ; mỗi bài có liên kết về mục lục và sang bài trước, bài sau.
- Mỗi bài ghi rõ **ai làm được** (theo tác nhân trong `actors.md`), để người không đủ quyền biết cần nhờ ai.
- Bài có hình chụp màn hình ở các bước khó (nhập Excel, điểm danh). Hình dùng **dữ liệu giả** (hiến pháp VI) và **được nén trước khi lưu vào kho mã**, để kho mã không phình theo thời gian.
- Mỗi bài nói rõ ứng dụng là dự án cộng đồng, không phải sản phẩm chính thức (hiến pháp IV).
- Nội dung nằm trong kho mã, cập nhật cùng spec: spec đổi hành vi thì bài hướng dẫn phải đổi theo.
- Không làm bản in / PDF riêng; trình duyệt tự in được.

## User stories
- Là Huynh trưởng mới, tôi muốn đọc từng bước tạo đơn vị và mời các Huynh trưởng khác để tự làm được mà không phải hỏi.
- Là Thư ký, tôi muốn biết cách nhập danh sách Đoàn sinh từ Excel và sửa lỗi khi nhập để không phải gõ tay từng người.
- Là Đoàn trưởng, tôi muốn biết cách điểm danh trên điện thoại ngay tại buổi sinh hoạt.
- Là người vận hành, tôi muốn gửi một đường link cho người hỏi thay vì trả lời lại từng lần.

## Tiêu chí chấp nhận
- [x] KHI chưa đăng nhập VÀ mở trang mục lục hoặc một bài THÌ xem được đầy đủ, không bị chuyển sang đăng nhập.
- [x] KHI đã đăng nhập THÌ thấy mục "Hướng dẫn" ở thanh điều hướng của mọi màn hình; bấm vào mở trang mục lục.
- [x] KHI ở trang giới thiệu THÌ có liên kết tới trang mục lục.
- [x] Trang mục lục liệt kê mọi bài, mỗi bài có tên và một dòng mô tả; bấm vào mở đúng bài.
- [x] KHI gõ chữ vào ô tìm THÌ chỉ còn các bài có chữ đó trong tên hoặc mô tả; xóa chữ thì hiện lại đủ.
- [x] Mỗi bài có liên kết về mục lục; bài đứng giữa có liên kết sang bài trước và bài sau.
- [x] Có đủ các bài: bắt đầu, Huynh trưởng, Đoàn sinh, nhập từ Excel, sinh hoạt hằng tuần, xuất và xóa dữ liệu, góp ý / báo lỗi, hỏi đáp.
- [x] Mỗi bài ghi rõ những tác nhân làm được việc đó, khớp với `actors.md`.
- [x] Mọi chữ trên trang là tiếng Việt.
- [x] Mỗi bài ghi rõ ứng dụng không phải sản phẩm chính thức của tổ chức.
- [x] Hình minh họa chỉ dùng dữ liệu giả; kiểm thử không tìm thấy họ tên hay dữ liệu thật.
- [x] Mỗi tệp hình trong kho mã đã nén (không quá khoảng 150 KB, cạnh dài nhất không quá 1000 px); lệnh tạo hình tự nén.
- [x] KHI mở trên điện thoại THÌ không phải cuộn ngang, chữ đọc được; trên máy tính dòng chữ không giãn kín màn hình rộng.
- [x] Mọi liên kết trong các trang mở đúng nơi, không dẫn tới trang lỗi.

## Ngoài phạm vi
- Video hướng dẫn.
- Hướng dẫn từng bước hiện ngay trên màn hình (tour, gợi ý nổi).
- Bản in / PDF riêng.
- Bản dịch ngoài tiếng Việt (ADR 0002).
- Hướng dẫn cho Đoàn sinh, phụ huynh (họ không đăng nhập).
- Tài liệu cho người vận hành / lập trình viên (đã có `docs/operations/`).
- Chatbot hỏi đáp.

## Câu hỏi mở
Không còn. PO đã trả lời 12/12/2026: nhiều trang nhỏ, sau này mở rộng; có hình, nén khi lưu vào kho mã; không bản in / PDF; câu hỏi thường gặp chưa biết, bổ sung dần; Claude soạn chữ, PO duyệt.
