# Spec 001: Member list (Danh sách Đoàn sinh)

Trạng thái: Draft
Phê duyệt: <ngày, link PR>
Liên quan: ADR 0006 (cách ly dữ liệu giữa các đơn vị); `NQ III.15.4`, `NQ IV.20`.
Phụ thuộc: spec 002 (tài khoản và đăng nhập Ban Huynh trưởng, chưa viết) — spec 001 không
được đưa vào sử dụng trước khi spec 002 xong, vì dữ liệu có trẻ em.

## Tại sao
Ban Huynh trưởng cần biết đơn vị có những Đoàn sinh nào, thuộc ngành, Đoàn, Đội/Chúng/Đàn
nào, và liên lạc với phụ huynh ra sao. Thư ký quản lý hồ sơ Gia đình (`NQ III.16.4.d`);
Đoàn trưởng điều khiển sinh hoạt Đoàn (`NQ III.16.4.g`) và liên hệ phụ huynh khi Đoàn sinh
nghỉ không lý do (`NQ VIII.43.1.a`). Hiện các đơn vị giữ danh sách trên giấy, Excel hoặc
Google Sheets. Đây là dữ liệu nền cho các tính năng sau (điểm danh, bậc học, báo cáo).

## Cái gì
Ban Huynh trưởng xem, tìm, thêm, sửa Đoàn sinh của đơn vị mình và sắp họ vào Đoàn,
Đội/Chúng/Đàn, trên điện thoại. Đoàn sinh nghỉ hoặc chuyển đi vẫn được giữ để tra cứu.
Không ai thấy được Đoàn sinh của đơn vị khác.

Thông tin một Đoàn sinh (đề xuất, chờ PO xác nhận — câu hỏi 1):

| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Họ và tên | Có | Nhận diện, tìm kiếm |
| Ngày sinh | Có | Tính tuổi, cảnh báo tuổi không hợp ngành (`NQ III.15.4.e`) |
| Giới tính (Nam / Nữ) | Có | Ghi rõ Nam/Nữ Oanh Vũ, Thiếu Nam/Nữ, Thanh Nam/Nữ (`NQ III.15.4.e`) |
| Đoàn | Có | `NQ III.15.4.a` |
| Đội / Chúng / Đàn | Không | `NQ III.15.4.a` |
| Vai trò: trưởng / phó Đội, Chúng, Đàn | Không | Đội trưởng, Chúng trưởng, Đầu đàn, Đội phó, Chúng phó, Thứ đàn (`NQ III.15.4.a`) |
| Ngày gia nhập | Không | Nhắc khi đủ 3 tháng mà chưa phát nguyện (`NQ IV.20.3`) |
| Ngày phát nguyện | Không | Có ngày này = Đoàn sinh chính thức (`NQ IV.20.3`; câu hỏi 6) |
| Họ tên và số điện thoại phụ huynh | Không | Liên hệ phụ huynh (`NQ VIII.43.1`) |
| Trạng thái: Đang sinh hoạt / Đã nghỉ / Đã chuyển đi | Có (mặc định Đang sinh hoạt) | Giữ hồ sơ khi Đoàn sinh nghỉ hoặc chuyển sinh hoạt (`NQ IV.20.4`) |

Mỗi Đoàn có tên và thuộc một ngành (Đồng, Thiếu, Thanh). Ngành của Đoàn sinh là ngành của
Đoàn họ đang ở. Nhóm nhỏ trong Đoàn ngành Đồng gọi là Đàn; trong Đoàn ngành Thiếu, Thanh,
khi tạo nhóm thì chọn đó là Đội hay Chúng (câu hỏi 5).

## User stories
- Là thành viên Ban Huynh trưởng, tôi muốn xem danh sách Đoàn sinh đang sinh hoạt theo từng
  Đoàn và Đội/Chúng/Đàn, để biết Đoàn của mình có ai.
- Là thành viên Ban Huynh trưởng, tôi muốn tìm Đoàn sinh theo tên, để mở nhanh thông tin và
  số điện thoại phụ huynh.
- Là thành viên Ban Huynh trưởng, tôi muốn thêm Đoàn sinh mới và sửa thông tin, để hồ sơ
  Gia đình đúng (ai được làm việc này: câu hỏi 2).
- Là Đoàn trưởng, tôi muốn chuyển Đoàn sinh sang Đội/Chúng/Đàn hoặc Đoàn khác, để danh sách
  khớp với thực tế.
