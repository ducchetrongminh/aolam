# Spec 015: AI connection (Kết nối AI)

Trạng thái: Draft
Phê duyệt: chưa
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/104; spec 003 (nhập danh sách Đoàn sinh,
bước xem trước rồi xác nhận, ADR 0012); spec 002 (đơn vị, tài khoản, quyền); spec 013 (kết nối Google Drive,
mẫu "cấp quyền cho bên ngoài"); ADR 0006 (cách ly đơn vị); ADR 0010 (dữ liệu thật, điều khoản dữ liệu).
Ghi chú: tên tính năng trong mã (English) là `ai-connection`. Cách kết nối (giao thức, đăng nhập, cấp
quyền) chọn ở ADR khi lập kế hoạch, spec này chỉ mô tả hành vi.

## Tại sao
Đơn vị có nhiều dữ liệu thô lưu lộn xộn: mỗi Đoàn một file, mỗi file một định dạng, cột đặt tên khác nhau.
Nhập vào ứng dụng phải sửa tay từng file cho khớp mẫu (spec 003). Huynh trưởng nhiều người đã dùng
trợ lý AI (ChatGPT, Claude, Gemini) với tài khoản riêng và muốn nhờ nó làm các việc này. Đơn vị là dự án
cộng đồng không có ngân sách trả phí AI, nên người dùng dùng AI bằng tài khoản của chính mình.

## Cái gì
Huynh trưởng cho phép trợ lý AI của mình làm việc trong ứng dụng, thay mặt mình, trong đúng đơn vị
của mình. Sau đó họ ra lệnh bằng ngôn ngữ thường ở trang web của AI, vd. "đây là 3 file danh sách Đoàn
sinh của 3 Đoàn, nhập vào giúp tôi".

### Kết nối
- Trong ứng dụng có mục "Kết nối AI": hướng dẫn từng bước cho từng AI được hỗ trợ, địa chỉ cần dán, và danh
  sách các kết nối đang có của mình (tên AI, ngày kết nối, lần dùng gần nhất).
- Huynh trưởng cấp quyền ở màn hình đồng ý, giống cách cấp quyền cho Google Drive (spec 013): thấy rõ
  AI được làm gì, trong đơn vị nào, thay mặt ai.
- Huynh trưởng thu hồi kết nối bất cứ lúc nào; thu hồi có hiệu lực ngay.
- Kết nối có thời hạn; hết hạn phải cấp lại.

### Quyền của AI
- AI có đúng quyền của người đã cấp, không hơn: việc người đó không làm được trên web thì AI cũng không
  làm được (spec 002, 001, 003, 007, 012…).
- AI chỉ thấy và sửa dữ liệu của đúng một đơn vị, đơn vị của người cấp (ADR 0006).
- AI không làm được các việc nguy hiểm: xóa đơn vị, đổi quyền hoặc chức vụ, duyệt Huynh trưởng vào, quản lý
  kết nối AI, xóa hàng loạt.

### Việc AI làm được
Giai đoạn 1 (nền, nhập liệu):
- Đọc: biết ứng dụng có những trường nào, định dạng ra sao (để chuẩn hóa dữ liệu thô); xem danh sách Đoàn,
  Đội/Chúng/Đàn, Đoàn sinh.
- Nhập danh sách Đoàn sinh từ dữ liệu thô đã được AI chuẩn hóa, **qua bước xem trước rồi xác nhận** như
  spec 003: AI gửi dữ liệu, nhận kết quả xem trước (thêm bao nhiêu, trùng, dòng lỗi và lý do), người dùng
  xem rồi xác nhận trong chat thì mới ghi.

Giai đoạn sau (mỗi nhóm việc là một spec con, cùng quy tắc quyền và xác nhận ở trên):
- Huynh trưởng, hoạt động, điểm danh, tài sản, xuất báo cáo, hồ sơ cá nhân; sửa từng bản ghi.
- Nguyên tắc chung: việc nào web làm được thì AI làm được với cùng quyền; việc ghi nào cũng qua xem trước
  hoặc xác nhận.

### An toàn và minh bạch
- Mọi thay đổi do AI ghi vào nhật ký: ai (người cấp), qua AI nào, lúc nào, thay đổi gì.
- Trên giao diện, bản ghi do AI tạo hoặc sửa gần đây xem lại được, có đánh dấu.
- Giới hạn số lần gọi theo người dùng để tránh lạm dụng.
- Nội dung trong file hoặc ô ghi chú có thể chứa câu lệnh lừa AI. Ứng dụng không dựa vào AI để bảo vệ:
  quyền, giới hạn và bước xác nhận do ứng dụng kiểm tra.

### Dữ liệu cá nhân và điều khoản
- Dữ liệu Đoàn sinh (có trẻ em) đi qua nhà cung cấp AI mà Huynh trưởng chọn. Màn hình đồng ý nói rõ điều
  này và trách nhiệm của Huynh trưởng.
- Điều khoản dữ liệu (`/dieu-khoan`) và mẫu đồng ý của phụ huynh được cập nhật cho việc này trước khi mở
  tính năng cho dữ liệu thật.

