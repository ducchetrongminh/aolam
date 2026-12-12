# Spec 011: Asset management (Quản lý khí mãnh của đơn vị và Đoàn)

Trạng thái: Approved
Phê duyệt: 12/12/2026, PO duyệt spec trong phiên làm việc với Claude (PO giữ "Loại" là danh sách cố định)
Liên quan: spec 001 (Đoàn); spec 002 (người quản lý, Thường vụ, Huynh trưởng phụ trách Đoàn);
spec 005 (xóa đơn vị); spec 006 (xuất dữ liệu đơn vị); ADR 0006 (cách ly dữ liệu giữa các đơn vị);
`NQ III.16.4.e` (Thủ quỹ giữ gìn vật dụng, tài sản); `docs/constitution.md` VI, VIII, IX.

Ghi chú: "khí mãnh" hiểu là **vật dụng, tài sản sinh hoạt** (cờ, trống, loa, lều, bàn ghế, chuông,
mõ, kinh sách, dụng cụ trại…), gồm cả pháp khí, không tách riêng (PO, 12/12/2026). PO trả lời câu hỏi
mở 12/12/2026: ghi theo dòng; không ghi giá trị tiền, không đính hình; **không có mượn/trả, kiểm kê**,
chỉ ghi số lượng và vị trí, sửa trực tiếp; xóa Đoàn thì cho chọn nơi chuyển khí mãnh.

## Tại sao
Thủ quỹ giữ gìn vật dụng, tài sản của Gia đình (`NQ III.16.4.e`). Hiện ghi sổ giấy hoặc tin nhắn, nên
không biết đơn vị có gì, bao nhiêu, cất ở đâu; mua trùng hoặc thiếu mà không hay; đổi người giữ thì
không có danh sách để bàn giao.

## Cái gì
Mỗi đơn vị có một **danh sách khí mãnh**: bảng tồn kho đơn giản. Mỗi khí mãnh thuộc **cả đơn vị**
hoặc **một Đoàn**.

| Trường | Ý nghĩa |
|---|---|
| Tên | Bắt buộc, vd. "Trống lớn", "Lều 4 người" |
| Thuộc về | "Cả đơn vị" (mặc định) hoặc một Đoàn |
| Loại | Danh sách cố định: Nghi lễ (cờ, trống, chuông, mõ, bàn thờ…), Sinh hoạt (loa, bàn ghế…), Trại và ngoài trời, Văn nghệ, Kinh sách và tài liệu, Khác |
| Số lượng | Số nguyên từ 0 (tồn hiện có); mặc định 1. Hỏng, mất thì sửa số lượng, ghi lý do ở Ghi chú |
| Vị trí | Chữ tự do, vd. "Kho sau chùa", không bắt buộc |
| Ghi chú | Chữ tự do, không bắt buộc, không ghi thông tin cá nhân |

