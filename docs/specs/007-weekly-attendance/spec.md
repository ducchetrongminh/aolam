# Spec 007: Weekly attendance (Ghi nhận sĩ số tuần)

Trạng thái: Draft
Phê duyệt: chưa
Liên quan: issue #54 ("ghi nhận sĩ số tuần", PO, không có mô tả); spec 001 (Đoàn sinh, Đoàn,
Đội/Chúng/Đàn, quyền phụ trách Đoàn; "Điểm danh" ở mục Ngoài phạm vi); spec 002 (người quản lý,
phụ trách Đoàn); spec 005 (xóa đơn vị); spec 006 (xuất dữ liệu đơn vị); ADR 0006 (cách ly dữ liệu giữa các đơn vị); quy trình
[weekly-attendance.md](../../domain/processes/weekly-attendance.md); `NQ III.16.4.g`,
`NQ III.17.4.b`, `NQ IV.20.3`, `NQ VIII.43.1.a`; `docs/constitution.md` VI.
Phụ thuộc: spec 001, 002, 005, 006 (đã Implemented hoặc Approved). Trang giới thiệu và điều khoản
dữ liệu (spec 004, 002) đã xong.

Ghi chú: PO viết issue không có mô tả và không có mặt khi viết spec này. Mọi lựa chọn dưới đây
là đề xuất của Claude, ghi lại ở "Câu hỏi mở" để PO quyết định trước khi phê duyệt.

## Tại sao
Gia đình Phật tử sinh hoạt thường lệ vào Chủ nhật (`NQ III.17.4.b`); Đoàn trưởng, Đoàn phó điều
khiển sinh hoạt Đoàn hằng tuần (`NQ III.16.4.g`). Ban Huynh trưởng cần biết mỗi tuần mỗi Đoàn có
bao nhiêu Đoàn sinh đến, và ai vắng:
- Đoàn trưởng nhắc nhở và liên hệ phụ huynh khi Đoàn sinh sinh hoạt không liên tục, nghỉ không
  có lý do (`NQ VIII.43.1.a`); muốn vậy phải biết ai nghỉ, nghỉ có phép hay không.
- Đoàn sinh được phát nguyện sau 3 tháng sinh hoạt, tu học liên tục (`NQ IV.20.3`); sĩ số từng
  tuần cho thấy Đoàn sinh có sinh hoạt liên tục không.
- Thường vụ thấy được tình hình sinh hoạt của cả đơn vị mà không phải hỏi từng Đoàn.

Hiện sĩ số được ghi trên sổ giấy hoặc nhắn qua Zalo (giả định, xem "Câu hỏi mở"), khó xem lại
và khó cộng cho cả đơn vị.

## Cái gì
Sau mỗi buổi sinh hoạt, một Huynh trưởng phụ trách Đoàn mở **Sĩ số tuần** trên điện thoại, chọn
Đoàn của mình và đánh dấu từng Đoàn sinh: **Có mặt**, **Vắng có phép** hoặc **Vắng không
phép**. Ứng dụng tính **sĩ số** của Đoàn tuần đó: số Đoàn sinh có mặt trên tổng số Đoàn sinh
được ghi, vd. "Có mặt 18/24". Nếu Đoàn không sinh hoạt tuần đó (vì bất kỳ lý do gì), người
ghi đánh dấu **Đoàn nghỉ tuần này**.

Mọi Huynh trưởng của đơn vị xem được sĩ số tuần của mọi Đoàn, lịch sử sĩ số của từng Đoàn, và
các tuần gần đây của từng Đoàn sinh trên hồ sơ của họ.

### Tuần và ngày sinh hoạt
- "Hôm nay", ngày và thứ luôn tính theo giờ Việt Nam (UTC+7), dù người dùng hay máy chủ ở đâu.
- Một tuần tính từ Thứ Hai đến Chủ nhật. **Tuần hiện tại** là tuần có hôm nay. Mỗi Đoàn có
  **nhiều nhất một bản ghi sĩ số mỗi tuần**.