## User stories
- Là Huynh trưởng, tôi muốn kết nối trợ lý AI của mình với đơn vị, để nhờ nó làm việc nhập liệu.
- Là Thư ký, tôi muốn đưa cho AI 3 file Đoàn sinh lộn xộn và để nó chuẩn hóa rồi nhập, để khỏi sửa tay từng file.
- Là Huynh trưởng, tôi muốn xem trước kết quả AI định nhập và xác nhận, để AI không ghi sai dữ liệu.
- Là Huynh trưởng, tôi muốn thu hồi kết nối AI ngay, khi mất thiết bị hoặc không dùng nữa.
- Là Gia trưởng, tôi muốn biết AI đã thay đổi gì và do ai cấp, để kiểm soát dữ liệu của đơn vị.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được.

Kết nối
- [ ] KHI Huynh trưởng đã đăng nhập mở "Kết nối AI" THÌ thấy hướng dẫn, địa chỉ kết nối và danh sách kết nối
  của mình; Đoàn sinh, phụ huynh (không đăng nhập) không thấy.
- [ ] KHI AI xin kết nối THÌ Huynh trưởng thấy màn hình đồng ý nêu tên AI, đơn vị, danh sách việc được làm,
  và cảnh báo dữ liệu đi qua nhà cung cấp AI; không đồng ý thì AI không có quyền gì.
- [ ] KHI Huynh trưởng thu hồi một kết nối THÌ lần gọi kế tiếp của AI đó bị từ chối.
- [ ] KHI kết nối hết hạn THÌ AI bị từ chối và Huynh trưởng thấy trạng thái "hết hạn" trong danh sách.
- [ ] KHI Huynh trưởng rời đơn vị hoặc bị gỡ khỏi đơn vị THÌ mọi kết nối của họ bị thu hồi.

Quyền và cách ly
- [ ] KHI AI của người A (đơn vị X) gọi THÌ không bao giờ đọc hay ghi được dữ liệu đơn vị Y, kể cả khi
  chỉ đúng mã của bản ghi bên Y.
- [ ] KHI người cấp không có quyền làm việc V trên web THÌ AI cũng bị từ chối việc V với cùng lý do.
- [ ] KHI AI gọi việc nguy hiểm (xóa đơn vị, đổi quyền, duyệt người vào, quản lý kết nối) THÌ bị từ chối.

Nhập danh sách Đoàn sinh
- [ ] KHI AI gửi dữ liệu Đoàn sinh THÌ chỉ ra kết quả xem trước, chưa ghi gì vào cơ sở dữ liệu.
- [ ] KHI xem trước có dòng lỗi hoặc trùng THÌ liệt kê từng dòng với lý do, như spec 003.
- [ ] KHI AI xác nhận một bản xem trước đã hết hạn, hoặc dữ liệu đơn vị đã đổi từ lúc xem trước THÌ bị từ chối,
  yêu cầu xem trước lại.
- [ ] KHI người dùng chưa đồng ý trong chat THÌ ứng dụng không có cách nào ghi (bước xác nhận là một việc
  riêng mà AI phải gọi, có mã xác nhận của đúng bản xem trước).
- [ ] KHI xác nhận thành công THÌ ghi đúng những dòng đã xem trước, không hơn; gọi xác nhận lần hai
  cùng mã không ghi thêm.

Nhật ký và giới hạn
- [ ] KHI AI ghi bất kỳ thay đổi THÌ có một dòng nhật ký: người cấp, AI nào, lúc nào, việc gì, bao nhiêu bản ghi.
- [ ] KHI quá giới hạn gọi THÌ bị từ chối, báo thử lại sau; không mất dữ liệu đã có.
- [ ] Nhật ký không chứa nội dung cá nhân (tên, ngày sinh, SĐT) của Đoàn sinh.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên điện thoại (360px) và máy tính (tới
  1920px), không cuộn ngang; mọi nút, liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Ứng dụng tự gọi AI bằng khóa của dự án (trả phí, gửi dữ liệu không do người dùng chủ động).
- Chạy mô hình AI trong ứng dụng; chat trong ứng dụng.
- Giai đoạn sau (xem "Việc AI làm được"): mỗi nhóm việc ngoài nhập Đoàn sinh là spec con riêng.
- Quyền riêng cho AI vượt quyền người dùng; tài khoản AI độc lập không gắn với người nào.
- Tự động hóa không có người (AI chạy theo lịch không ai giám sát).
- AI đọc file trực tiếp từ Google Drive của đơn vị (spec 013 chưa nối với tính năng này).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- AI nào bắt buộc hỗ trợ ở lần ra mắt: Claude, ChatGPT, Gemini, hay chỉ cái nào dùng được ngay? (Phụ thuộc
  nhà cung cấp cho phép kết nối ngoài đến mức nào; kiểm tra khi lập kế hoạch.)
- Ai được cấp kết nối: mọi Huynh trưởng, hay chỉ người quản lý (Thường vụ, Quản trị viên) ở giai đoạn 1?
- Kết nối hết hạn sau bao lâu (vd. 30 ngày)?
- Dữ liệu nào không bao giờ cho AI thấy (vd. SĐT phụ huynh, địa chỉ, ảnh, ghi chú)? Hay AI thấy đúng những
  trường người cấp thấy trên web?
- Có cho AI sửa bản ghi có sẵn ở giai đoạn 1, hay chỉ thêm mới?
- Điều khoản dữ liệu và mẫu đồng ý phụ huynh: PO soạn lại hay agent đề xuất chữ để PO duyệt?
- Gia trưởng có xem được nhật ký AI của cả đơn vị không, hay mỗi người chỉ xem của mình?
