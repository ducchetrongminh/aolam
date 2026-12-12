# Spec 011: Asset management (Quản lý khí mãnh của đơn vị và Đoàn)

Trạng thái: Draft
Phê duyệt: chưa (chờ PO trả lời câu hỏi mở, rồi duyệt)
Liên quan: spec 001 (Đoàn, Đoàn sinh); spec 002 (người quản lý, Thường vụ, Huynh trưởng phụ trách Đoàn);
spec 005 (xóa đơn vị); spec 006 (xuất dữ liệu đơn vị); ADR 0006 (cách ly dữ liệu giữa các đơn vị);
`NQ III.16.4.e` (Thủ quỹ giữ gìn vật dụng, tài sản), `NQ III.19` (tài chính), giải thể đơn vị
(vật dụng giao Phân ban quản lý); `docs/constitution.md` VI, IX.

Ghi chú: "khí mãnh" trong spec này hiểu là **vật dụng, tài sản sinh hoạt** của Gia đình (cờ, trống,
loa, lều, bàn ghế, kinh sách, nhạc cụ, dụng cụ trại…). PO xác nhận cách hiểu này ở câu hỏi mở 1.

## Tại sao
Thủ quỹ giữ gìn vật dụng, tài sản của Gia đình (`NQ III.16.4.e`), và khi đơn vị giải thể thì vật dụng
giao lại Phân ban quản lý. Hiện việc này ghi sổ giấy hoặc tin nhắn, dẫn đến:
- Không biết đơn vị có gì, ở đâu, còn dùng được không; mua trùng hoặc mất mà không hay.
- Đồ của Đoàn (cờ Đoàn, dụng cụ trại Đoàn) cho mượn đi trại, sinh hoạt rồi không biết ai đang giữ.
- Bàn giao khi đổi Thủ quỹ, đổi Đoàn trưởng, hoặc giải thể thiếu danh mục để đối chiếu.

## Cái gì
Mỗi đơn vị có một **danh mục khí mãnh**. Mỗi khí mãnh thuộc **đơn vị chung** hoặc **một Đoàn**.

### Khí mãnh
| Trường | Ý nghĩa |
|---|---|
| Tên | Bắt buộc, vd. "Trống lớn", "Lều 4 người" |
| Thuộc về | "Cả đơn vị" hoặc một Đoàn (PO: chọn một) |
| Loại | Danh sách cố định: Nghi lễ (cờ, trống, chuông, bàn thờ…), Sinh hoạt (loa, bàn ghế, bảng…), Trại và ngoài trời (lều, dây, dụng cụ nấu…), Văn nghệ, Kinh sách và tài liệu, Khác |
| Số lượng | Số nguyên từ 1; mặc định 1 |
| Tình trạng | Tốt, Cần sửa, Hỏng, Đã mất, Đã thanh lý |
| Nơi cất giữ | Chữ tự do, vd. "Kho sau chùa", không bắt buộc |
| Người giữ | Một Huynh trưởng đang sinh hoạt của đơn vị, không bắt buộc |
| Ngày có, nguồn | Ngày nhận hoặc mua; nguồn: Mua, Cúng dường / tặng, Khác; không bắt buộc |
| Giá trị | Số tiền VND, không bắt buộc (đề xuất, PO chốt ở câu hỏi mở 4) |
| Ghi chú | Chữ tự do, không bắt buộc, không ghi thông tin cá nhân |
| Hình | Tối đa 2 hình, nén như spec 008 (ADR 0018); không bắt buộc (đề xuất, câu hỏi mở 5) |

- Khí mãnh đánh dấu **Đã mất** hoặc **Đã thanh lý** không hiện ở danh mục mặc định, vẫn xem được
  bằng bộ lọc; **không xóa** để còn dấu vết. Chỉ người quản lý xóa hẳn (vd. nhập nhầm).
- Số lượng nhiều (vd. 30 ghế) là **một dòng**, không theo dõi từng cái. Tình trạng áp dụng cho cả dòng;
  muốn tách (5 cái hỏng) thì tách thành dòng mới (PO duyệt ở câu hỏi mở 2).

### Danh mục
- Lối vào "Khí mãnh" ở trang chủ đơn vị. Danh sách: tên, Thuộc về, tình trạng, số lượng, người giữ.
- Lọc theo Thuộc về (cả đơn vị / từng Đoàn), loại, tình trạng; tìm theo tên.
- Điện thoại: mỗi khí mãnh một thẻ; máy tính: bảng (hiến pháp IX).
- Trang chi tiết có lịch sử mượn trả và lịch sử thay đổi tình trạng (ai, lúc nào).

### Mượn và trả
- Huynh trưởng ghi **cho mượn**: khí mãnh, số lượng, **người mượn** (một Huynh trưởng của đơn vị, hoặc
  một Đoàn), ngày mượn, ngày hẹn trả (không bắt buộc).
