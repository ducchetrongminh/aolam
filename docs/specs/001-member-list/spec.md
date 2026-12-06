# Spec 001: Danh sách Đoàn sinh

Trạng thái: Draft
Phê duyệt: <ngày, link PR>
Liên quan: ADR 0006 (mỗi đơn vị một bản cài đặt); `NQ III.15.4`, `NQ IV.20`, `NQ V.24`

## Tại sao
Ban Huynh trưởng cần biết đơn vị có những Đoàn sinh nào, thuộc ngành, Đoàn, Đội/Chúng/Đàn
nào, và liên lạc với phụ huynh ra sao. Thư ký quản lý hồ sơ Gia đình (`NQ III.16.4.d`);
Đoàn trưởng điều khiển sinh hoạt Đoàn (`NQ III.16.4.g`); Đoàn trưởng liên hệ phụ huynh khi
Đoàn sinh nghỉ không lý do (`NQ VIII.43.1.a`). Đây là dữ liệu nền cho các tính năng sau
(điểm danh, bậc học, báo cáo).

## Cái gì
Ban Huynh trưởng xem, tìm, thêm, sửa Đoàn sinh của đơn vị và sắp họ vào Đoàn,
Đội/Chúng/Đàn, trên điện thoại. Đoàn sinh nghỉ hoặc chuyển đi vẫn được giữ lại để tra cứu.

Thông tin một Đoàn sinh (đề xuất, chờ PO xác nhận — câu hỏi 1):

| Thông tin | Bắt buộc | Vì sao cần |
|---|---|---|
| Họ và tên | Có | Nhận diện |
| Ngày sinh | Có | Xếp ngành theo tuổi (`NQ III.15.4.e`); dưới 18 tuổi cần phụ huynh ký đơn (`NQ IV.20.1`) |
| Giới tính (Nam / Nữ) | Có | Nam/Nữ Oanh Vũ, Thiếu Nam/Nữ, Thanh Nam/Nữ (`NQ III.15.1.b`, `NQ III.15.4.e`) |
| Đoàn | Có | `NQ III.15.4.a` |
| Đội / Chúng / Đàn | Không | `NQ III.15.4.a` |
| Vai trò trong Đội/Chúng/Đàn (trưởng / phó) | Không | Đội trưởng, Chúng trưởng, Đầu đàn, Đội phó, Chúng phó, Thứ đàn (`NQ III.15.4.a`) |
| Ngày gia nhập | Không | Tính 3 tháng trước khi phát nguyện (`NQ IV.20.3`) |
| Ngày phát nguyện | Không | Có ngày này = Đoàn sinh chính thức (`NQ IV.20.3`) |
| Họ tên và số điện thoại phụ huynh | Không | Liên hệ phụ huynh (`NQ VIII.43.1`) |
| Ghi chú | Không | |
| Trạng thái: Đang sinh hoạt / Đã nghỉ / Đã chuyển đi | Có (mặc định Đang sinh hoạt) | Giữ lịch sử; chuyển sinh hoạt (`NQ IV.20.4`) |

Mỗi Đoàn có tên và thuộc một ngành (Đồng, Thiếu, Thanh). Ngành của Đoàn sinh là ngành của
Đoàn họ đang ở.

## User stories
- Là Huynh trưởng trong Ban Huynh trưởng, tôi muốn xem danh sách Đoàn sinh đang sinh hoạt
  theo từng Đoàn và Đội/Chúng/Đàn, để biết Đoàn của mình có ai.
- Là Huynh trưởng trong Ban Huynh trưởng, tôi muốn tìm Đoàn sinh theo tên, để mở nhanh
  thông tin và số điện thoại phụ huynh.
- Là Thư ký, tôi muốn thêm Đoàn sinh mới và sửa thông tin, để hồ sơ Gia đình đúng.
- Là Đoàn trưởng, tôi muốn chuyển Đoàn sinh sang Đội/Chúng/Đàn hoặc Đoàn khác, để danh sách
  khớp với thực tế.
- Là Thư ký, tôi muốn đánh dấu Đoàn sinh đã nghỉ hoặc đã chuyển đi mà không mất hồ sơ, để
  tra cứu lại khi cần.
- Là Thư ký, tôi muốn tạo và đổi tên các Đoàn, Đội/Chúng/Đàn của đơn vị.

## Tiêu chí chấp nhận
Truy cập
- [ ] KHI người chưa đăng nhập mở bất kỳ trang nào của danh sách THÌ không thấy dữ liệu
  Đoàn sinh nào và được đưa tới trang đăng nhập.

Xem, tìm
- [ ] KHI mở danh sách THÌ thấy Đoàn sinh đang sinh hoạt, nhóm theo Đoàn rồi theo
  Đội/Chúng/Đàn; Đoàn sinh chưa vào Đội/Chúng/Đàn nằm ở nhóm riêng của Đoàn; mỗi nhóm hiện
  số Đoàn sinh.
- [ ] KHI gõ một phần họ tên (có dấu hoặc không dấu, hoa hay thường) THÌ chỉ còn các Đoàn
  sinh có tên khớp.
