# Spec 005: Delete unit (Xóa toàn bộ đơn vị)

Trạng thái: Draft
Phê duyệt: chưa
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/11; spec 002 (Ngoài phạm vi: xóa đơn vị đã có Đoàn sinh); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0011 (thành viên và tài khoản).

## Tại sao
Spec 002 chỉ cho xóa đơn vị chưa có Đoàn sinh. Khi đơn vị ngừng dùng ứng dụng hoặc rút lại sự đồng ý, dữ liệu trẻ em của đơn vị vẫn nằm lại trên hệ thống mà không ai xóa được.

## Cái gì
Người quản lý xóa được cả đơn vị cùng mọi dữ liệu của đơn vị: Huynh trưởng, Đoàn sinh (kể cả đã nghỉ), quá trình tu học, Đoàn, Đội/Chúng/Đàn, danh sách email, yêu cầu tham gia, link chung.
- Trước khi xóa, ứng dụng cho tải về toàn bộ dữ liệu của đơn vị (không bắt buộc).
- Xác nhận chặt: người quản lý gõ lại đúng tên đơn vị mới xóa được.
- Xóa xong, link chung không còn vào được; mọi Huynh trưởng mất quyền vào đơn vị. Tài khoản Google của họ ở đơn vị khác không đổi.
- Xóa là vĩnh viễn trong ứng dụng, không có nút hoàn tác.
- Bản ghi đồng ý điều khoản dữ liệu của đơn vị được giữ lại làm bằng chứng (như spec 002 đã làm với email Huynh trưởng).
- Dữ liệu còn nằm trong cửa sổ khôi phục của Neon và bản sao lưu cho đến khi hết hạn; trang xác nhận nói rõ điều này và ghi số ngày theo cấu hình hiện hành.

## User stories
- Là người quản lý, tôi muốn xóa toàn bộ đơn vị khi đơn vị ngừng dùng ứng dụng, để dữ liệu trẻ em không còn trên hệ thống.
- Là người quản lý, tôi muốn tải dữ liệu về trước khi xóa, để đơn vị còn giữ bản của mình.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý của đơn vị có Đoàn sinh VÀ gõ đúng tên đơn vị THÌ đơn vị và mọi dữ liệu liệt kê ở trên bị xóa.
- [ ] KHI tên gõ vào không khớp THÌ không xóa gì.
- [ ] KHI Huynh trưởng không phải người quản lý THÌ không thấy nút xóa và gọi trực tiếp bị từ chối.
- [ ] KHI xóa đơn vị A THÌ dữ liệu đơn vị B không đổi.
- [ ] KHI đơn vị đã xóa THÌ mở link chung báo không tìm thấy đơn vị.
- [ ] KHI người quản lý chọn tải dữ liệu THÌ nhận được tệp chứa mọi dữ liệu của đơn vị trước khi xóa.
- [ ] Trang xác nhận nêu cửa sổ khôi phục của Neon và bản sao lưu.

## Ngoài phạm vi
- Xóa một Đoàn sinh riêng lẻ (đã có ở spec 001).
- Xóa các bản sao lưu của Neon trước hạn.
- Xóa tài khoản Google của người dùng.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. Làm trước hay sau khi đơn vị thật bắt đầu dùng dữ liệu thật?
2. Ai được xóa: Thường vụ và Quản trị viên (như người quản lý), hay chỉ Quản trị viên?
3. Có cần thêm bước chờ (vd. 7 ngày, hủy được) trước khi xóa thật không, hay xóa ngay?
4. Tệp tải về có định dạng gì (xlsx như spec 003, hay thêm JSON)?
5. Plan sẽ đổi `Member.unit_id` từ `RESTRICT` sang xóa dây chuyền (ADR mới); PO đồng ý hướng này?
