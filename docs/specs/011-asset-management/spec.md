# Spec 011: Asset management (Quản lý khí mãnh của đơn vị và Đoàn)

Trạng thái: Draft
Phê duyệt: chưa (chờ PO xác nhận câu hỏi mở còn lại, rồi duyệt)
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
không có danh mục để bàn giao.

## Cái gì
Mỗi đơn vị có một **danh mục khí mãnh**: bảng tồn kho đơn giản. Mỗi khí mãnh thuộc **cả đơn vị**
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
- **Danh mục**: lối vào "Khí mãnh" ở trang chủ đơn vị; danh sách tên, Thuộc về, số lượng, vị trí; lọc
  theo Thuộc về và loại; tìm theo tên. Điện thoại: thẻ; máy tính: bảng. Hiện ai sửa lần cuối, lúc nào.
- **Sửa trực tiếp**: ô Số lượng đổi ngay trong danh sách (nút +/− và nhập số); thêm, sửa, xóa một khí mãnh.
- Xóa khí mãnh có hỏi xác nhận; xóa hẳn, không lưu lịch sử.

### Quyền (đề xuất, PO xác nhận ở câu hỏi mở)
| Ai | Xem | Thêm, sửa, xóa |
|---|---|---|
| Người quản lý (Ban Thường vụ, Quản trị viên — spec 002) | Tất cả | Tất cả |
| Huynh trưởng phụ trách một Đoàn | Tất cả | Khí mãnh của Đoàn mình |
| Huynh trưởng khác (kể cả Tập sự) | Tất cả | Không |

### Xóa Đoàn
Khi xóa một Đoàn (spec 001) còn khí mãnh, ứng dụng hỏi chuyển sang đâu: **Cả đơn vị** (mặc định) hoặc
một Đoàn khác; không xóa khí mãnh theo.

## User stories
- Là Thủ quỹ, tôi muốn có danh mục tài sản đơn vị trên điện thoại, để biết có gì, bao nhiêu, cất ở đâu.
- Là Đoàn trưởng, tôi muốn ghi dụng cụ của Đoàn mình, để đi trại không thiếu đồ.
- Là Huynh trưởng, tôi muốn tìm nhanh cái loa đang cất ở đâu.
- Là Gia trưởng, tôi muốn xuất danh mục ra Excel, để báo cáo hoặc bàn giao.

## Tiêu chí chấp nhận
Danh mục
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Khí mãnh".
- [ ] KHI đơn vị chưa có khí mãnh THÌ trang nói chưa có, và có nút "Thêm khí mãnh" nếu người dùng có quyền.
- [ ] KHI thêm khí mãnh thiếu tên, hoặc số lượng không phải số nguyên ≥ 0 THÌ không lưu, báo ô sai, dữ
  liệu đã nhập còn.
- [ ] KHI chọn "Thuộc về" THÌ chỉ chọn được "Cả đơn vị" hoặc Đoàn của chính đơn vị đó.
- [ ] KHI lọc theo Thuộc về, loại, hoặc tìm theo tên (không phân biệt hoa thường, dấu) THÌ danh sách đúng.
- [ ] KHI đổi số lượng trong danh sách THÌ lưu ngay, hiện số mới và ai sửa lần cuối, lúc nào.
- [ ] KHI xóa khí mãnh THÌ có hỏi xác nhận; xác nhận xong khí mãnh biến mất.

Xóa Đoàn
- [ ] KHI xóa một Đoàn còn khí mãnh THÌ hỏi chuyển sang "Cả đơn vị" (mặc định) hoặc Đoàn khác; sau khi
  xóa, khí mãnh nằm đúng nơi đã chọn, không mất khí mãnh nào.

Quyền, cách ly
- [ ] KHI Huynh trưởng không có quyền thử thêm, sửa, xóa THÌ bị từ chối, kể cả khi gửi yêu cầu trực
  tiếp; giao diện không hiện nút đó.
- [ ] KHI Huynh trưởng phụ trách Đoàn A thử sửa khí mãnh của Đoàn B hoặc của "Cả đơn vị" THÌ bị từ chối.
- [ ] KHI Huynh trưởng của đơn vị A thử xem, ghi, sửa khí mãnh của đơn vị B (sửa đường dẫn, gửi mã trực
  tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị B (theo đơn vị đang mở, ADR 0006).

Liên quan spec khác
- [ ] KHI đơn vị bị xóa thật (spec 005) THÌ mọi khí mãnh bị xóa theo; trong 7 ngày chờ xóa THÌ không ai
  ghi, sửa được.
- [ ] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Khí mãnh" (mỗi khí
  mãnh một dòng: tên, Thuộc về, loại, số lượng, vị trí, ghi chú). Spec 006 thêm dòng Sửa đổi khi
  phần đó được build.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng được trên
  điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; mọi nút, liên kết bấm được có vùng bấm
  ít nhất 44×44px.

## Ngoài phạm vi
- Mượn/trả, kiểm kê, người giữ, bàn giao hàng loạt (PO: quá phức tạp; có thể làm spec sau).
- Giá trị tiền, nguồn, ngày có; hình ảnh; tình trạng riêng (hỏng, mất ghi ở Ghi chú).
- Sổ thu chi, quỹ, kế toán (`NQ III.19`); khấu hao.
- Theo dõi từng cái (số seri, mã QR); lịch sử thay đổi.
- Nhập danh mục từ Excel; chuyển khí mãnh sang đơn vị khác; bàn giao Phân ban khi giải thể (làm tay qua
  tệp xuất, spec 006).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. Quyền sửa: như bảng trên (Thường vụ sửa hết, người phụ trách Đoàn sửa của Đoàn mình, Huynh trưởng khác
   chỉ xem)? Hay mọi Huynh trưởng đều sửa được số lượng? (Ứng dụng chưa có quyền riêng cho Thủ quỹ.)