- Bản ghi có **ngày sinh hoạt**: mặc định là Chủ nhật của tuần (`NQ III.17.4.b`), hoặc hôm nay
  nếu Chủ nhật đó chưa tới; người ghi đổi được sang một ngày khác trong cùng tuần (vd. Đoàn sinh
  hoạt Thứ Bảy). Ngày sinh hoạt không được sau hôm nay.
- Tuần mở mặc định là tuần của Chủ nhật gần nhất, tính cả hôm nay: Chủ nhật mở tuần hiện tại;
  Thứ Hai đến Thứ Bảy mở tuần trước (người ghi thường ghi lại sau buổi sinh hoạt). Người dùng
  chuyển sang tuần trước, tuần sau, không quá tuần hiện tại.
- Ngày viết như spec 001 (`dd/mm/yyyy`), có thêm thứ, vd. "Chủ nhật 06/12/2026".

### Ai được ghi trong một bản ghi
- **Đủ điều kiện** cho một bản ghi: Đoàn sinh hiện **đang sinh hoạt** trong Đoàn, có ngày gia
  nhập trống hoặc không sau ngày sinh hoạt, và chưa có trong bản ghi của Đoàn khác cùng tuần (để
  một người không bị đếm hai lần trong đơn vị). Xếp theo Đội/Chúng/Đàn (như danh sách Đoàn sinh
  của spec 001), cuối cùng là "Chưa xếp".
- Ứng dụng chỉ biết Đoàn và trạng thái **hiện tại** của Đoàn sinh, không biết họ ở Đoàn nào vào
  một ngày đã qua. Vì vậy ghi muộn một tuần cũ thì Đoàn sinh đã chuyển Đoàn, đã nghỉ, đã chuyển
  đi sau tuần đó không ghi được nữa (xem "Câu hỏi mở"). Nên ghi ngay trong tuần.
- Bản ghi giữ danh sách người lúc lưu: Đoàn sinh sau đó chuyển Đoàn, nghỉ, chuyển đi vẫn nằm
  trong bản ghi cũ của Đoàn cũ. Mở lại một bản ghi để sửa thì thấy những người đã ghi; Đoàn sinh
  nay đủ điều kiện mà chưa có trong bản ghi hiện ở mục riêng "Chưa có trong tuần này", đánh dấu
  hay không tùy người ghi.
- Đoàn sinh đến lần đầu mà chưa có hồ sơ: thêm hồ sơ bằng spec 001, đặt ngày gia nhập là ngày
  buổi sinh hoạt đầu tiên của họ (spec 001 mặc định hôm nay), rồi ghi.
- Không ghi Huynh trưởng.

### Quyền
Như quyền sửa Đoàn sinh ở spec 001.

| Ai | Được làm gì |
|---|---|
| Người quản lý (Thường vụ, Quản trị viên — spec 002) | Xem; ghi, sửa sĩ số của mọi Đoàn |
| Huynh trưởng phụ trách một Đoàn (Đoàn trưởng, Đoàn phó của Đoàn đó, hoặc được giao tạm) | Xem; ghi, sửa sĩ số của Đoàn mình phụ trách |
| Huynh trưởng khác (kể cả Tập sự) | Chỉ xem |

### Dữ liệu
Chỉ lưu: Đoàn, tuần, ngày sinh hoạt, "Đoàn nghỉ" hay không; với mỗi Đoàn sinh trong bản ghi,
một trong ba trạng thái; ai lưu lần cuối và lúc nào. **Không có ô ghi lý do vắng**: lý do thường
là sức khỏe, gia đình — thông tin nhạy cảm của trẻ em mà ứng dụng chưa cần
(`docs/constitution.md` VI).

## User stories
- Là Đoàn trưởng, Đoàn phó (hoặc Huynh trưởng được giao tạm), tôi muốn đánh dấu ai có mặt, ai
  vắng ngay trên điện thoại sau buổi sinh hoạt, để không phải giữ sổ giấy.
- Là Đoàn trưởng, tôi muốn thấy Đoàn sinh nào vắng không phép mấy tuần gần đây, để nhắc nhở và
  liên hệ phụ huynh (`NQ VIII.43.1.a`).
