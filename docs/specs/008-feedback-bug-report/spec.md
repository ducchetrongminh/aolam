# Spec 008: Feedback and bug report (Góp ý và báo lỗi)

Trạng thái: Implemented
Phê duyệt: 11/12/2026, PO duyệt trong PR https://github.com/ducchetrongminh/aolam/pull/82
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/14; hiến pháp VI (bảo vệ dữ liệu), IX (điện thoại và máy tính); ADR 0006 (cách ly dữ liệu giữa các đơn vị)

## Tại sao
Huynh trưởng dùng ứng dụng mà không có đường nào báo cho người vận hành khi thấy chỗ khó dùng hoặc bị lỗi; phải nhắn riêng, thiếu thông tin để tìm lỗi. Cần một nút ngay trong ứng dụng.

## Cái gì
Mọi Huynh trưởng đã đăng nhập thấy nút "Góp ý / Báo lỗi" ở mọi màn hình. Bấm vào mở một biểu mẫu, chọn một trong hai loại:
- **Góp ý**: nhập nội dung chữ, đính kèm được hình (không bắt buộc).
- **Báo lỗi**: như Góp ý, và ứng dụng tự gửi kèm thông tin để tìm lỗi (xem dưới).

Chung:
- Hình được **nén trước khi lưu** để giảm dung lượng; tối đa 3 hình mỗi lần gửi. Giới hạn (đề xuất, đủ đọc chữ trên ảnh chụp màn hình): chọn tối đa 10 MB mỗi hình; sau nén cạnh dài nhất 1280 px, tối đa khoảng 300 KB mỗi hình, nên mỗi lần gửi không quá khoảng 1 MB.
- Gửi xong có thông báo "Đã gửi, cảm ơn".
- Các lần gửi lưu trong một **bảng dữ liệu** (PO); người vận hành đọc bằng công cụ cơ sở dữ liệu, chưa có trang xem trong ứng dụng.
- Giữ **6 tháng** rồi xóa; xóa ngay khi đơn vị bị xóa (PO, spec 005).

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
- [x] KHI Huynh trưởng đã đăng nhập mở bất kỳ màn hình nào THÌ thấy nút "Góp ý / Báo lỗi".
- [x] KHI chọn Góp ý, nhập chữ rồi gửi THÌ lần gửi được lưu với loại, nội dung, đơn vị, người gửi, ngày.
- [x] KHI đính kèm hình THÌ hình được nén (cạnh dài nhất ≤ 1280 px, ≤ khoảng 300 KB) và lưu nhỏ hơn bản gốc.
- [x] KHI hình lớn hơn 10 MB THÌ bị từ chối kèm thông báo tiếng Việt.
- [x] KHI đính kèm hơn 3 hình, hoặc tệp không phải hình THÌ bị từ chối kèm thông báo tiếng Việt.
- [x] KHI chọn Báo lỗi THÌ thấy trước thông tin kỹ thuật sẽ gửi; gửi xong thông tin được lưu cùng lần gửi.
- [x] KHI nội dung trống (và không có hình) THÌ không gửi được.
- [x] Thông tin kỹ thuật không chứa nội dung ô nhập, nội dung trả về của máy chủ, họ tên hay dữ liệu Đoàn sinh.
- [x] KHI chưa đăng nhập THÌ không gửi được, gọi trực tiếp bị từ chối.
- [x] Ứng dụng không có màn hình nào cho Huynh trưởng xem lần gửi của người khác.
- [x] KHI lần gửi quá 6 tháng, hoặc đơn vị bị xóa THÌ lần gửi và hình bị xóa.
- [x] Biểu mẫu dùng được trên điện thoại và máy tính; chụp hình từ máy ảnh điện thoại được.

## Ngoài phạm vi
- Trang xem các lần gửi trong ứng dụng.
- Trả lời người gửi, theo dõi trạng thái xử lý (đã xem, đã sửa).
- Tự tạo issue GitHub từ lần gửi.
- Gửi khi chưa đăng nhập; gửi từ Đoàn sinh, phụ huynh.
- Quay video, ghi lại thao tác (session replay).
- Email báo cho người vận hành.

## Câu hỏi mở
Không còn. PO đã trả lời 11/12/2026: xem bằng bảng dữ liệu; có giới hạn kích thước và nén hình (số liệu ở trên là đề xuất, PO xem lại khi duyệt); giữ 6 tháng, xóa khi đơn vị bị xóa.
