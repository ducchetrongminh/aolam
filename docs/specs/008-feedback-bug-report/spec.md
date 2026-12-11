# Spec 008: Feedback and bug report (Góp ý và báo lỗi)

Trạng thái: Draft
Phê duyệt: khi PO merge PR chứa spec này
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/14; hiến pháp VI (bảo vệ dữ liệu), IX (điện thoại và máy tính); ADR 0006 (cách ly dữ liệu giữa các đơn vị)

## Tại sao
Huynh trưởng dùng ứng dụng mà không có đường nào báo cho người vận hành khi thấy chỗ khó dùng hoặc bị lỗi; phải nhắn riêng, thiếu thông tin để tìm lỗi. Cần một nút ngay trong ứng dụng.

## Cái gì
Mọi Huynh trưởng đã đăng nhập thấy nút "Góp ý / Báo lỗi" ở mọi màn hình. Bấm vào mở một biểu mẫu, chọn một trong hai loại:
- **Góp ý**: nhập nội dung chữ, đính kèm được hình (không bắt buộc).
- **Báo lỗi**: như Góp ý, và ứng dụng tự gửi kèm thông tin để tìm lỗi (xem dưới).

Chung:
- Hình được **nén trước khi lưu** để giảm dung lượng; tối đa 3 hình mỗi lần gửi.
- Gửi xong có thông báo "Đã gửi, cảm ơn".
- Người vận hành xem được danh sách các lần gửi (loại, nội dung, hình, đơn vị, người gửi, ngày).

Thông tin kèm theo khi Báo lỗi (tự động, người gửi xem được trước khi gửi):
- Trình duyệt và hệ điều hành, cỡ màn hình.
- Trang đang mở (đường dẫn), giờ gửi.
- Lỗi gần nhất trên trang (nếu có) và vài yêu cầu gần nhất tới máy chủ (đường dẫn, mã trạng thái; không có nội dung).
- Mã phiên đăng nhập và mã người gửi, mã đơn vị.
- Không kèm dữ liệu cá nhân của Đoàn sinh, phụ huynh (hiến pháp VI); không kèm nội dung ô nhập hay nội dung trả về từ máy chủ.

## User stories
- Là Huynh trưởng, tôi muốn gửi góp ý kèm hình chụp màn hình để người vận hành hiểu tôi muốn gì.
- Là Huynh trưởng, tôi muốn báo lỗi chỉ bằng vài chạm mà không phải tự mô tả máy, trình duyệt.
- Là người vận hành, tôi muốn có thông tin kỹ thuật kèm theo để tìm và sửa lỗi.

## Tiêu chí chấp nhận
- [ ] KHI Huynh trưởng đã đăng nhập mở bất kỳ màn hình nào THÌ thấy nút "Góp ý / Báo lỗi".
- [ ] KHI chọn Góp ý, nhập chữ rồi gửi THÌ lần gửi được lưu với loại, nội dung, đơn vị, người gửi, ngày.
- [ ] KHI đính kèm hình THÌ hình được nén và lưu nhỏ hơn bản gốc; hình lớn hơn giới hạn vẫn nhận được sau khi nén.
- [ ] KHI đính kèm hơn 3 hình, hoặc tệp không phải hình THÌ bị từ chối kèm thông báo tiếng Việt.
- [ ] KHI chọn Báo lỗi THÌ thấy trước thông tin kỹ thuật sẽ gửi; gửi xong thông tin được lưu cùng lần gửi.
- [ ] KHI nội dung trống (và không có hình) THÌ không gửi được.
- [ ] Thông tin kỹ thuật không chứa nội dung ô nhập, nội dung trả về của máy chủ, họ tên hay dữ liệu Đoàn sinh.
- [ ] KHI chưa đăng nhập THÌ không gửi được, gọi trực tiếp bị từ chối.
- [ ] Chỉ người vận hành xem được danh sách các lần gửi; Huynh trưởng không xem được lần gửi của người khác.
- [ ] Biểu mẫu dùng được trên điện thoại và máy tính; chụp hình từ máy ảnh điện thoại được.

## Ngoài phạm vi
- Trả lời người gửi, theo dõi trạng thái xử lý (đã xem, đã sửa).
- Tự tạo issue GitHub từ lần gửi.
- Gửi khi chưa đăng nhập; gửi từ Đoàn sinh, phụ huynh.
- Quay video, ghi lại thao tác (session replay).
- Email báo cho người vận hành.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. Người vận hành xem các lần gửi ở đâu: một trang trong ứng dụng, hay chỉ cần bảng dữ liệu (đọc bằng công cụ)? Đề xuất: bảng dữ liệu trước, trang xem sau.
2. Lưu hình trong cơ sở dữ liệu hay nơi lưu tệp riêng? (kỹ thuật, Claude đề xuất trong plan; PO chỉ cần cho biết có giới hạn dung lượng nào không.)
3. Giữ các lần gửi bao lâu? Đề xuất: xóa sau 12 tháng, và xóa khi đơn vị bị xóa (spec 005).