- **Trả**: ghi ngày trả, tình trạng khi trả (nếu đổi, cập nhật tình trạng khí mãnh).
- Khí mãnh đang cho mượn hiện "Đang mượn: tên, hạn trả"; quá hạn hiện "Quá hạn". Không gửi nhắc tự động.
- Không cho mượn quá số lượng còn lại; không cho mượn khí mãnh Hỏng, Đã mất, Đã thanh lý.
- Người mượn **không** là Đoàn sinh hay người ngoài đơn vị (không có tài khoản, tránh dữ liệu cá nhân,
  hiến pháp VI). Cho người ngoài mượn: ghi vào Ghi chú.

### Kiểm kê
- Người quản lý (hoặc Huynh trưởng phụ trách Đoàn với khí mãnh Đoàn mình) bấm "Kiểm kê": ứng dụng
  hiện từng khí mãnh với số lượng, tình trạng đang lưu; người kiểm xác nhận "Đủ" hoặc sửa số lượng,
  tình trạng. Lưu ghi ngày kiểm kê, ai kiểm.
- Danh mục hiện "Kiểm kê lần cuối: dd/mm/yyyy" cho cả đơn vị và cho từng khí mãnh.
- Không bắt buộc, không nhắc định kỳ.

### Bàn giao
- Đổi người giữ nhiều khí mãnh cùng lúc: chọn nhiều khí mãnh, chọn Huynh trưởng mới (dùng khi đổi
  Thủ quỹ, Đoàn trưởng).
- Huynh trưởng bị xóa hoặc nghỉ: khí mãnh người đó giữ hiện "Chưa có người giữ", người quản lý thấy
  danh sách cần gán lại.

### Quyền
| Ai | Xem | Thêm, sửa, mượn, trả, kiểm kê | Xóa hẳn |
|---|---|---|---|
| Người quản lý (Ban Thường vụ, Quản trị viên — spec 002) | Tất cả | Tất cả | Được |
| Huynh trưởng phụ trách một Đoàn | Tất cả | Khí mãnh của Đoàn mình; ghi mượn, trả mọi khí mãnh | Không |
| Huynh trưởng khác (kể cả Tập sự) | Tất cả | Chỉ ghi mượn, trả | Không |

(Đề xuất; PO chốt ở câu hỏi mở 3.) Mọi thay đổi ghi ai làm, lúc nào.

## User stories
- Là Thủ quỹ, tôi muốn có danh mục tài sản của đơn vị trên điện thoại, để biết đơn vị có gì, ở đâu, còn
  dùng được không (`NQ III.16.4.e`).
- Là Đoàn trưởng, tôi muốn ghi dụng cụ của Đoàn mình và ai đang mượn, để đi trại không thiếu đồ.
- Là Huynh trưởng, tôi muốn ghi mượn cái loa cho buổi sinh hoạt và thấy hạn trả, để người sau biết loa ở đâu.
- Là Thủ quỹ sắp bàn giao, tôi muốn kiểm kê và đổi người giữ hàng loạt, để người mới nhận đúng danh mục.
- Là Gia trưởng, tôi muốn xuất danh mục ra Excel, để báo cáo hoặc bàn giao khi cần.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được.

Danh mục
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Khí mãnh".
- [ ] KHI đơn vị chưa có khí mãnh THÌ trang nói chưa có và chỉ nút "Thêm khí mãnh" (nếu có quyền).
- [ ] KHI thêm khí mãnh thiếu tên, số lượng không phải số nguyên ≥ 1, hoặc giá trị âm THÌ không lưu,
  báo ô sai, dữ liệu đã nhập còn.
- [ ] KHI chọn "Thuộc về" THÌ chỉ chọn được "Cả đơn vị" hoặc một Đoàn của chính đơn vị đó.
- [ ] KHI lọc theo Thuộc về, loại, tình trạng, hoặc tìm theo tên (không phân biệt hoa thường, dấu)
  THÌ danh sách đúng bộ lọc.
- [ ] KHI mặc định THÌ khí mãnh Đã mất, Đã thanh lý không hiện; bộ lọc tình trạng hiện được chúng.
- [ ] KHI chọn "Người giữ" THÌ chỉ có Huynh trưởng đang sinh hoạt của đơn vị.
- [ ] KHI sửa khí mãnh THÌ lưu ai sửa lần cuối và lúc nào; đổi tình trạng ghi vào lịch sử thay đổi.

Mượn, trả
- [ ] KHI ghi cho mượn THÌ khí mãnh hiện "Đang mượn" kèm người mượn, hạn trả; số lượng còn lại giảm.
- [ ] KHI số lượng mượn vượt số còn lại, hoặc khí mãnh Hỏng / Đã mất / Đã thanh lý THÌ không cho mượn.
- [ ] KHI quá hạn trả THÌ hiện "Quá hạn" (tính theo giờ Việt Nam, UTC+7).
- [ ] KHI ghi trả THÌ số lượng còn lại tăng lại; đổi tình trạng khi trả THÌ cập nhật khí mãnh.
- [ ] KHI mở trang chi tiết THÌ thấy lịch sử mượn trả (ai mượn, ngày mượn, ngày trả), mới nhất trước.
- [ ] KHI người mượn là Huynh trưởng bị xóa THÌ lịch sử giữ tên đã lưu, không báo lỗi.

