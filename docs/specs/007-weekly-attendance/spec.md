# Spec 007: Weekly attendance (Sĩ số và điểm danh hằng tuần)

Trạng thái: Approved
Phê duyệt: khi PO merge https://github.com/ducchetrongminh/aolam/pull/64 (PO trả lời mọi câu hỏi mở 10/12/2026)
Liên quan: issue #54 ("ghi nhận sĩ số tuần", PO); spec 001 (Đoàn sinh, Đoàn, Đội/Chúng/Đàn,
quyền phụ trách Đoàn; "Điểm danh" ở mục Ngoài phạm vi); spec 002 (người quản lý, Thường vụ,
phụ trách Đoàn); spec 005 (xóa đơn vị); spec 006 (xuất dữ liệu đơn vị); ADR 0006 (cách ly dữ
liệu giữa các đơn vị); quy trình [weekly-attendance.md](../../domain/processes/weekly-attendance.md);
`NQ III.16.4.g`, `NQ III.17.4.b`, `NQ IV.20.3`, `NQ VIII.43.1.a`; `docs/constitution.md` VI.
Phụ thuộc: spec 001, 002, 005, 006 (đã Implemented hoặc Approved).
Sửa đổi: 10/12/2026 (PO, xem mock-up phần 1) — không đổi ngày sinh hoạt từng tuần, ngày là ngày
sinh hoạt hằng tuần của đơn vị; sĩ số gia đình nhập riêng Đoàn sinh cũ, Đoàn sinh mới, Huynh
trưởng (bỏ luật "mới không lớn hơn hiện diện"); trang xem tách khỏi trang ghi; lịch sử gọi là
"Lịch sử sinh hoạt". Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/80.
Sửa đổi: 11/12/2026 (PO, xem mock-up phần 2) — điểm danh dùng một nút xoay vòng mỗi người thay vì ba
lựa chọn (không còn yêu cầu dùng được khi tắt script); chỉ hiện số "Có mặt X/Y", bỏ số người chưa
đánh dấu; mục "Chưa có trong tuần này" đổi tên "Mới thêm, chưa điểm danh". Phê duyệt sửa đổi: khi PO
merge PR của phần 2.

Ghi chú: PO trả lời câu hỏi mở 10/12/2026 và tách tính năng thành hai phần (PO): **Sĩ số gia
đình** (con số, Huynh trưởng trực ghi cho cả đơn vị) và **Điểm danh Đoàn** (từng người, Đoàn tự
ghi). Hai phần dùng chung tuần và ngày sinh hoạt; build phần 1 trước, phần 2 sau (PO). **Cả hai
đều không bắt buộc** (PO): Đoàn không điểm danh thì Huynh trưởng trực chỉ cần điền con số của
Đoàn vào sĩ số gia đình; đơn vị không ghi sĩ số gia đình cũng được.

## Tại sao
Gia đình Phật tử sinh hoạt thường lệ hằng tuần (`NQ III.17.4.b`); Đoàn trưởng, Đoàn phó điều
khiển sinh hoạt Đoàn hằng tuần (`NQ III.16.4.g`).
- Mỗi buổi, Huynh trưởng trực ghi sĩ số cả gia đình: mỗi Đoàn bao nhiêu Đoàn sinh, Huynh trưởng
  hiện diện, bao nhiêu Đoàn sinh mới, Ban Thường vụ có mấy người. Hiện ghi sổ hoặc nhắn tin, khó
  xem lại, khó cộng.
- Đoàn trưởng nhắc nhở và liên hệ phụ huynh khi Đoàn sinh sinh hoạt không liên tục, nghỉ không
  có lý do (`NQ VIII.43.1.a`); muốn vậy phải biết ai vắng, có phép hay không.
- Đoàn sinh được phát nguyện sau 3 tháng sinh hoạt, tu học liên tục (`NQ IV.20.3`); điểm danh
  từng tuần cho thấy ai sinh hoạt liên tục.

## Cái gì