- Là Thư ký, tôi muốn đánh dấu Đoàn sinh đã nghỉ hoặc đã chuyển đi mà không mất hồ sơ, để
  tra cứu lại khi cần.
- Là Thư ký, tôi muốn tạo và đổi tên các Đoàn, Đội/Chúng/Đàn của đơn vị.

## Tiêu chí chấp nhận
Truy cập, cách ly
- [ ] KHI người chưa đăng nhập mở bất kỳ trang nào của danh sách THÌ không thấy dữ liệu
  Đoàn sinh nào và được đưa tới trang đăng nhập (spec 002).
- [ ] KHI thành viên Ban Huynh trưởng đơn vị A dùng bất kỳ trang hoặc thao tác nào (kể cả
  sửa đường dẫn hoặc gửi mã của Đoàn sinh, Đoàn, Đội/Chúng/Đàn thuộc đơn vị B) THÌ không xem,
  sửa, xóa được dữ liệu nào của đơn vị B (ADR 0006).

Xem, tìm
- [ ] KHI mở danh sách THÌ thấy Đoàn sinh đang sinh hoạt, nhóm theo Đoàn rồi theo
  Đội/Chúng/Đàn; Đoàn sinh chưa vào nhóm nào nằm ở mục "Chưa xếp" của Đoàn; mỗi nhóm hiện
  số Đoàn sinh. Đoàn và nhóm xếp theo tên; Đoàn sinh xếp theo tên rồi họ (vd. "Nguyễn Văn An"
  trước "Lê Thị Bình").
- [ ] KHI gõ một phần họ tên THÌ chỉ còn các Đoàn sinh có tên khớp, không phân biệt hoa
  thường và có dấu hay không (gõ "duc" tìm được "Đức").
- [ ] KHI lọc theo một Đoàn THÌ chỉ thấy Đoàn sinh của Đoàn đó.
- [ ] KHI mở một Đoàn sinh THÌ thấy đủ thông tin đã lưu, tuổi (cách tính: câu hỏi 7), ngành
  kèm giới tính (vd. "Thiếu Nữ", "Nam Oanh Vũ"), và đã là Đoàn sinh chính thức hay chưa.
- [ ] KHI Đoàn sinh đã gia nhập từ 3 tháng trở lên mà chưa có ngày phát nguyện THÌ trang chi
  tiết và danh sách hiện nhắc "Đủ 3 tháng, chưa phát nguyện".
- [ ] KHI bấm vào số điện thoại phụ huynh trên điện thoại THÌ máy mở cuộc gọi.

Thêm, sửa
- [ ] KHI thêm Đoàn sinh thiếu một thông tin bắt buộc THÌ không lưu được và thấy rõ ô nào
  thiếu.
- [ ] KHI nhập ngày sinh, ngày gia nhập hoặc ngày phát nguyện ở tương lai THÌ không lưu được.
- [ ] KHI tuổi của Đoàn sinh nằm ngoài độ tuổi của ngành của Đoàn (Đồng 6–12, Thiếu 13–18,
  Thanh 19–50, `NQ III.15.4.e`) THÌ thấy cảnh báo nhưng vẫn lưu được.
- [ ] KHI sửa và lưu THÌ danh sách và trang chi tiết hiện thông tin mới.
- [ ] KHI chuyển Đoàn sinh sang Đoàn khác hoặc sang Đội/Chúng/Đàn khác THÌ vai trò trưởng/phó
  cũ bị bỏ; khi sang Đoàn khác thì Đoàn sinh về mục "Chưa xếp" của Đoàn mới nếu không chọn
  nhóm mới.

Nghỉ, chuyển đi, xóa
- [ ] KHI đánh dấu Đoàn sinh "Đã nghỉ" hoặc "Đã chuyển đi" THÌ họ không còn trong danh sách
  đang sinh hoạt, nhưng vẫn xem được trong danh sách "Đã nghỉ / chuyển đi" và đưa lại về
  "Đang sinh hoạt" được.
- [ ] KHI xóa hẳn một Đoàn sinh (dùng cho nhập nhầm) THÌ phải xác nhận một lần nữa, và sau
  đó không còn dữ liệu nào của người đó trong ứng dụng.