- [ ] KHI lọc theo một Đoàn THÌ chỉ thấy Đoàn sinh của Đoàn đó.
- [ ] KHI mở một Đoàn sinh THÌ thấy đủ thông tin đã lưu, tuổi hiện tại, và Đoàn sinh đó đã
  là Đoàn sinh chính thức hay chưa.
- [ ] KHI bấm vào số điện thoại phụ huynh trên điện thoại THÌ máy mở cuộc gọi.

Thêm, sửa
- [ ] KHI thêm Đoàn sinh thiếu một thông tin bắt buộc THÌ không lưu được và thấy rõ ô nào
  thiếu.
- [ ] KHI nhập ngày sinh hoặc ngày phát nguyện ở tương lai THÌ không lưu được.
- [ ] KHI tuổi của Đoàn sinh nằm ngoài độ tuổi của ngành của Đoàn (Đồng 6–12, Thiếu 13–18,
  Thanh 19–50, `NQ III.15.4.e`) THÌ thấy cảnh báo nhưng vẫn lưu được.
- [ ] KHI sửa và lưu THÌ danh sách và trang chi tiết hiện thông tin mới.
- [ ] KHI chuyển Đoàn sinh sang Đoàn khác THÌ Đội/Chúng/Đàn cũ bị bỏ và phải chọn lại.

Nghỉ, chuyển đi, xóa
- [ ] KHI đánh dấu Đoàn sinh "Đã nghỉ" hoặc "Đã chuyển đi" THÌ họ không còn trong danh sách
  đang sinh hoạt, nhưng vẫn xem được trong danh sách "Đã nghỉ / chuyển đi" và đưa lại về
  "Đang sinh hoạt" được.
- [ ] KHI xóa hẳn một Đoàn sinh (dùng cho nhập nhầm) THÌ phải xác nhận một lần nữa, và sau
  đó không còn dữ liệu nào của người đó trong ứng dụng.

Đoàn, Đội/Chúng/Đàn
- [ ] KHI tạo Đoàn THÌ phải chọn ngành; tên Đoàn không trùng trong đơn vị.
- [ ] KHI tạo Đội/Chúng/Đàn THÌ nó thuộc một Đoàn; tên không trùng trong Đoàn đó.
- [ ] KHI xóa một Đoàn hoặc Đội/Chúng/Đàn còn Đoàn sinh THÌ không xóa được và được báo lý do.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên màn hình rộng 360px, nút bấm
  đủ lớn cho ngón tay.

## Ngoài phạm vi
- Đăng nhập và quản lý tài khoản Ban Huynh trưởng (spec riêng — câu hỏi 3).
- Phân quyền khác nhau giữa các chức vụ (câu hỏi 2).
- Điểm danh, bậc học và thi vượt bậc, trại huấn luyện, khen thưởng, kỷ luật.
- Huynh trưởng và sách tịch.
- Nhập từ Excel/Google Sheets, xuất file, in danh sách (câu hỏi 4).
- Ảnh Đoàn sinh.
- Tự động chuyển Đoàn khi Đoàn sinh lên tuổi ngành khác.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. **Thông tin lưu cho mỗi Đoàn sinh** (bảng ở trên) có đủ / thừa không? Cụ thể:
   - Có cần **pháp danh** không? Nội quy không nhắc, nhưng nhiều đơn vị dùng.
   - Có cần địa chỉ, trường học, số điện thoại của chính Đoàn sinh (ngành Thanh) không?
     Đề xuất: không, cho tới khi có việc cần dùng (`docs/constitution.md` VI: chỉ thu thập dữ liệu có lý do).
2. **Ai được sửa?** Đề xuất: mọi thành viên Ban Huynh trưởng xem và sửa được toàn bộ danh
   sách. Phương án khác: Đoàn trưởng, Đoàn phó chỉ sửa Đoàn của mình.
3. **Ai có tài khoản, ai tạo tài khoản?** "Ban Huynh trưởng" theo Nội quy là Gia trưởng,
   Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ, các Đoàn trưởng, Đoàn phó
   (`NQ III.15.4.b`). Huynh trưởng không giữ chức vụ (kể cả Tập sự) có được đăng nhập
   không? Đề xuất: Gia trưởng (hoặc Thư ký) tạo tài khoản cho người khác; viết thành spec 002
   và làm cùng lúc, vì spec 001 không dùng được nếu chưa đăng nhập được.
4. Đơn vị hiện đang giữ danh sách ở đâu (giấy, Excel, Google Sheets)? Nếu là file thì có
   cần nhập một lần vào ứng dụng không, hay nhập tay?
5. **Đoàn có tách theo giới tính không** (vd. Đoàn Thiếu Nam, Đoàn Thiếu Nữ), hay một Đoàn có
   cả Đội (nam) và Chúng (nữ)? Spec này giả định Đoàn chỉ gắn với ngành, giới tính ghi trên
   từng Đoàn sinh — đúng với cả hai cách.
6. Ngày phát nguyện có đủ để coi là "Đoàn sinh chính thức" không, hay cần lưu gì thêm?