Kiểm kê, bàn giao
- [ ] KHI kiểm kê THÌ mỗi khí mãnh có "Đủ" hoặc sửa số lượng, tình trạng; lưu ghi ngày kiểm kê và người kiểm.
- [ ] KHI kiểm kê THÌ danh mục hiện ngày kiểm kê lần cuối.
- [ ] KHI chọn nhiều khí mãnh và đổi người giữ THÌ mọi khí mãnh đã chọn đổi người giữ trong một lần lưu.
- [ ] KHI Huynh trưởng giữ khí mãnh bị xóa hoặc nghỉ THÌ khí mãnh hiện "Chưa có người giữ" và người
  quản lý thấy danh sách cần gán lại.

Quyền, cách ly
- [ ] KHI Huynh trưởng không có quyền thử thêm, sửa, kiểm kê, xóa THÌ bị từ chối, kể cả khi gửi yêu cầu
  trực tiếp; giao diện không hiện nút đó.
- [ ] KHI Huynh trưởng phụ trách Đoàn A thử sửa khí mãnh của Đoàn B THÌ bị từ chối.
- [ ] KHI Huynh trưởng của đơn vị A thử xem, ghi, sửa khí mãnh của đơn vị B (sửa đường dẫn, gửi mã trực
  tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị B (theo đơn vị đang mở, ADR 0006).

Liên quan spec khác
- [ ] KHI xóa một Đoàn (spec 001) có khí mãnh THÌ khí mãnh đó chuyển thành "Cả đơn vị" (không xóa) và
  báo số khí mãnh được chuyển.
- [ ] KHI đơn vị bị xóa thật (spec 005) THÌ mọi khí mãnh, lịch sử, hình bị xóa theo; trong 7 ngày chờ xóa
  THÌ không ai ghi, sửa được.
- [ ] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Khí mãnh" (mỗi
  khí mãnh một dòng: tên, Thuộc về, loại, số lượng, tình trạng, nơi cất giữ, người giữ, ngày có, nguồn,
  giá trị, ghi chú). Spec 006 thêm dòng Sửa đổi khi phần đó được build.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng được trên
  điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; mọi nút, liên kết bấm được có vùng bấm
  ít nhất 44×44px.
- [ ] Thêm một khí mãnh và ghi một lượt mượn làm được trên điện thoại, mỗi việc trên một trang.

## Ngoài phạm vi
- Sổ thu chi, quỹ, kế toán (`NQ III.19`, Thủ quỹ); khấu hao, kiểm toán.
- Theo dõi từng cái trong lô (số seri, mã vạch, mã QR dán nhãn).
- Đặt lịch, giữ chỗ trước, duyệt mượn; nhắc quá hạn tự động; gửi tin.
- Người mượn là Đoàn sinh, phụ huynh, người ngoài đơn vị (có tên, số điện thoại).
- Bảo trì định kỳ, bảo hành, nhà cung cấp, hóa đơn.
- Khí mãnh dùng chung giữa nhiều đơn vị; chuyển khí mãnh sang đơn vị khác; bàn giao cho Phân ban khi
  giải thể (làm tay qua tệp xuất, spec 006).
- Nhập danh mục từ file Excel (có thể làm sau, như spec 003).
- Ghi nhận khen thưởng bằng hiện vật (`NQ` khen thưởng).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. "Khí mãnh" đúng là **vật dụng, tài sản sinh hoạt** như ghi ở đầu spec? Hay gồm cả **pháp khí** (chuông,
   mõ, tượng, bàn thờ) cần tách riêng, hoặc chỉ đồ của Đoàn?
2. Một dòng nhiều cái (30 ghế) theo dõi chung, tách dòng khi có cái hỏng — đủ dùng không, hay cần theo
   dõi từng cái?
3. Quyền (đề xuất ở bảng trên): mọi Huynh trưởng xem và ghi mượn, trả; chỉ Thường vụ và người phụ trách
   Đoàn sửa danh mục. Hay chỉ **Thủ quỹ** (và Quản trị viên) sửa danh mục? Ứng dụng hiện chưa có quyền
   riêng cho Thủ quỹ (spec 002).
4. Có ghi **giá trị tiền** không? Đây là thông tin tài chính của đơn vị; nếu không cần thì bỏ để đơn giản.
5. Có cần **đính hình** khí mãnh không? Hình tốn dung lượng gói miễn phí (ADR 0010); nếu có, tối đa 2 hình
   nén như spec 008?
6. Có cần **mượn, trả** và **kiểm kê** ngay phiên bản đầu, hay build danh mục trước (phần 1), mượn trả và
   kiểm kê sau (phần 2) như spec 007?
7. Khi xóa Đoàn, khí mãnh của Đoàn **chuyển về "Cả đơn vị"** (đề xuất) hay xóa theo?
