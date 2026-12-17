# Spec 001: Member list (Danh sách Đoàn sinh)

Trạng thái: Implemented
Sửa đổi 17/12/2026 (PO, PR #126): Huynh trưởng phụ trách một Đoàn (Đoàn trưởng, Đoàn phó của Đoàn đó hoặc người được giao tạm) được thêm Đoàn sinh mới vào Đoàn mình phụ trách và xóa hẳn Đoàn sinh thuộc Đoàn mình (vẫn qua trang xác nhận lần hai); không thêm/xóa Đoàn sinh của Đoàn khác và vẫn không tự chuyển Đoàn. Phê duyệt sửa đổi: khi PO merge PR của nhánh này.
Sửa đổi 12/12/2026 (spec 009, PO): ngày của trại huấn luyện lưu đủ ngày/tháng/năm thay vì năm; dữ liệu cũ đổi thành 01/01 của năm đó. Phê duyệt: khi PO merge PR của spec 009.
Phê duyệt: 06/12/2026, https://github.com/ducchetrongminh/aolam/pull/3
Sửa đổi: 06/12/2026 — thêm Quản trị viên (spec 002) có mọi quyền Thường vụ, kể cả chuyển Đoàn;
một Huynh trưởng thuộc được nhiều đơn vị, nên tiêu chí cách ly tính theo đơn vị đang mở;
người quản lý giao tạm, không có ngày hết hạn (PO, trả lời câu hỏi spec 002 tại
https://github.com/ducchetrongminh/aolam/pull/6). Sửa tại https://github.com/ducchetrongminh/aolam/pull/8.
Sửa đổi: 08/12/2026 — mỗi ô ngày vừa gõ được dạng `dd/mm/yyyy` vừa bấm biểu tượng lịch cuối ô để chọn từ lịch của trình duyệt (ô luôn hiện dd/mm/yyyy; chỉ cửa sổ lịch theo ngôn ngữ trình duyệt); Ngày gia nhập khi thêm mới mặc định là hôm nay; danh sách Đoàn sinh có thêm dạng bảng trên màn từ 768px trở lên, màn hẹp luôn là danh sách (nút Danh sách / Bảng; "Lọc" và "Cột" là hai mục thu gọn; người dùng chọn cột, lọc theo Đoàn, giới tính, bậc, sắp xếp theo cột; lựa chọn được nhớ) (PO). Phê duyệt sửa đổi: khi PO merge PR của nhánh này.
Sửa đổi: 08/12/2026 — bỏ "ngày chỉ biết năm": mọi ngày là một ô chọn ngày, không biết ngày thì người
dùng tự chọn 01/01 (PO). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/43.
Sửa đổi: ngày chỉ biết năm (đã bỏ, xem dòng trên); Đoàn có giới tính (PO, 06/12/2026; đi cùng spec 003). Phê duyệt sửa
đổi: khi PO merge
https://github.com/ducchetrongminh/aolam/pull/7.
Sửa đổi: 07/12/2026 — giao diện dùng được cả trên máy tính (laptop, màn hình rộng), không chỉ điện
thoại (PO). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/17.
Sửa đổi: 08/12/2026 — mỗi Đội/Chúng/Đàn chỉ có một trưởng; mỗi Đoàn sinh ghi mỗi bậc một lần, mỗi trại một dòng
(ghi lại thì ghi đè) (PO). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/43.
Sửa đổi: 08/12/2026 — Đoàn đổi giới tính chỉ giữa Nam/Nữ và Chung, không đổi thẳng Nam ↔ Nữ (PO, trong phiên build T1). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/45.
Sửa đổi: 08/12/2026 — Đoàn sinh là một thành viên loại Đoàn sinh, cùng bảng với Huynh trưởng (ADR 0011); hồ sơ
thêm "bậc đang học" lưu riêng, bậc nhỏ nhất của ngành khi thêm mới, đề xuất đổi khi sửa ngày lên bậc hoặc
ngày trúng cách (PO). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/43.
Sửa đổi: 08/12/2026 — chuyển Đoàn chỉ sang Đoàn cùng giới tính với Đoàn sinh hoặc Đoàn Chung, và chỉ
Đoàn sinh đang sinh hoạt (đã nghỉ, đã chuyển đi thì đưa lại sinh hoạt trước); Đoàn sinh
đánh dấu Đã nghỉ / Đã chuyển đi thì mất vai trò trưởng/phó (vẫn ở Đội/Chúng/Đàn cũ); một lần lưu vừa đổi
ngày lên bậc vừa thêm ngày trúng cách thì đề xuất bậc đứng sau hơn trong danh sách bậc (PO, trong phiên
build T6–T8). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/49.
Liên quan: ADR 0006 (cách ly dữ liệu giữa các đơn vị); `NQ III.15.4`, `NQ IV.20`, `NQ V.24`, `NQ V.25`.
Phụ thuộc: spec 002 (tạo đơn vị, tài khoản, đăng nhập, gán chức vụ, Quản trị viên). Spec 001
không được đưa vào sử dụng trước khi spec 002 xong, vì dữ liệu có trẻ em.

## Tại sao
Ban Huynh trưởng cần biết đơn vị có những Đoàn sinh nào, thuộc ngành, Đoàn, Đội/Chúng/Đàn
nào, đã học tới bậc nào, và liên lạc với phụ huynh ra sao. Thư ký quản lý hồ sơ Gia đình
(`NQ III.16.4.d`); Đoàn trưởng điều khiển sinh hoạt Đoàn (`NQ III.16.4.g`) và liên hệ phụ
huynh khi Đoàn sinh nghỉ không lý do (`NQ VIII.43.1.a`). Hiện các đơn vị giữ danh bộ trên
giấy, Excel hoặc Google Sheets. Đây là dữ liệu nền cho các tính năng sau (điểm danh, thi
vượt bậc, báo cáo).

## Cái gì
Huynh trưởng xem, tìm, thêm, sửa hồ sơ Đoàn sinh của đơn vị mình, sắp họ vào Đoàn,
Đội/Chúng/Đàn, và ghi quá trình tu học (bậc học, trại huấn luyện), trên điện thoại. Đoàn
sinh nghỉ hoặc chuyển đi vẫn được giữ để tra cứu. Không ai thấy được Đoàn sinh của đơn vị
khác.

### Hồ sơ một Đoàn sinh
PO (06/12/2026): làm các trường này trước; trường khác (ngày quy y, bổn sư…) để sau.

| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Họ và tên | Có | Nhận diện, tìm kiếm |
| Pháp danh | Không | Nhận diện, tìm kiếm (PO, 06/12/2026) |
| Ngày sinh (ngày, hoặc chỉ năm) | Có | Tính tuổi, cảnh báo tuổi không hợp ngành (`NQ III.15.4.e`) |
| Giới tính (Nam / Nữ) | Có | Ghi rõ Nam/Nữ Oanh Vũ, Thiếu Nam/Nữ, Thanh Nam/Nữ (`NQ III.15.4.e`); Đội là nam, Chúng là nữ |
| Đoàn | Có | `NQ III.15.4.a` |
| Đội / Chúng / Đàn | Không | `NQ III.15.4.a` |
| Vai trò: trưởng / phó Đội, Chúng, Đàn | Không | Đội trưởng, Chúng trưởng, Đầu đàn, Đội phó, Chúng phó, Thứ đàn (`NQ III.15.4.a`) |
| Ngày gia nhập | Không | Nhắc khi đủ 3 tháng mà chưa phát nguyện (`NQ IV.20.3`) |
| Ngày phát nguyện | Không | Có ngày này = Đoàn sinh chính thức (`NQ IV.20.3`; PO, 06/12/2026) |
| Họ tên và số điện thoại phụ huynh | Không | Liên hệ phụ huynh (`NQ VIII.43.1`) |
| Trạng thái: Đang sinh hoạt / Đã nghỉ / Đã chuyển đi | Có (mặc định Đang sinh hoạt) | Giữ hồ sơ khi Đoàn sinh nghỉ hoặc chuyển sinh hoạt (`NQ IV.20.4`) |

**Ngày** (PO, 08/12/2026, thay "ngày chỉ biết năm" của 06/12/2026): mọi ngày (sinh, gia nhập,
phát nguyện, lên bậc, trúng cách) nhập bằng một ô chọn ngày và hiện đủ ngày/tháng/năm. Danh sách
cũ chỉ ghi năm thì người dùng tự chọn ngày 01/01 của năm đó (hoặc ngày khác); ứng dụng không có
dấu hay chế độ riêng cho ngày chỉ biết năm. Ngày dự trại huấn luyện cũng là ngày đủ (spec 009).
- So thứ tự hai ngày là so ngày đủ.
- Tuổi là năm hiện tại trừ năm sinh.
- Nhắc "Đủ 3 tháng, chưa phát nguyện" tính từ ngày gia nhập.

### Quá trình tu học
Mỗi Đoàn sinh có hai danh sách, Huynh trưởng ghi tay (chưa có tính năng tổ chức thi). Cả hai
danh sách theo yêu cầu PO (06/12/2026).

| Danh sách | Mỗi dòng gồm | Theo |
|---|---|---|
| Bậc học | Bậc, ngày lên bậc (bắt buộc); ngày trúng cách thi khảo sát (không bắt buộc) | `NQ V.24` |
| Trại / khóa huấn luyện | Tên trại, ngày, trúng cách hay không | `NQ V.25` |

Các bậc theo ngành (`NQ V.24`): ngành Đồng — Mở Mắt, Cánh Mềm, Chân Cứng, Tung Bay; ngành
Thiếu — Hướng Thiện, Sơ Thiện, Trung Thiện, Chánh Thiện; ngành Thanh — Hòa, Minh, Kiến,
Trực. Trại theo ngành (`NQ V.25`): ngành Đồng — Tuyết Sơn; ngành Thiếu — Anoma – Ni Liên;
ngành Thanh — Tu Đạt Đa – Tỳ Xá Khư. Mỗi bậc chỉ ghi một lần cho một Đoàn sinh; mỗi trại chỉ có một dòng, ghi lại thì thay ngày và kết quả (PO, 08/12/2026). **Bậc đang học** là một thông tin lưu riêng trên hồ sơ, không tính từ các ngày (PO,
08/12/2026):
- Đoàn sinh mới thêm có bậc đang học là bậc nhỏ nhất của ngành của Đoàn (Đồng: Mở Mắt; Thiếu:
  Hướng Thiện; Thanh: Hòa); sửa tay được.
- Khi lưu một **ngày lên bậc** mới hoặc đổi, ứng dụng đề xuất bậc đang học là bậc có ngày lên bậc
  gần nhất (so ngày; cùng ngày thì bậc đứng sau trong danh sách trên). Khi lưu một **ngày trúng
  cách** mới (trước đó trống) của bậc X, ứng dụng đề xuất bậc đang học là bậc kế tiếp X trong ngành;
  bậc cuối của ngành (Tung Bay, Chánh Thiện, Trực) thì không đề xuất. Một lần lưu có cả hai trường hợp
  thì đề xuất bậc đứng sau hơn trong danh sách trên. Người dùng xác nhận mới đổi.

### Đoàn, Đội/Chúng/Đàn
Mỗi Đoàn có tên, thuộc một ngành (Đồng, Thiếu, Thanh) và có giới tính (PO, 06/12/2026): Nam, Nữ
hoặc Chung (cả nam và nữ). Ngành của Đoàn sinh là ngành của Đoàn họ đang ở. Đoàn sinh khác giới
tính với Đoàn Nam hoặc Nữ thì được cảnh báo nhưng vẫn lưu được, như cảnh báo tuổi; giới tính của
Đoàn bắt buộc chọn (PO, 06/12/2026). Trong Đoàn ngành
Đồng là các Đàn, cả nam và nữ; trong Đoàn ngành Thiếu, Thanh, nam ở Đội, nữ ở Chúng
(PO, 06/12/2026).

### Quyền
Theo PO (06/12/2026). Mọi Huynh trưởng của
đơn vị đăng nhập được.
Chức vụ và việc gán Huynh trưởng phụ trách Đoàn được quản lý ở spec 002.

| Ai | Được làm |
|---|---|
| Thường vụ (Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ — `NQ III.15.4.c`) và Quản trị viên (spec 002) | Xem tất cả; thêm, sửa (trừ chuyển Đoàn), xóa mọi Đoàn sinh; tạo, đổi tên, đổi giới tính, xóa mọi Đoàn; tạo, đổi tên, xóa mọi Đội/Chúng/Đàn |
| Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên | Thêm nữa: chuyển Đoàn sinh sang Đoàn khác (thường sau khi có quyết định lên Đoàn). Không ai khác chuyển Đoàn được, kể cả Liên Đoàn phó, Thủ quỹ |
| Huynh trưởng **phụ trách** một Đoàn (Đoàn trưởng, Đoàn phó của Đoàn đó, hoặc được người quản lý giao tạm) | Xem tất cả; thêm, sửa hồ sơ, ghi quá trình tu học và xóa hẳn Đoàn sinh trong Đoàn mình phụ trách (sửa đổi 17/12/2026); tạo, đổi tên Đội/Chúng/Đàn của Đoàn đó và xếp Đoàn sinh vào; không chuyển họ sang Đoàn khác |
| Huynh trưởng khác (kể cả Tập sự) | Chỉ xem, kể cả số điện thoại phụ huynh |

"Giao tạm": người quản lý (Thường vụ, Quản trị viên — spec 002) gán thêm một Huynh trưởng phụ
trách một Đoàn; một Huynh trưởng có thể phụ trách nhiều Đoàn. Không có ngày tự hết hạn; gán, gỡ ở
spec 002.

## User stories
- Là Huynh trưởng, tôi muốn xem danh sách Đoàn sinh đang sinh hoạt theo từng
  Đoàn và Đội/Chúng/Đàn, để biết Đoàn của mình có ai.
- Là Huynh trưởng, tôi muốn tìm Đoàn sinh theo tên hoặc pháp danh, để mở
  nhanh hồ sơ và số điện thoại phụ huynh.
- Là Thư ký (Thường vụ), tôi muốn thêm Đoàn sinh mới và sửa hồ sơ, để danh bộ Gia đình đúng.
- Là Đoàn trưởng, tôi muốn sửa hồ sơ, ghi lên bậc và xếp Đội/Chúng/Đàn cho Đoàn sinh trong
  Đoàn mình, để hồ sơ khớp với thực tế.
- Là Thư ký, tôi muốn đánh dấu Đoàn sinh đã nghỉ hoặc đã chuyển đi mà không mất hồ sơ, để
  tra cứu lại khi cần.
- Là Thư ký, tôi muốn tạo và đổi tên các Đoàn, Đội/Chúng/Đàn của đơn vị.

## Tiêu chí chấp nhận
Truy cập, cách ly, quyền
- [ ] KHI người chưa đăng nhập mở bất kỳ trang nào của danh sách THÌ không thấy dữ liệu
  Đoàn sinh nào và được đưa tới trang đăng nhập (spec 002).
- [ ] KHI bất kỳ người dùng nào đang mở đơn vị A dùng bất kỳ trang hoặc thao tác nào (kể cả sửa
  đường dẫn hoặc gửi mã của Đoàn sinh, Đoàn, Đội/Chúng/Đàn thuộc đơn vị B) THÌ không xem, sửa,
  xóa được dữ liệu nào của đơn vị B qua trang của A, kể cả khi chính họ cũng là Huynh trưởng của
  B (ADR 0006; một người thuộc được nhiều đơn vị, spec 002).
- [ ] KHI người không thuộc Thường vụ, không phải Quản trị viên thử thêm, xóa Đoàn sinh, tạo,
  sửa, xóa Đoàn, hoặc xóa Đội/Chúng/Đàn THÌ bị từ chối, kể cả khi gửi yêu cầu trực tiếp không qua giao diện; giao
  diện không hiện các nút đó cho họ.
- [ ] KHI người không phải Gia trưởng, Liên Đoàn trưởng, Thư ký hay Quản trị viên thử chuyển Đoàn
  sinh sang Đoàn khác THÌ bị từ chối như trên.
- [ ] KHI Huynh trưởng phụ trách Đoàn X tạo hoặc đổi tên Đội/Chúng/Đàn trong Đoàn X THÌ được;
  trong Đoàn khác THÌ bị từ chối. KHI người không thuộc Thường vụ, không phải Quản trị viên và
  không phụ trách Đoàn nào tạo hoặc đổi tên Đội/Chúng/Đàn THÌ bị từ chối, kể cả khi gửi yêu cầu trực tiếp.
- [ ] KHI Huynh trưởng phụ trách Đoàn X sửa Đoàn sinh của Đoàn X THÌ được; KHI sửa Đoàn sinh
  của Đoàn Y mình không phụ trách THÌ bị từ chối.
- [ ] KHI một Huynh trưởng thôi phụ trách Đoàn X (gỡ ở spec 002) THÌ từ đó họ không sửa được
  Đoàn sinh của Đoàn X nữa.
- [ ] KHI người dùng không thuộc Thường vụ, không phải Quản trị viên và không phụ trách Đoàn nào mở
  danh sách THÌ xem được mọi Đoàn sinh, kể cả số điện thoại phụ huynh, nhưng không có nút sửa.

Xem, tìm
- [ ] KHI mở danh sách THÌ thấy Đoàn sinh đang sinh hoạt, nhóm theo Đoàn rồi theo
  Đội/Chúng/Đàn; Đoàn sinh chưa vào Đội/Chúng/Đàn nào nằm ở mục "Chưa xếp" của Đoàn; mỗi Đội/Chúng/Đàn hiện
  số Đoàn sinh. Đoàn và Đội/Chúng/Đàn xếp theo tên; Đoàn sinh xếp theo tên rồi họ (vd. "Nguyễn Văn An"
  trước "Lê Thị Bình"). Mỗi dòng hiện họ tên, pháp danh, bậc đang học.
- [ ] KHI chuyển sang dạng "Bảng" THÌ mỗi Đoàn sinh một dòng với các cột người dùng chọn (Pháp danh, Tuổi, Giới tính, Đoàn, Đội/Chúng/Đàn, Bậc đang học, Ngày gia nhập, Ngày phát nguyện, Phụ huynh, Điện thoại phụ huynh); bấm tiêu đề cột để sắp xếp; lọc theo Đoàn, giới tính, bậc; tìm kiếm như dạng danh sách; lựa chọn dạng xem và cột được nhớ cho lần sau. Dạng "Danh sách" vẫn là mặc định.
- [ ] KHI gõ một phần họ tên hoặc pháp danh THÌ chỉ còn các Đoàn sinh khớp, không phân biệt
  hoa thường và có dấu hay không (gõ "duc" tìm được "Đức").
- [ ] KHI lọc theo một Đoàn THÌ chỉ thấy Đoàn sinh của Đoàn đó.
- [ ] KHI mở một Đoàn sinh THÌ thấy đủ hồ sơ, tuổi (cùng cách tính với cảnh báo bên dưới), ngành kèm giới tính (vd. "Thiếu Nữ",
  "Nam Oanh Vũ"), đã là Đoàn sinh chính thức hay chưa, bậc đang học, và quá trình tu học
  xếp theo thời gian.
- [ ] KHI Đoàn sinh đã gia nhập từ 3 tháng trở lên mà chưa có ngày phát nguyện THÌ trang chi
  tiết và danh sách hiện nhắc "Đủ 3 tháng, chưa phát nguyện".
- [ ] KHI bấm vào số điện thoại phụ huynh trên điện thoại THÌ máy mở cuộc gọi.

Thêm, sửa
- [ ] KHI thêm Đoàn sinh thiếu một thông tin bắt buộc THÌ không lưu được và thấy rõ ô nào
  thiếu.
- [ ] KHI nhập ngày sinh, ngày gia nhập, ngày phát nguyện, ngày lên bậc hoặc ngày trúng cách
  ở tương lai, hoặc ngày dự trại huấn luyện ở tương lai, THÌ không lưu được.
- [ ] KHI một ngày trong hồ sơ hoặc quá trình tu học trước ngày sinh, ngày phát nguyện trước
  ngày gia nhập, hoặc ngày trúng cách trước ngày lên bậc của chính dòng đó THÌ không lưu được.
- [ ] KHI thêm hoặc sửa ngày sinh, ngày gia nhập, ngày phát nguyện, ngày lên bậc, ngày trúng cách
  THÌ vừa gõ được dạng dd/mm/yyyy vừa chọn được từ lịch (từ 01/01/1900 đến hôm nay); mọi nơi hiện đủ ngày/tháng/năm theo dạng dd/mm/yyyy.
- [ ] KHI hai bậc học có cùng ngày lên bậc (vd. Hướng Thiện và Sơ Thiện cùng 15/08/2019) THÌ bậc
  được đề xuất làm bậc đang học là bậc đứng sau trong danh sách bậc (Sơ Thiện).
- [ ] KHI tuổi của Đoàn sinh nằm ngoài độ tuổi của ngành của Đoàn (Đồng 6–12, Thiếu 13–18,
  Thanh 19–50, `NQ III.15.4.e`) THÌ thấy cảnh báo nhưng vẫn lưu được. Tuổi để so = năm hiện
  tại trừ năm sinh (PO, 06/12/2026).
- [ ] KHI thêm, sửa Đoàn sinh mà giới tính khác giới tính của Đoàn (nữ ở Đoàn Nam, nam ở
  Đoàn Nữ) THÌ thấy cảnh báo nhưng vẫn lưu được; trang chi tiết của Đoàn sinh đó hiện cảnh báo.
  Đoàn Chung thì không cảnh báo.
- [ ] KHI chuyển Đoàn sinh sang Đoàn khác THÌ chỉ chọn được Đoàn cùng giới tính với Đoàn sinh hoặc Đoàn
  Chung, và chỉ chuyển được Đoàn sinh đang sinh hoạt; ngoài ra thì bị từ chối, kể cả khi gửi yêu cầu
  trực tiếp.
- [ ] KHI sửa và lưu THÌ danh sách và trang chi tiết hiện thông tin mới.
- [ ] KHI xếp Đoàn sinh vào Đội/Chúng trong Đoàn ngành Thiếu, Thanh THÌ chỉ chọn được Đội nếu là
  nam, Chúng nếu là nữ; trong Đoàn ngành Đồng THÌ xếp vào Đàn nào cũng được.
- [ ] KHI sửa giới tính của Đoàn sinh đang ở Đội hoặc Chúng THÌ thấy báo trước rằng họ sẽ về
  mục "Chưa xếp" và mất vai trò trưởng/phó; lưu thì đúng như vậy.
- [ ] KHI đặt một Đoàn sinh làm trưởng của Đội/Chúng/Đàn đã có trưởng THÌ không lưu và báo tên người đang là trưởng (Đội phó, Chúng phó, Thứ đàn không giới hạn số người).
- [ ] KHI chuyển Đoàn sinh sang Đoàn khác hoặc sang Đội/Chúng/Đàn khác THÌ vai trò trưởng/phó
  cũ bị bỏ; khi sang Đoàn khác thì Đoàn sinh về mục "Chưa xếp" của Đoàn mới nếu không chọn
  Đội/Chúng/Đàn mới.

Quá trình tu học
- [ ] KHI thêm hoặc sửa một dòng bậc học THÌ chọn được bậc của bất kỳ ngành nào (để ghi lại
  quá trình từ ngành trước), các bậc nhóm theo ngành và ngành hiện tại ở trên cùng. KHI lưu ngày
  lên bậc hoặc ngày trúng cách mới THÌ thấy đề xuất đổi bậc đang học như ở "Bậc đang học"; xác nhận
  thì bậc đang học đổi, không xác nhận thì giữ nguyên.
- [ ] KHI thêm Đoàn sinh THÌ bậc đang học là bậc nhỏ nhất của ngành của Đoàn đó.
- [ ] KHI thêm hoặc sửa một dòng trại huấn luyện THÌ chọn được trại của bất kỳ ngành nào,
  nhóm như trên.
- [ ] KHI Đoàn sinh chuyển sang Đoàn ngành khác THÌ quá trình tu học cũ vẫn giữ nguyên.
- [ ] KHI mở quá trình tu học của Đoàn sinh THÌ mỗi bậc và mỗi trại có đúng một chỗ ghi; bậc, trại đã ghi hiện sẵn, ghi lại là thay, xóa ô là bỏ ghi; không có hai dòng cho cùng một bậc hoặc một trại.
- [ ] KHI sửa hoặc xóa một dòng trong quá trình tu học THÌ đề xuất đổi bậc đang học tính lại đúng, không tự đổi.

Nghỉ, chuyển đi, xóa
- [ ] KHI đánh dấu Đoàn sinh "Đã nghỉ" hoặc "Đã chuyển đi" THÌ họ không còn trong danh sách
  đang sinh hoạt, nhưng vẫn xem được trong danh sách "Đã nghỉ / chuyển đi" và đưa lại về
  "Đang sinh hoạt" được. Hồ sơ được giữ đến khi Thường vụ hoặc Quản trị viên xóa hẳn (PO, 06/12/2026).
  Đoàn sinh đang là trưởng/phó thì mất vai trò đó, vẫn ở Đội/Chúng/Đàn cũ; đưa lại sinh hoạt thì
  không tự có lại vai trò.
- [ ] KHI xóa hẳn một Đoàn sinh (dùng cho nhập nhầm) THÌ phải xác nhận một lần nữa, và sau
  đó không còn dữ liệu nào của người đó trong ứng dụng, kể cả quá trình tu học.

Đoàn, Đội/Chúng/Đàn
- [ ] KHI tạo Đoàn THÌ phải chọn ngành và giới tính (Nam / Nữ / Chung); tên Đoàn không trùng
  trong đơn vị.
- [ ] KHI Thường vụ, Quản trị viên đổi giới tính của Đoàn (Nam hoặc Nữ sang Chung, Chung sang Nam hoặc Nữ; không đổi thẳng Nam ↔ Nữ) THÌ được, sau khi thấy "N Đoàn sinh sẽ
  khác giới tính với Đoàn"; Đội/Chúng/Đàn của Đoàn đổi loại theo: sang Nam thì Chúng thành Đội, sang Nữ
  thì Đội thành Chúng, sang Chung thì giữ nguyên loại đang có (tên không đổi; PO, 08/12/2026);
  các Đoàn sinh khác giới tính hoặc khác loại Đội/Chúng có cảnh báo ở trang chi tiết, vẫn giữ nguyên
  chỗ xếp. Người khác đổi THÌ bị từ chối.
- [ ] KHI tạo Đội/Chúng/Đàn trong Đoàn ngành Đồng THÌ đó là Đàn; trong Đoàn ngành Thiếu, Thanh THÌ là
  Đội nếu Đoàn Nam, Chúng nếu Đoàn Nữ, và phải chọn Đội (nam) hoặc Chúng (nữ) nếu Đoàn Chung.
  Tên Đội/Chúng/Đàn không trùng trong Đoàn.
- [ ] KHI xóa một Đoàn hoặc Đội/Chúng/Đàn còn Đoàn sinh (kể cả Đoàn sinh đã nghỉ, đã chuyển
  đi) THÌ không xóa được và được báo lý do; đổi tên thì luôn được.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên điện thoại (màn hình rộng 360px) và
  trên máy tính (laptop, màn hình rộng tới 1920px), không phải cuộn ngang ở cả hai; mọi nút,
  liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Tạo đơn vị, tài khoản, đăng nhập, gán chức vụ, quyền Quản trị viên và phụ trách Đoàn (spec 002).
- Chuyển dữ liệu cũ từ Excel/Google Sheets: PO xác nhận cần (06/12/2026); viết spec riêng
  ngay sau spec này. Danh bộ trên giấy thì nhập tay qua tính năng này.
- Tổ chức thi khảo sát, trại huấn luyện, cấp chứng chỉ; tự lên bậc.
- Chuyển hồ sơ sang đơn vị khác, nhận Đoàn sinh từ đơn vị khác chuyển đến (ngoài thêm mới
  bằng tay), báo cho đơn vị kia (`NQ IV.20.4`).
- Điểm danh, khen thưởng, kỷ luật.
- Huynh trưởng và sách tịch.
- Xuất file, in danh bộ.
- Ảnh Đoàn sinh, ghi chú tự do (dễ chứa thông tin nhạy cảm của trẻ em,
  `docs/constitution.md` VI).
- Tự động chuyển Đoàn khi Đoàn sinh lên tuổi ngành khác.
- Cho mỗi đơn vị tự chỉnh ai được xem gì (PO: trước mắt ai cũng xem được, nhận góp ý sau).
- Ghi số, ngày quyết định lên Đoàn.
- Các trường hồ sơ khác: ngày quy y, bổn sư… (PO: để sau); địa chỉ, trường học, số điện
  thoại của chính Đoàn sinh (chưa có việc dùng, `docs/constitution.md` VI).
- Dòng ghi chú "ứng dụng cộng đồng, không chính thức" (`docs/constitution.md` IV, chưa
  chốt) — làm một lần cho toàn ứng dụng, không riêng spec này.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Không còn. Thường vụ tạo, đổi tên, xóa mọi Đoàn và Đội/Chúng/Đàn (PO, 06/12/2026; sau đó thêm
Quản trị viên, xem dòng Sửa đổi).