- Là Đoàn trưởng, tôi muốn xem một Đoàn sinh có sinh hoạt liên tục không trước khi đề nghị phát
  nguyện (`NQ IV.20.3`).
- Là Thường vụ (Gia trưởng, Liên Đoàn trưởng, Thư ký…), tôi muốn xem sĩ số tuần của mọi Đoàn
  trên một trang, để biết tình hình sinh hoạt của đơn vị và Đoàn nào chưa ghi.
- Là Huynh trưởng không phụ trách Đoàn, tôi muốn xem sĩ số mà không sửa nhầm được.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được.

Lối vào, tổng quan tuần
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Sĩ số tuần".
- [ ] KHI mở "Sĩ số tuần" vào một ngày Thứ Hai đến Thứ Bảy THÌ trang hiện tuần của Chủ nhật vừa
  qua; mở vào Chủ nhật THÌ hiện tuần có Chủ nhật hôm nay; tiêu đề ghi ngày Chủ nhật của tuần
  (vd. "Chủ nhật 06/12/2026"). Ngày tính theo giờ Việt Nam: 23:30 Chủ nhật giờ Việt Nam vẫn là
  Chủ nhật, kể cả khi máy chủ chạy giờ UTC.
- [ ] KHI xem một tuần THÌ mỗi Đoàn của đơn vị một dòng: "Có mặt X/Y" nếu đã ghi, "Đoàn nghỉ"
  nếu đánh dấu nghỉ, "Chưa ghi" nếu chưa có bản ghi; cuối trang là tổng có mặt / tổng được ghi
  của các Đoàn đã ghi.
- [ ] KHI bấm tuần trước / tuần sau THÌ trang chuyển tuần; ở tuần hiện tại THÌ không có nút
  tuần sau.
- [ ] KHI đơn vị chưa có Đoàn nào THÌ trang nói chưa có Đoàn và chỉ chỗ tạo Đoàn (spec 001),
  không hiện bảng trống.

Ghi sĩ số
- [ ] KHI Huynh trưởng có quyền ghi bấm một Đoàn "Chưa ghi" THÌ thấy danh sách Đoàn sinh đang
  sinh hoạt của Đoàn có ngày gia nhập trống hoặc không sau ngày sinh hoạt, xếp theo
  Đội/Chúng/Đàn rồi "Chưa xếp", mỗi người chưa được đánh dấu, và ngày sinh hoạt là Chủ nhật của
  tuần (hoặc hôm nay, nếu đang ở tuần hiện tại và Chủ nhật chưa tới).
- [ ] KHI Đoàn có Đoàn sinh đang sinh hoạt bị ẩn vì ngày gia nhập sau ngày sinh hoạt, hoặc vì đã
  được ghi ở Đoàn khác cùng tuần THÌ trang ghi số người bị ẩn và lý do, để người ghi biết vì sao
  thiếu tên.
- [ ] KHI người ghi đổi ngày sinh hoạt THÌ danh sách tính lại theo ngày mới.
- [ ] KHI ghi THÌ mỗi Đoàn sinh có ba lựa chọn bấm được "Có mặt", "Vắng có phép", "Vắng không
  phép", mỗi lựa chọn có vùng bấm ít nhất 44×44px; số "Có mặt X/Y" và số người chưa đánh dấu cập
  nhật ngay khi bấm.
- [ ] KHI bấm "Tất cả có mặt" THÌ mọi người chưa đánh dấu thành "Có mặt"; người đã đánh dấu giữ
  nguyên.
- [ ] KHI lưu mà còn người chưa đánh dấu THÌ không lưu, và được báo còn bao nhiêu người chưa đánh
  dấu, các lựa chọn đã bấm vẫn còn.
- [ ] KHI lưu đủ THÌ quay về tổng quan tuần, dòng của Đoàn hiện "Có mặt X/Y" với X là số "Có
  mặt", Y là số Đoàn sinh trong bản ghi.