- Một dòng nhiều cái (30 ghế) là một khí mãnh; không theo dõi từng cái (PO).
- Không có mượn/trả, kiểm kê, người giữ, giá trị, hình (PO).
- **Danh sách**: lối vào "Khí mãnh" ở trang chủ đơn vị; mỗi lần xem **một Thuộc về** (thẻ chọn "Cả đơn
  vị", rồi từng Đoàn, kèm số khí mãnh; PO, 12/12/2026, xem mock-up), dữ liệu vẫn một bảng và xuất một sheet.
  Trong thẻ chọn, khí mãnh **nhóm theo Loại** (thứ tự cố định, nhóm trống ẩn), **sắp theo tên**; tìm theo
  tên. Điện thoại: thẻ; máy tính: bảng kẻ ô như sheet. Ai sửa lần cuối, lúc nào chỉ hiện ở trang Sửa và khi rê chuột vào dòng bảng (PO, 12/12/2026: bớt chiếm chỗ).
- **Sửa trực tiếp**: điện thoại: ô Số lượng đổi ngay trong thẻ (nút +/− và nhập số); máy tính: sửa ngay
  các ô Tên, Loại, Số lượng, Vị trí, Ghi chú trong bảng (không có nút +/−), bấm "Lưu" một lần cho cả
  bảng, chỉ dòng đổi mới được ghi; đổi Thuộc về ở trang Sửa. Thêm, sửa, xóa một khí mãnh.
- Xóa khí mãnh có hỏi xác nhận; xóa hẳn, không lưu lịch sử.

### Quyền (PO xác nhận 12/12/2026)
| Ai | Xem | Thêm, sửa, xóa |
|---|---|---|
| Người quản lý (Ban Thường vụ, Quản trị viên — spec 002) | Tất cả | Tất cả |
| Huynh trưởng phụ trách một Đoàn | Tất cả | Khí mãnh của Đoàn mình |
| Huynh trưởng khác (kể cả Tập sự) | Tất cả | Không |

### Xóa Đoàn
Khi xóa một Đoàn (spec 001) còn khí mãnh, ứng dụng hỏi chuyển sang đâu: **Cả đơn vị** (mặc định) hoặc
một Đoàn khác; không xóa khí mãnh theo.

## User stories
- Là Thủ quỹ, tôi muốn có danh sách tài sản đơn vị trên điện thoại, để biết có gì, bao nhiêu, cất ở đâu.
- Là Đoàn trưởng, tôi muốn ghi dụng cụ của Đoàn mình, để đi trại không thiếu đồ.
- Là Huynh trưởng, tôi muốn tìm nhanh cái loa đang cất ở đâu.
- Là Gia trưởng, tôi muốn xuất danh sách ra Excel, để báo cáo hoặc bàn giao.

## Tiêu chí chấp nhận
Danh sách
- [x] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Khí mãnh".
- [x] KHI đơn vị chưa có khí mãnh THÌ trang nói chưa có, và có nút "Thêm khí mãnh" nếu người dùng có quyền.
- [x] KHI thêm khí mãnh thiếu tên, hoặc số lượng không phải số nguyên ≥ 0 THÌ không lưu, báo ô sai, dữ
  liệu đã nhập còn.
- [x] KHI chọn "Thuộc về" THÌ chỉ chọn được "Cả đơn vị" hoặc Đoàn của chính đơn vị đó.
- [x] KHI chọn thẻ "Cả đơn vị" hoặc một Đoàn, hoặc tìm theo tên (không phân biệt hoa thường, dấu) THÌ
  danh sách đúng, nhóm theo Loại, sắp theo tên.
- [x] KHI đổi số lượng trong danh sách THÌ lưu ngay (điện thoại) hoặc khi bấm "Lưu" (bảng máy tính), hiện
  số mới; trang Sửa ghi ai sửa lần cuối, lúc nào.
- [x] KHI xóa khí mãnh THÌ có hỏi xác nhận; xác nhận xong khí mãnh biến mất.

Xóa Đoàn
- [x] KHI xóa một Đoàn còn khí mãnh THÌ hỏi chuyển sang "Cả đơn vị" (mặc định) hoặc Đoàn khác; sau khi
  xóa, khí mãnh nằm đúng nơi đã chọn, không mất khí mãnh nào.

Quyền, cách ly
- [x] KHI Huynh trưởng không có quyền thử thêm, sửa, xóa THÌ bị từ chối, kể cả khi gửi yêu cầu trực
  tiếp; giao diện không hiện nút đó.
- [x] KHI Huynh trưởng phụ trách Đoàn A thử sửa khí mãnh của Đoàn B hoặc của "Cả đơn vị" THÌ bị từ chối.
- [x] KHI Huynh trưởng của đơn vị A thử xem, ghi, sửa khí mãnh của đơn vị B (sửa đường dẫn, gửi mã trực
  tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị B (theo đơn vị đang mở, ADR 0006).

Liên quan spec khác
- [x] KHI đơn vị bị xóa thật (spec 005) THÌ mọi khí mãnh bị xóa theo; trong 7 ngày chờ xóa THÌ không ai
  ghi, sửa được.
- [x] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Khí mãnh" (mỗi khí
  mãnh một dòng: tên, Thuộc về, loại, số lượng, vị trí, ghi chú). Spec 006 thêm dòng Sửa đổi khi
  phần đó được build.

Giao diện
- [x] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng được trên
  điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; mọi nút, liên kết bấm được có vùng bấm
  ít nhất 44×44px.

## Ngoài phạm vi
- Mượn/trả, kiểm kê, người giữ, bàn giao hàng loạt (PO: quá phức tạp; có thể làm spec sau).
- Giá trị tiền, nguồn, ngày có; hình ảnh; tình trạng riêng (hỏng, mất ghi ở Ghi chú).
- Sổ thu chi, quỹ, kế toán (`NQ III.19`); khấu hao.
- Theo dõi từng cái (số seri, mã QR); lịch sử thay đổi.
- Nhập danh sách từ Excel; chuyển khí mãnh sang đơn vị khác; bàn giao Phân ban khi giải thể (làm tay qua
  tệp xuất, spec 006).

## Câu hỏi mở
Không còn. PO trả lời 12/12/2026.