### Ngày sinh hoạt của đơn vị, tuần
- Người quản lý đặt **ngày sinh hoạt hằng tuần** của đơn vị (Thứ Hai … Chủ nhật) trong cài đặt
  đơn vị; mặc định **Chủ nhật** (`NQ III.17.4.b`). Có gia đình sinh hoạt Thứ Bảy (PO).
- "Hôm nay", ngày và thứ luôn tính theo giờ Việt Nam (UTC+7), dù người dùng hay máy chủ ở đâu.
- Một tuần tính từ Thứ Hai đến Chủ nhật. **Tuần hiện tại** là tuần có hôm nay. Mỗi tuần **một
  buổi sinh hoạt** (PO): mỗi Đoàn nhiều nhất một dòng sĩ số gia đình và một bản ghi điểm danh mỗi
  tuần. Các buổi ngày lễ, Sóc Vọng không ghi riêng.
- **Ngày sinh hoạt** của một tuần là ngày sinh hoạt hằng tuần của đơn vị trong tuần đó; không
  đổi, không chọn ngày khác (PO, sửa đổi 10/12/2026). Ngày được lưu cùng số liệu tuần.
- Tuần mở mặc định: tuần của ngày sinh hoạt hằng tuần gần nhất, tính cả hôm nay (đơn vị sinh hoạt
  Chủ nhật: Chủ nhật mở tuần hiện tại, Thứ Hai đến Thứ Bảy mở tuần trước). Người dùng chuyển sang
  tuần trước, tuần sau, không quá tuần mặc định (ngày sinh hoạt không bao giờ sau hôm nay).
- Tuần đơn vị nghỉ thì không ai ghi; không có tính năng "nghỉ" (PO). Tuần không có số liệu hiện
  "Chưa ghi".
- Ngày viết như spec 001 (`dd/mm/yyyy`), có thêm thứ, vd. "Chủ nhật 06/12/2026".