- [ ] KHI đổi ngày sinh hoạt sang một ngày khác trong cùng tuần THÌ lưu được; sang ngày ngoài
  tuần hoặc sau hôm nay THÌ không lưu và được báo lý do.
- [ ] KHI Đoàn không có Đoàn sinh nào đủ điều kiện THÌ trang ghi nói vậy và chỉ cho đánh dấu
  "Đoàn nghỉ tuần này".
- [ ] KHI đánh dấu "Đoàn nghỉ tuần này" và lưu THÌ dòng của Đoàn hiện "Đoàn nghỉ", không tính
  vào tổng của đơn vị, và các đánh dấu từng người (nếu có) không được lưu.
- [ ] KHI đổi một bản ghi đã lưu có đánh dấu từng người sang "Đoàn nghỉ tuần này" THÌ phải xác
  nhận một lần nữa (các đánh dấu sẽ bị xóa) trước khi lưu.
- [ ] KHI lưu không được vì mất mạng hoặc lỗi máy chủ THÌ các lựa chọn đã bấm vẫn còn trên màn
  hình và có thông báo thử lại.

Sửa, một bản ghi mỗi tuần
- [ ] KHI mở một Đoàn đã ghi tuần đó THÌ thấy các đánh dấu đã lưu, ai lưu lần cuối và lúc nào;
  người có quyền sửa được, lưu là thay bản ghi cũ; một Đoàn không bao giờ có hai bản ghi trong
  một tuần.
- [ ] KHI mở lại bản ghi có Đoàn sinh nay đã chuyển Đoàn, nghỉ hoặc chuyển đi THÌ họ vẫn hiện
  trong bản ghi với đánh dấu cũ; Đoàn sinh nay đủ điều kiện mà chưa có trong bản ghi THÌ hiện ở
  mục "Chưa có trong tuần này", chưa đánh dấu; lưu được mà không cần đánh dấu họ, và ai không
  được đánh dấu thì không vào bản ghi.
- [ ] KHI hai Huynh trưởng cùng mở một Đoàn trong một tuần và người thứ hai lưu sau khi người thứ
  nhất đã lưu THÌ bản ghi của người thứ nhất không bị ghi đè; người thứ hai được báo đã có người
  ghi, các lựa chọn của họ vẫn còn, và họ mở lại để xem bản mới.
- [ ] KHI người có quyền sửa một tuần cũ bất kỳ THÌ sửa được (không giới hạn thời gian).

Lịch sử
- [ ] KHI mở lịch sử sĩ số của một Đoàn (lối vào từ dòng của Đoàn ở tổng quan tuần) THÌ thấy các tuần đã ghi, mới nhất trước,
  mỗi tuần một dòng "Có mặt X/Y" hoặc "Đoàn nghỉ"; hiện 12 tuần một lần, có nút xem thêm.
- [ ] KHI Đoàn chưa có tuần nào được ghi THÌ trang lịch sử nói chưa ghi tuần nào, không hiện
  bảng trống.
- [ ] KHI mở hồ sơ một Đoàn sinh THÌ thấy 12 bản ghi gần nhất có tên họ (ngày sinh hoạt, Đoàn,
  trạng thái), và số buổi Có mặt / Vắng có phép / Vắng không phép trong 12 bản ghi đó; chưa có
  bản ghi nào THÌ ghi "Chưa có sĩ số".

Quyền, cách ly
- [ ] KHI Huynh trưởng không phải người quản lý và không phụ trách Đoàn đó thử ghi, sửa sĩ số của
  Đoàn THÌ bị từ chối, kể cả khi gửi yêu cầu trực tiếp không qua giao diện; giao diện chỉ hiện
  sĩ số, không có nút ghi, sửa; mở một Đoàn "Chưa ghi" thì chỉ thấy "Chưa ghi" tuần này.
