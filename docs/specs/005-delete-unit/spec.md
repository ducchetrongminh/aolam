# Spec 005: Delete unit (Xóa toàn bộ đơn vị)

Trạng thái: Approved
Phê duyệt: khi PO merge https://github.com/ducchetrongminh/aolam/pull/73 (PO trả lời câu hỏi mở 10/12/2026)
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/11; spec 002 (Ngoài phạm vi: xóa đơn vị đã có Đoàn sinh); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0011 (thành viên và tài khoản).

## Tại sao
Spec 002 chỉ cho xóa đơn vị chưa có Đoàn sinh. Khi đơn vị ngừng dùng ứng dụng hoặc rút lại sự đồng ý, dữ liệu trẻ em của đơn vị vẫn nằm lại trên hệ thống mà không ai xóa được.

## Cái gì
Thường vụ và Quản trị viên (người quản lý) xóa được cả đơn vị cùng mọi dữ liệu: Huynh trưởng, Đoàn sinh (kể cả đã nghỉ), quá trình tu học, Đoàn, Đội/Chúng/Đàn, danh sách email, yêu cầu tham gia, link chung (PO).
- Xóa qua hai bước như spec 002: xác nhận, rồi gõ lại đúng tên đơn vị.
- **Chờ 7 ngày** (PO): sau khi xác nhận, đơn vị chuyển sang "đang chờ xóa" rồi mới xóa thật vào cuối ngày thứ 7. Trong thời gian chờ, mọi người quản lý thấy thông báo và nút **Hủy xóa**; người khác không dùng được đơn vị (link chung báo đơn vị tạm ngưng). Hủy xóa thì đơn vị dùng lại bình thường.
- Xóa thật là vĩnh viễn trong ứng dụng. Link chung không còn vào được; tài khoản Google của Huynh trưởng ở đơn vị khác không đổi.
- Xóa xong không giữ lại gì về đơn vị, kể cả bản ghi đồng ý điều khoản dữ liệu và email người đồng ý (PO, 10/12/2026). Spec 002 chỉ giữ bản ghi này khi xóa một Huynh trưởng, không khi xóa cả đơn vị.
- Dữ liệu còn trong cửa sổ khôi phục của Neon và bản sao lưu đến khi hết hạn; trang xác nhận nói rõ và ghi số ngày theo cấu hình hiện hành.
- **Tải dữ liệu trước khi xóa**: chưa làm ở spec này. Trang xác nhận có sẵn chỗ cho nút "Tải dữ liệu" nhưng đang tắt, ghi "sắp có". Spec riêng sẽ làm việc xuất toàn bộ dữ liệu (PO định hướng: một tệp Excel, mỗi bảng một sheet).

## User stories
- Là người quản lý, tôi muốn xóa toàn bộ đơn vị khi đơn vị ngừng dùng ứng dụng, để dữ liệu trẻ em không còn trên hệ thống.
- Là người quản lý, tôi muốn tải dữ liệu về trước khi xóa, để đơn vị còn giữ bản của mình.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý của đơn vị có Đoàn sinh gõ đúng tên đơn vị THÌ đơn vị chuyển sang "đang chờ xóa", chưa mất dữ liệu.
- [ ] KHI tên gõ vào không khớp THÌ không đổi gì.
- [ ] KHI Huynh trưởng không phải người quản lý THÌ không thấy nút xóa và gọi trực tiếp bị từ chối.
- [ ] KHI đơn vị đang chờ xóa THÌ người quản lý thấy thông báo ngày xóa và nút Hủy xóa; người khác và link chung báo đơn vị tạm ngưng.
- [ ] KHI người quản lý hủy xóa THÌ đơn vị dùng lại như trước, dữ liệu nguyên vẹn.
- [ ] KHI đủ 7 ngày THÌ mọi dữ liệu của đơn vị bị xóa; link chung báo không tìm thấy đơn vị.
- [ ] KHI xóa đơn vị A THÌ dữ liệu đơn vị B không đổi.
- [ ] Trang xác nhận nêu cửa sổ khôi phục của Neon và bản sao lưu, và có nút "Tải dữ liệu" đang tắt.

## Ngoài phạm vi
- Xuất toàn bộ dữ liệu (spec riêng).
- Xóa một Đoàn sinh riêng lẻ (đã có ở spec 001).
- Xóa các bản sao lưu của Neon trước hạn.
- Xóa tài khoản Google của người dùng.

## Câu hỏi mở
Không còn. PO đã trả lời ngày 10/12/2026: làm ngay; Thường vụ và Quản trị viên được xóa; chờ 7 ngày; xuất dữ liệu làm riêng. Cách xử lý ràng buộc xóa của cơ sở dữ liệu thuộc plan.