### Phần 1: Sĩ số gia đình
Huynh trưởng trực ghi cho cả đơn vị một **bảng sĩ số tuần**: mỗi Đoàn một dòng con số, cộng một
dòng cho Ban Thường vụ. Không ghi tên ai. Trang xem tuần chỉ hiện số; nút "Ghi sĩ số" (hoặc "Sửa
sĩ số") mở trang ghi riêng (PO, mock-up).

| Ô | Ý nghĩa |
|---|---|
| Sĩ số | Số Đoàn sinh của Đoàn. Điền sẵn số Đoàn sinh đang sinh hoạt của Đoàn trong ứng dụng (spec 001); người ghi sửa được |
| Đoàn sinh cũ hiện diện | Số Đoàn sinh có mặt, **không** kể Đoàn sinh mới (PO, sửa đổi 10/12/2026) |
| Đoàn sinh mới hiện diện (PO) | Số người lần đầu đến sinh hoạt |
| Huynh trưởng hiện diện | Số Huynh trưởng có mặt ở Đoàn, không tính người đã đếm ở Ban Thường vụ |
| Sĩ số Ban Thường vụ (một dòng cho cả đơn vị; BTV = Ban Thường vụ, PO) | Số Thường vụ (Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ — `NQ III.15.4.c`) của đơn vị. Điền sẵn số Huynh trưởng đang sinh hoạt giữ chức vụ Thường vụ trong ứng dụng (spec 002), mỗi người đếm một lần (PO); người ghi sửa được |
| Ban Thường vụ hiện diện | Số Thường vụ có mặt |

- Người ghi nhập từng thành phần; ứng dụng cộng (PO). **Hiện diện của Đoàn** = Đoàn sinh cũ +
  Đoàn sinh mới + Huynh trưởng. **Đoàn sinh hiện diện** = cũ + mới. **Hiện diện toàn gia đình** =
  tổng hiện diện các Đoàn + Ban Thường vụ hiện diện. Trang xem hiện hiện diện toàn gia đình, kèm
  Đoàn sinh hiện diện / tổng sĩ số, Huynh trưởng, Ban Thường vụ hiện diện / sĩ số.
- Sĩ số chỉ đếm Đoàn sinh, không tính Huynh trưởng (PO).
- Nếu Đoàn đã có điểm danh tuần đó (phần 2), các ô của Đoàn điền sẵn từ điểm danh (số Đoàn sinh
  "Có mặt" vào Đoàn sinh cũ, Huynh trưởng hiện diện); người ghi sửa được, vd. chuyển người mới
  sang ô Đoàn sinh mới, bớt Thường vụ đã đếm ở ô Ban Thường vụ. Đoàn không điểm danh thì người ghi
  tự điền.
- Đoàn không có ai đến thì ghi 0. Đoàn để trống cả ba ô hiện diện thì "Chưa ghi" và không cộng;
  ô trống trong một Đoàn đã ghi tính là 0.
- Ai ghi: mọi Huynh trưởng của đơn vị, kể cả Tập sự (ứng dụng không biết ai trực tuần nào; PO).

### Phần 2: Điểm danh Đoàn
Huynh trưởng phụ trách Đoàn (hoặc người quản lý) mở **Điểm danh** của Đoàn và đánh dấu từng Đoàn
sinh và từng Huynh trưởng của Đoàn: **Có mặt**, **Vắng có phép** hoặc **Vắng không phép** (PO).
Ứng dụng đếm, vd. "Đoàn sinh có mặt 18/24, Huynh trưởng có mặt 3/4".

**Ai có trong bản ghi**
- Đoàn sinh **đủ điều kiện**: đang sinh hoạt trong Đoàn, có ngày gia nhập trống hoặc không sau
  ngày sinh hoạt, và chưa có trong bản điểm danh của Đoàn khác cùng tuần. Xếp theo Đội/Chúng/Đàn
  (như spec 001), cuối cùng là "Chưa xếp".
- Huynh trưởng của Đoàn (PO): Huynh trưởng đang sinh hoạt **phụ trách** Đoàn (spec 002: Đoàn
  trưởng, Đoàn phó, được giao tạm), và chưa có trong bản điểm danh của Đoàn khác cùng tuần.
- Không điểm danh Ban Thường vụ từng người (PO): Ban Thường vụ chỉ được đếm ở ô Ban Thường vụ
  hiện diện của sĩ số gia đình. Thường vụ đồng thời phụ trách Đoàn thì có trong điểm danh Đoàn
  đó như mọi Huynh trưởng phụ trách.
- Ứng dụng chỉ biết Đoàn và trạng thái **hiện tại**; ghi muộn một tuần cũ thì người đã chuyển
  Đoàn, nghỉ, chuyển đi sau tuần đó không ghi được nữa (PO chấp nhận). Nên ghi ngay trong tuần.
- Bản ghi giữ danh sách người lúc lưu: người sau đó chuyển Đoàn, nghỉ, chuyển đi vẫn nằm trong
  bản ghi cũ. Mở lại để sửa thì người nay đủ điều kiện mà chưa có trong bản ghi hiện ở mục riêng
  "Mới thêm, chưa điểm danh", đánh dấu hay không tùy người ghi.
- Đoàn sinh đến lần đầu mà chưa có hồ sơ: thêm hồ sơ bằng spec 001 (ngày gia nhập là ngày buổi
  đầu tiên), rồi điểm danh.

**Dữ liệu**: Đoàn, tuần, ngày sinh hoạt; mỗi người trong bản ghi một trong ba trạng thái; ai lưu
lần cuối, lúc nào. **Không có ô ghi lý do vắng**: thường là sức khỏe, gia đình — thông tin nhạy
cảm của trẻ em mà ứng dụng chưa cần (`docs/constitution.md` VI). Giữ đến khi người, Đoàn hoặc đơn
vị bị xóa (PO).

### Quyền

| Ai | Sĩ số gia đình | Điểm danh Đoàn |
|---|---|---|
| Người quản lý (Ban Thường vụ, và Quản trị viên vốn có mọi quyền Thường vụ — spec 002) | Xem, ghi, sửa | Xem; ghi, sửa mọi Đoàn (PO) |
| Huynh trưởng phụ trách một Đoàn | Xem, ghi, sửa | Xem; ghi, sửa Đoàn mình phụ trách (PO) |
| Huynh trưởng khác (kể cả Tập sự) | Xem, ghi, sửa | Chỉ xem (cả từng người, PO) |

Sửa tuần cũ không giới hạn thời gian, không khóa (PO); chỉ ghi ai lưu lần cuối và lúc nào.

## User stories
- Là Huynh trưởng trực, tôi muốn ghi sĩ số các Đoàn và Ban Thường vụ trên điện thoại sau buổi
  sinh hoạt, để ứng dụng cộng ra hiện diện toàn gia đình.
- Là Thường vụ (Gia trưởng, Liên Đoàn trưởng, Thư ký…), tôi muốn xem sĩ số gia đình từng tuần,
  để biết tình hình sinh hoạt của đơn vị.
- Là Đoàn trưởng, Đoàn phó (hoặc Huynh trưởng được giao tạm), tôi muốn điểm danh từng Đoàn sinh
  và Huynh trưởng của Đoàn trên điện thoại, để không phải giữ sổ giấy.
- Là Đoàn trưởng, tôi muốn thấy Đoàn sinh nào vắng không phép mấy tuần gần đây, để nhắc nhở và
  liên hệ phụ huynh (`NQ VIII.43.1.a`), và ai sinh hoạt liên tục trước khi đề nghị phát nguyện
  (`NQ IV.20.3`).
- Là người quản lý, tôi muốn đặt ngày sinh hoạt hằng tuần của đơn vị, vì gia đình tôi sinh hoạt
  Thứ Bảy.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được.

Ngày sinh hoạt của đơn vị, tuần
- [ ] KHI người quản lý mở cài đặt đơn vị THÌ chọn được ngày sinh hoạt hằng tuần (Thứ Hai … Chủ
  nhật), mặc định Chủ nhật; Huynh trưởng khác không đổi được, kể cả khi gửi yêu cầu trực tiếp.
- [ ] KHI đơn vị sinh hoạt Chủ nhật VÀ mở sĩ số hoặc điểm danh vào Thứ Hai đến Thứ Bảy THÌ trang
  hiện tuần của Chủ nhật vừa qua; mở vào Chủ nhật THÌ hiện tuần hiện tại. Đơn vị sinh hoạt Thứ
  Bảy VÀ mở vào Thứ Bảy hoặc Chủ nhật THÌ hiện tuần hiện tại; Thứ Hai đến Thứ Sáu THÌ tuần trước.
  Tiêu đề ghi ngày sinh hoạt, vd. "Thứ Bảy 05/12/2026".
- [ ] KHI 23:30 Chủ nhật giờ Việt Nam THÌ vẫn là Chủ nhật, kể cả khi máy chủ chạy giờ UTC.
- [ ] KHI bấm tuần trước / tuần sau THÌ trang chuyển tuần; ở tuần mở mặc định THÌ không có nút
  tuần sau, gửi thẳng một tuần sau đó cũng không ghi được.
- [ ] KHI đổi ngày sinh hoạt hằng tuần của đơn vị THÌ các tuần đã ghi giữ nguyên ngày đã lưu.

Sĩ số gia đình
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Sĩ số".
- [ ] KHI mở sĩ số một tuần chưa ghi THÌ trang nói tuần chưa ghi và có nút "Ghi sĩ số"; trang ghi
  có mỗi Đoàn của đơn vị ba ô hiện diện (Đoàn sinh cũ, Đoàn sinh mới, Huynh trưởng) và Sĩ số Đoàn
  sinh (điền sẵn số Đoàn sinh đang sinh hoạt của Đoàn, sửa được), và Ban Thường vụ với ô có mặt và
  Sĩ số (điền sẵn số Huynh trưởng đang sinh hoạt giữ chức vụ Thường vụ, một người giữ hai chức vụ
  đếm một lần) (PO).
- [ ] KHI Sĩ số điền sẵn THÌ tính theo số liệu lúc mở trang; đã lưu thì giữ số đã lưu, không tự
  đổi khi sau này thêm, bớt Đoàn sinh hoặc đổi chức vụ.
- [ ] KHI Đoàn đã có điểm danh tuần đó THÌ ô Đoàn sinh cũ và Huynh trưởng hiện diện của Đoàn điền sẵn số "Có mặt" từ điểm danh; sửa được. Đoàn không điểm danh THÌ
  các ô trống (trừ Sĩ số), người ghi tự điền.
- [ ] KHI một Đoàn không bao giờ điểm danh THÌ sĩ số gia đình của Đoàn vẫn ghi, xem, cộng bình
  thường; không có cảnh báo thiếu điểm danh.
- [ ] KHI nhập số THÌ mỗi ô chỉ nhận số nguyên từ 0; sai THÌ không lưu, báo ô nào sai, số đã
  nhập vẫn còn.
- [ ] KHI lưu THÌ trang xem hiện hiện diện toàn gia đình = tổng (Đoàn sinh cũ + Đoàn sinh mới +
  Huynh trưởng) các Đoàn + Ban Thường vụ hiện diện, kèm Đoàn sinh hiện diện / tổng sĩ số; mỗi
  Đoàn hiện hiện diện của Đoàn; Đoàn để trống hiện "Chưa ghi" và không cộng.
- [ ] KHI mở một tuần đã ghi THÌ thấy số đã lưu, ai lưu lần cuối và lúc nào; sửa, lưu là thay số
  cũ; mỗi tuần chỉ một bảng sĩ số gia đình.
- [ ] KHI mở "Lịch sử sinh hoạt" THÌ thấy các tuần đã ghi, mới nhất trước, mỗi tuần một dòng
  (ngày sinh hoạt, hiện diện toàn gia đình, Đoàn sinh hiện diện / sĩ số, Huynh trưởng, Ban Thường
  vụ); 12 tuần một trang, có nút xem thêm; chưa ghi tuần nào THÌ nói vậy, không hiện bảng trống.
- [ ] KHI đơn vị chưa có Đoàn nào THÌ trang nói chưa có Đoàn và chỉ chỗ tạo Đoàn (spec 001); vẫn
  ghi được dòng Ban Thường vụ.

Điểm danh Đoàn
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Điểm danh"; trang hiện mỗi Đoàn một
  dòng: "Đoàn sinh có mặt X/Y, Huynh trưởng có mặt A/B" nếu đã điểm danh, "Chưa điểm danh" nếu
  chưa.
- [ ] KHI người có quyền mở điểm danh một Đoàn chưa điểm danh THÌ thấy Đoàn sinh đủ điều kiện
  (xếp theo Đội/Chúng/Đàn rồi "Chưa xếp") và Huynh trưởng phụ trách Đoàn, mỗi người chưa đánh
  dấu; Thường vụ không phụ trách Đoàn không có trong danh sách.
- [ ] KHI có Đoàn sinh, Huynh trưởng bị ẩn vì ngày gia nhập sau ngày sinh hoạt, hoặc vì đã có
  trong điểm danh của Đoàn khác cùng tuần THÌ trang ghi số người bị ẩn và lý do.
- [ ] KHI điểm danh THÌ mỗi người một dòng với một nút trạng thái, mới mở là "Chưa chọn"; chạm dòng
  đổi vòng "Có mặt" → "Vắng có phép" → "Vắng không phép" → "Có mặt"; dòng cao ít nhất 44px; số có mặt
  (X/Y) cập nhật ngay.
- [ ] KHI bấm "Tất cả có mặt" THÌ mọi người chưa đánh dấu thành "Có mặt"; người đã đánh dấu giữ
  nguyên.
- [ ] KHI lưu mà còn Đoàn sinh hoặc Huynh trưởng phụ trách chưa đánh dấu THÌ không lưu, báo còn bao nhiêu người, các lựa chọn đã
  bấm vẫn còn.
- [ ] KHI lưu đủ THÌ quay về trang điểm danh của tuần, dòng của Đoàn hiện số có mặt.
- [ ] KHI Đoàn không có ai đủ điều kiện THÌ trang nói vậy, không có nút lưu.
- [ ] KHI lưu không được vì mất mạng hoặc lỗi máy chủ THÌ các lựa chọn vẫn còn và có thông báo thử
  lại.
- [ ] KHI mở một Đoàn đã điểm danh tuần đó THÌ thấy đánh dấu đã lưu, ai lưu lần cuối và lúc nào;
  người có quyền sửa được, lưu là thay bản cũ; một Đoàn không bao giờ có hai bản điểm danh trong
  một tuần.
- [ ] KHI mở lại bản điểm danh có người nay đã chuyển Đoàn, nghỉ hoặc chuyển đi THÌ họ vẫn hiện
  với đánh dấu cũ; người nay đủ điều kiện mà chưa có trong bản ghi THÌ hiện ở mục "Chưa có trong
  tuần này", lưu được mà không cần đánh dấu họ.
- [ ] KHI hai người cùng mở điểm danh một Đoàn trong một tuần và người thứ hai lưu sau người thứ
  nhất THÌ bản của người thứ nhất không bị ghi đè; người thứ hai được báo đã có người ghi, lựa
  chọn của họ vẫn còn, và họ mở lại để xem bản mới. (Như vậy với sĩ số gia đình.)
- [ ] KHI người có quyền sửa một tuần cũ bất kỳ THÌ sửa được (không giới hạn thời gian).
- [ ] KHI mở lịch sử điểm danh của một Đoàn THÌ thấy các tuần đã điểm danh, mới nhất trước, mỗi
  tuần một dòng số có mặt; 12 tuần một trang, có nút xem thêm; chưa có THÌ nói vậy.
- [ ] KHI mở hồ sơ một Đoàn sinh THÌ thấy 12 bản điểm danh gần nhất có tên họ (ngày sinh hoạt,
  Đoàn, trạng thái) và số buổi Có mặt / Vắng có phép / Vắng không phép trong 12 bản đó (khoảng 3
  tháng, như `NQ IV.20.3`); chưa có THÌ ghi "Chưa có điểm danh".

Quyền, cách ly
- [ ] KHI Huynh trưởng không phải người quản lý và không phụ trách Đoàn thử ghi, sửa điểm danh của
  Đoàn THÌ bị từ chối, kể cả khi gửi yêu cầu trực tiếp; giao diện chỉ hiện điểm danh (cả từng
  người), không có nút ghi, sửa.
- [ ] KHI Huynh trưởng (kể cả Tập sự) của đơn vị ghi, sửa sĩ số gia đình THÌ được.
- [ ] KHI Huynh trưởng của đơn vị A thử xem, ghi, sửa sĩ số, điểm danh của đơn vị B (sửa đường
  dẫn, gửi mã trực tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị B (theo đơn
  vị đang mở, spec 002).
- [ ] KHI gửi bản điểm danh có người không thuộc Đoàn hoặc không đủ điều kiện (và không có sẵn
  trong bản cũ) THÌ bị từ chối.

Liên quan đến spec 001, 002, 005, 006
- [ ] KHI xóa hẳn một Đoàn sinh (spec 001) hoặc Huynh trưởng (spec 002) THÌ đánh dấu điểm danh
  của họ bị xóa và số có mặt các tuần đó tính lại không có họ; sĩ số gia đình (chỉ là con số)
  không đổi.
- [ ] KHI xóa một Đoàn (spec 001) THÌ điểm danh và dòng sĩ số gia đình của Đoàn bị xóa theo (PO);
  hiện diện toàn gia đình các tuần đó tính lại; đổi tên Đoàn thì lịch sử hiện tên mới.
- [ ] KHI chuyển Đoàn một Đoàn sinh (spec 001) THÌ bản điểm danh cũ không đổi; tuần sau họ được
  điểm danh ở Đoàn mới.
- [ ] KHI đơn vị bị xóa thật (spec 005) THÌ mọi sĩ số, điểm danh của đơn vị bị xóa theo; trong 7
  ngày chờ xóa THÌ không ai ghi, sửa được.
- [ ] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Sĩ số"
  (mỗi tuần mỗi Đoàn một dòng, cộng dòng Ban Thường vụ) và sheet "Điểm danh" (mỗi người trong mỗi
  bản điểm danh một dòng: ngày sinh hoạt, Đoàn, Mã, họ tên, Đoàn sinh hay Huynh trưởng, trạng
  thái) (PO). Spec 006, vốn có đúng ba sheet, thêm dòng Sửa đổi khi phần đó được build.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng
  được trên điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; mọi nút, liên kết bấm
  được có vùng bấm ít nhất 44×44px.
- [ ] Trên điện thoại, một Đoàn 40 người điểm danh được trên một trang: mỗi người một dòng với tên
  và ba lựa chọn; bảng sĩ số gia đình 8 Đoàn nhập được trên một trang, ô số mở bàn phím số.

## Ngoài phạm vi
- Nhiều buổi trong một tuần (ngày lễ, Sóc Vọng, vía Phật, vía Bồ tát, kỷ niệm Chu niên —
  `NQ III.17.4.b`), sinh hoạt liên Gia đình, trại.
- Đánh dấu "đơn vị nghỉ", "Đoàn nghỉ" (PO: tuần nghỉ thì không ghi).
- Ghi ai là Huynh trưởng trực tuần nào, lịch trực.
- Điểm danh Ban Thường vụ từng người; lịch sử điểm danh trên trang Huynh trưởng.
- Ghi lý do vắng, ghi chú tự do (`docs/constitution.md` VI); đi trễ, về sớm.
- Nhắc tự động: báo Đoàn chưa ghi, cảnh báo vắng không phép nhiều tuần, gửi tin cho phụ huynh.
- Tổng hợp theo tháng, quý, năm; biểu đồ; in; báo cáo lên Phân ban. Sĩ số chỉ ra file qua tệp
  xuất dữ liệu đơn vị (spec 006).
- Tự đề xuất phát nguyện dựa trên điểm danh (`NQ IV.20.3` chỉ nói "liên tục").
- Nhập sĩ số cũ từ file (PO); tự xóa sau một thời gian (PO: giữ đến khi bị xóa).
- Ghi khi không có mạng; Đoàn sinh tự điểm danh, mã QR.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Không còn. PO trả lời ngày 10/12/2026: tách hai phần (sĩ số gia đình, điểm danh Đoàn), cả hai không
bắt buộc, Đoàn không điểm danh thì Huynh trưởng trực điền con số; ba trạng thái; một buổi mỗi
tuần, đơn vị đặt ngày sinh hoạt (sửa đổi 10/12/2026: không đổi ngày từng tuần); mọi Huynh trưởng xem điểm danh từng
người và ghi được sĩ số gia đình; không khóa tuần cũ; không nhập file; giữ đến khi bị xóa; 12 tuần
ổn; xóa Đoàn thì xóa luôn sĩ số; chấp nhận giới hạn ghi muộn; không có tính năng nghỉ; gọi
"Đoàn sinh mới"; BTV là Ban Thường vụ; điểm danh gồm Đoàn sinh và Huynh trưởng phụ trách Đoàn;
Ban Thường vụ hoặc Huynh trưởng phụ trách Đoàn điểm danh cho Đoàn, điểm danh Đoàn không gồm
Ban Thường vụ (Ban Thường vụ đếm ở sĩ số gia đình); xuất thêm hai sheet;
build phần 1 trước, phần 2 sau; issue #54 là việc tiếp theo.