- [ ] KHI Huynh trưởng phụ trách Đoàn A mở Đoàn B (không phụ trách) THÌ chỉ xem, không ghi được.
- [ ] KHI Huynh trưởng của đơn vị A thử xem, ghi, sửa sĩ số của Đoàn, Đoàn sinh thuộc đơn vị B
  (sửa đường dẫn, gửi mã trực tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị
  B (theo đơn vị đang mở, spec 002).
- [ ] KHI gửi một bản ghi có Đoàn sinh không thuộc Đoàn hoặc không đủ điều kiện ghi (và không có
  sẵn trong bản ghi cũ) THÌ bị từ chối.

Liên quan đến spec 001
- [ ] KHI xóa hẳn một Đoàn sinh (spec 001) THÌ các đánh dấu của họ cũng bị xóa và sĩ số các tuần
  đó tính lại không có họ; bản ghi không còn ai thì hiện "Có mặt 0/0".
- [ ] KHI xóa một Đoàn có bản ghi sĩ số có đánh dấu từng người THÌ không xóa được và được báo lý
  do (như Đoàn còn Đoàn sinh, spec 001); Đoàn chỉ có bản ghi "Đoàn nghỉ" thì xóa được, các bản
  ghi đó xóa theo; đổi tên thì luôn được và lịch sử hiện tên mới. (Thêm một quy tắc vào spec
  001: khi spec này được duyệt, spec 001 có dòng Sửa đổi.)
- [ ] KHI đơn vị bị xóa thật (spec 005) THÌ mọi bản ghi sĩ số của đơn vị bị xóa theo; trong 7
  ngày chờ xóa THÌ không ai ghi, sửa sĩ số được (như mọi dữ liệu khác của đơn vị đang chờ xóa).
- [ ] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Sĩ số tuần":
  mỗi Đoàn sinh trong mỗi bản ghi một dòng (Mã bản ghi, Đoàn, ngày sinh hoạt, Mã Đoàn sinh, họ
  tên, trạng thái), và mỗi bản ghi "Đoàn nghỉ" một dòng không có Đoàn sinh. (Sửa spec 006, vốn
  có đúng ba sheet; xem "Câu hỏi mở" 13.)
- [ ] KHI chuyển Đoàn một Đoàn sinh (spec 001) THÌ các bản ghi cũ không đổi; tuần sau họ được ghi
  ở Đoàn mới.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng
  được trên điện thoại (màn hình rộng 360px) và trên máy tính (tới 1920px), không cuộn ngang; mọi
  nút, liên kết bấm được có vùng bấm ít nhất 44×44px.
- [ ] Trên điện thoại, một Đoàn 40 Đoàn sinh ghi được mà không cần mở trang khác cho từng người:
  mỗi người một dòng với tên và ba lựa chọn.

## Ngoài phạm vi
- Ghi sĩ số Huynh trưởng.
- Nhiều buổi sinh hoạt trong một tuần (ngày lễ, Sóc Vọng, vía Phật, vía Bồ tát, kỷ niệm Chu niên —
  `NQ III.17.4.b`), sinh hoạt liên Gia đình, trại.
- Ghi lý do vắng, ghi chú tự do (`docs/constitution.md` VI).
- Đi trễ, về sớm.
- Nhắc tự động: báo Đoàn chưa ghi, cảnh báo Đoàn sinh vắng không phép nhiều tuần liền, gửi tin
  cho phụ huynh.
- Tổng hợp theo tháng, quý, 6 tháng, năm; biểu đồ; in; báo cáo lên Phân ban. Sĩ số chỉ ra file
  qua tệp xuất toàn bộ dữ liệu đơn vị (spec 006).
- Tự đề xuất phát nguyện dựa trên sĩ số (`NQ IV.20.3` chỉ nói "liên tục", chưa có quy tắc số).
- Ghi khi không có mạng (lưu trên máy rồi gửi sau).
- Đoàn sinh tự điểm danh, mã QR.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Mỗi câu ghi điều spec đang giả định và đề xuất của Claude.

1. **Ghi từng Đoàn sinh hay chỉ con số?** "Sĩ số" có thể chỉ là con số. Giả định (đề xuất): ghi
   từng người, ứng dụng tự đếm — vì Đoàn trưởng cần biết ai vắng (`NQ VIII.43.1.a`, `NQ IV.20.3`)
   và "Tất cả có mặt" giữ việc ghi nhanh. Phương án khác: chỉ nhập "có mặt X / tổng Y" cho mỗi
   Đoàn — nhanh hơn, ít dữ liệu trẻ em hơn, nhưng không biết ai vắng.
2. **Ba trạng thái** Có mặt / Vắng có phép / Vắng không phép là giả định (theo "nghỉ không có lý
   do", `NQ VIII.43.1.a`). Đơn vị có dùng thêm "Đi trễ" không? Đề xuất: chưa.
3. **Một bản ghi mỗi tuần**, ngày mặc định Chủ nhật, đổi được trong tuần. Các buổi ngày lễ, Sóc
   Vọng không ghi riêng. Có đơn vị nào sinh hoạt nhiều buổi một tuần mà cần ghi từng buổi không?
4. **Ai ghi, ai xem:** người quản lý và Huynh trưởng phụ trách Đoàn ghi (như quyền sửa Đoàn sinh,
   spec 001). Mọi Huynh trưởng, kể cả Tập sự, xem được cả "Vắng không phép" của từng Đoàn sinh
   — dấu hiệu dẫn tới nhắc nhở theo `NQ VIII.43.1.a`. Spec 001 cho mọi Huynh trưởng xem hồ sơ
   (PO), nên spec này làm theo; nhưng `docs/constitution.md` VI nói giới hạn theo vai trò. Phương
   án khác: Huynh trưởng khác chỉ thấy con số của Đoàn, không thấy từng người. Đề xuất: giữ như
   spec 001, PO xác nhận.
5. **Sửa tuần cũ không giới hạn thời gian**, chỉ ghi ai lưu lần cuối và lúc nào (không lưu lịch
   sử từng lần sửa). Có cần khóa sau một thời gian không? Đề xuất: không.
6. **Hiện trạng ở các đơn vị** (sổ giấy, Zalo, Google Sheets…) là giả định. Có cần nhập sĩ số cũ
   từ file không? Đề xuất: không.
7. **Giữ dữ liệu bao lâu:** giả định giữ đến khi Đoàn sinh bị xóa hẳn (spec 001). Có muốn tự xóa
   sau vài năm không (`docs/constitution.md` VI)?
8. **12 tuần** trên hồ sơ Đoàn sinh và mỗi trang lịch sử là con số Claude chọn (khoảng 3 tháng,
   gần với `NQ IV.20.3`). PO muốn số khác?
9. **Xóa Đoàn có sĩ số từng người bị chặn** (bản ghi chỉ "Đoàn nghỉ" thì không chặn) — thêm một
   quy tắc vào hành vi xóa Đoàn của spec 001. Đồng ý không, hay muốn xóa Đoàn thì xóa luôn sĩ số?
10. **Ghi muộn tuần cũ:** ứng dụng không lưu lịch sử Đoàn của Đoàn sinh, nên tuần cũ chỉ ghi
    được người hiện đang ở Đoàn và đang sinh hoạt. Đề xuất: chấp nhận, khuyên ghi trong tuần;
    phương án khác (lưu lịch sử chuyển Đoàn, nghỉ) tốn công hơn nhiều.
11. **"Đoàn nghỉ tuần này"** là giả định: Nội quy coi Chủ nhật và ngày lễ là ngày sinh hoạt thường
    lệ (`NQ III.17.4.b`), không nói khi nào Đoàn nghỉ. Các đơn vị có tuần nào không sinh hoạt
    không, và có cần ghi lại không?
12. **Thứ tự:** spec 004, 005, 006 đã xong hoặc đã duyệt; spec này giả định issue #54 là việc tiếp
    theo. PO xác nhận?
13. **Sĩ số trong tệp xuất (spec 006):** spec 006 xuất "toàn bộ dữ liệu" nhưng có đúng ba sheet.
    Đề xuất: thêm sheet "Sĩ số tuần" (mỗi dòng một Đoàn sinh trong một bản ghi), sửa spec 006 khi
    spec này được duyệt. Phương án khác: không xuất sĩ số.