Đoàn, Đội/Chúng/Đàn
- [ ] KHI tạo Đoàn THÌ phải chọn ngành; tên Đoàn không trùng trong đơn vị.
- [ ] KHI tạo nhóm trong Đoàn ngành Đồng THÌ nhóm là Đàn; trong Đoàn ngành Thiếu, Thanh THÌ
  phải chọn Đội hoặc Chúng. Tên nhóm không trùng trong Đoàn.
- [ ] KHI xóa một Đoàn hoặc Đội/Chúng/Đàn còn Đoàn sinh (kể cả Đoàn sinh đã nghỉ, đã chuyển
  đi) THÌ không xóa được và được báo lý do; đổi tên thì luôn được.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên màn hình rộng 360px; mọi nút,
  liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Đăng nhập, tài khoản Ban Huynh trưởng, tạo đơn vị (spec 002).
- Phân quyền khác nhau giữa các chức vụ (câu hỏi 2).
- Chuyển dữ liệu cũ từ Excel/Google Sheets: PO xác nhận cần (06/12/2026); viết spec riêng
  ngay sau spec này. Danh sách trên giấy thì nhập tay qua tính năng này.
- Chuyển hồ sơ sang đơn vị khác, nhận Đoàn sinh từ đơn vị khác chuyển đến (ngoài thêm mới
  bằng tay), báo cho đơn vị kia (`NQ IV.20.4`).
- Điểm danh, bậc học và thi vượt bậc, trại huấn luyện, khen thưởng, kỷ luật.
- Huynh trưởng và sách tịch.
- Xuất file, in danh sách.
- Ảnh Đoàn sinh, ghi chú tự do.
- Tự động chuyển Đoàn khi Đoàn sinh lên tuổi ngành khác.
- Dòng ghi chú "ứng dụng cộng đồng, không chính thức" (`docs/constitution.md` IV, chưa
  chốt) — làm một lần cho toàn ứng dụng, không riêng spec này.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. **Thông tin lưu cho mỗi Đoàn sinh** (bảng ở trên) có đủ / thừa không? Cụ thể:
   - Có cần **pháp danh** không? Nội quy không nhắc, nhưng nhiều đơn vị dùng.
   - Có cần ô **ghi chú** không? Đề xuất: không — ô tự do dễ bị ghi thông tin nhạy cảm
     (sức khỏe, gia cảnh) của trẻ em (`docs/constitution.md` VI).
   - Có cần địa chỉ, trường học, số điện thoại của chính Đoàn sinh không? Đề xuất: không,
     cho tới khi có việc cần dùng.
2. **Ai được thêm, sửa, xóa?** Nội quy giao Gia trưởng "thu nhận Đoàn sinh vào Gia đình"
   (`NQ III.16.4.a`) và Thư ký quản lý hồ sơ (`NQ III.16.4.d`). Đề xuất: mọi thành viên Ban
   Huynh trưởng xem và sửa được toàn bộ danh sách. Phương án khác: chỉ Gia trưởng, Thư ký
   thêm/xóa; Đoàn trưởng, Đoàn phó chỉ sửa Đoàn của mình.
3. **Ai có tài khoản?** Ban Huynh trưởng theo Nội quy là Gia trưởng, Liên Đoàn trưởng,
   Liên Đoàn phó, Thư ký, Thủ quỹ, các Đoàn trưởng, Đoàn phó (`NQ III.15.4.b`). Huynh trưởng
   không giữ chức vụ (kể cả Tập sự) có được đăng nhập không? (sẽ đưa vào spec 002)
4. **Giữ hồ sơ Đoàn sinh đã nghỉ / chuyển đi bao lâu?** Đề xuất: giữ đến khi Ban Huynh
   trưởng xóa hẳn; không tự xóa.
5. **Đội và Chúng khác nhau thế nào?** Nội quy chỉ nói ngành Thiếu, Thanh có Đội, Chúng
   (`NQ III.15.4.a`). Spec này để người tạo nhóm chọn Đội hay Chúng. Có phải Đội là nam,
   Chúng là nữ không? Nếu đúng, có nên tự chọn theo giới tính không?
6. Ngày phát nguyện có đủ để coi là "Đoàn sinh chính thức" không, hay cần lưu gì thêm?
7. **Tính tuổi thế nào** khi so với độ tuổi ngành? (a) tuổi tròn tính đến hôm nay, hay
   (b) năm hiện tại trừ năm sinh. Ví dụ sinh 12/2013, hôm nay 12/2026: (a) 12 tuổi nếu chưa
   tới sinh nhật, (b) 13 tuổi.
