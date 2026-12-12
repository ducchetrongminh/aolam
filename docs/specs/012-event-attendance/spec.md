# Spec 012: Event attendance (Hoạt động và điểm danh hoạt động)

Trạng thái: Approved
Phê duyệt: khi PO merge PR của spec này (PO trả lời mọi câu hỏi mở 12/12/2026)
Liên quan: spec 007 (điểm danh hằng tuần; mục Ngoài phạm vi ghi "ngày lễ, Sóc Vọng, vía Phật, vía
Bồ tát, Chu niên, trại" cho spec này); spec 001 (Đoàn sinh, Đoàn); spec 002 (Huynh trưởng); spec 005
(xóa đơn vị); spec 006 (xuất dữ liệu đơn vị); spec 009 (trại huấn luyện ghi trên hồ sơ cá nhân);
ADR 0006 (cách ly dữ liệu giữa các đơn vị); `NQ III.17.4.b`; `docs/constitution.md` VI.
Ghi chú: hai ý tưởng đi kèm (danh sách ngày lễ của GĐPT; lịch âm) **không nằm trong spec này**, làm
spec riêng, issue https://github.com/ducchetrongminh/aolam/issues/95 (lịch âm) và https://github.com/ducchetrongminh/aolam/issues/96 (ngày lễ GĐPT).
Ghi chú: tên tính năng trong mã (English) là `event`; trên giao diện và trong tài liệu gọi là "hoạt động" (PO).

## Tại sao
Ngoài sinh hoạt hằng tuần (spec 007), đơn vị và Ban Hướng Dẫn (BHD) tổ chức nhiều đợt khác: trại,
khóa tu, lễ Phật đản, vía Phật, vía Bồ tát, Chu niên… (`NQ III.17.4.b`). Những đợt này không ghi
được trong điểm danh hằng tuần (mỗi tuần một buổi, vào ngày sinh hoạt cố định). Hiện không có chỗ
nào ghi: đợt đó diễn ra khi nào, ai tham dự. Hậu quả: khó trả lời "Đoàn sinh này đã đi những trại nào
của đơn vị", "Lễ Phật đản năm ngoái có bao nhiêu người", "ai thường xuyên tham gia hoạt động".

## Cái gì
Người dùng ghi lại **hoạt động** của đơn vị và đánh dấu ai tham dự; xem lại lịch sử theo hoạt động, và
theo từng người.

### Hoạt động
Một hoạt động gồm:

| Ô | Ý nghĩa |
|---|---|
| Tên | Bắt buộc, vd. "Trại hè Lộc Uyển 2026", "Lễ Phật đản" |
| Loại | Chọn một: **Trại**, **Lễ**, **Khóa tu**, **Khác** |
| Ngày bắt đầu, ngày kết thúc | Ngày dương lịch `dd/mm/yyyy`. Hoạt động một ngày thì ngày kết thúc bỏ trống hoặc bằng ngày bắt đầu. Ngày kết thúc không trước ngày bắt đầu |
| Địa điểm | Không bắt buộc |
| Ghi chú | Không bắt buộc, chữ tự do (không ghi thông tin nhạy cảm của người) |

- Ngày tính theo giờ Việt Nam. Không có giờ trong ngày.
- Hoạt động không gắn với tuần, không bị giới hạn một hoạt động mỗi tuần: một ngày có thể có nhiều
  hoạt động; hoạt động cùng ngày sinh hoạt hằng tuần vẫn được ghi, điểm danh tuần (spec 007) không đổi.
- Ghi hoạt động **không bắt buộc** gắn với ngày lễ nào; lễ âm lịch ghi bằng ngày dương của năm đó. Ứng
  dụng không biết ngày lễ (xem Ngoài phạm vi).
- Sửa, xóa được hoạt động. Xóa hoạt động xóa luôn danh sách người tham dự, hỏi xác nhận trước.

### Điểm danh hoạt động
- Mở hoạt động, đánh dấu từng người **Có tham dự**. Người không đánh dấu là không tham dự; **không có**
  "vắng có phép", "vắng không phép" như tuần (hoạt động không bắt buộc ; PO xác nhận).
- **Điểm danh cho cả hoạt động, không từng ngày** của hoạt động nhiều ngày.
- Danh sách để đánh dấu: mọi Đoàn sinh và mọi Huynh trưởng **đang sinh hoạt** của đơn vị, xếp theo
  Đoàn rồi Đội/Chúng/Đàn (như spec 001), Huynh trưởng ở mục riêng. Có ô tìm theo tên, ô lọc theo Đoàn;
  ô chọn cả Đoàn và cả Đội/Chúng/Đàn (ô tick cha; bỏ bớt một người thì ô cha hiện trạng thái "một phần", PO 12/12/2026).
- Người đã nghỉ, chuyển đi mà từng được đánh dấu thì vẫn hiện trong bản ghi cũ với dấu cũ; không thêm
  được người đã nghỉ, chuyển đi.
- Người ngoài đơn vị (khách, Đoàn sinh đơn vị bạn, phụ huynh) **không ghi từng người**; chỉ có một ô
  số "Khách, người ngoài đơn vị" tùy chọn.
- Bản ghi lưu: hoạt động, danh sách người tham dự, số khách, ai lưu lần cuối, lúc nào. Giữ đến khi
  người, hoạt động hoặc đơn vị bị xóa. Không khóa theo thời gian, sửa tuần cũ, hoạt động cũ được.
- Hiện số: "Tham dự X người (Đoàn sinh A, Huynh trưởng B), khách K".

### Xem lại
- **Danh sách hoạt động** của đơn vị: mới nhất trước, mỗi hoạt động một dòng (tên, loại, ngày, số người
  tham dự); lọc theo loại và theo năm; 20 hoạt động một trang, có nút xem thêm; chưa có thì nói vậy.
- **Trang hoạt động**: thông tin, danh sách tham dự theo Đoàn, số tham dự từng Đoàn.
- **Hồ sơ một Đoàn sinh hoặc Huynh trưởng**: mục "Hoạt động đã tham dự": các hoạt động người đó có tên,
  mới nhất trước (tên, loại, ngày), kèm số hoạt động theo loại; 10 hoạt động gần nhất, có nút xem thêm.
  Chưa có thì ghi "Chưa tham dự hoạt động nào".
- Không thay "Trại huấn luyện" trên hồ sơ cá nhân (spec 009): đó là trại do cấp trên tổ chức, có ngày
  trúng cách, số quyết định; hoạt động chỉ là nhật ký tham dự của đơn vị. Hai nơi không tự đồng bộ (câu

### Quyền

| Ai | Hoạt động, điểm danh hoạt động |
|---|---|
| Mọi Huynh trưởng của đơn vị (kể cả Tập sự) | Xem; tạo, sửa, xóa hoạt động; điểm danh |
| Đoàn sinh, phụ huynh | Không đăng nhập |

Lý do: hoạt động thường do nhiều Huynh trưởng cùng lo; sĩ số gia đình (spec 007) cũng mọi Huynh
trưởng ghi được. Xóa hoạt động chỉ người quản lý (Thường vụ, Quản trị viên) vì mất cả danh sách.

## User stories
- Là Huynh trưởng, tôi muốn ghi lại trại hè, khóa tu, lễ vừa tổ chức và ai đã đi, để đơn vị có lịch
  sử hoạt động ngoài sinh hoạt hằng tuần.
- Là Đoàn trưởng, tôi muốn thấy một Đoàn sinh đã tham gia những hoạt động nào, để biết ai tích cực và
  ai chưa từng đi trại.
- Là Thường vụ, tôi muốn xem lại số người tham dự Lễ Phật đản các năm, để lập báo cáo và kế hoạch.
- Là Huynh trưởng, tôi muốn điểm danh nhanh cả Đoàn trên điện thoại khi cả Đoàn cùng đi.
- Là người quản lý, tôi muốn xóa hoạt động ghi nhầm.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được.

Hoạt động
- [x] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Hoạt động".
- [x] KHI tạo hoạt động đủ tên, loại, ngày bắt đầu THÌ lưu được; hiện trong danh sách; địa điểm, ghi chú,
  ngày kết thúc bỏ trống được.
- [x] KHI thiếu tên, loại hoặc ngày bắt đầu, hoặc ngày kết thúc trước ngày bắt đầu, hoặc ngày không
  hợp lệ THÌ không lưu, báo ô nào sai, dữ liệu đã nhập vẫn còn.
- [x] KHI hai hoạt động cùng ngày, hoặc trùng ngày sinh hoạt hằng tuần THÌ vẫn tạo được cả hai.
- [x] KHI sửa hoạt động THÌ thay đổi hiện ngay; danh sách tham dự giữ nguyên.
- [x] KHI người quản lý xóa hoạt động THÌ hỏi xác nhận; xác nhận thì hoạt động và danh sách tham dự biến
  mất; Huynh trưởng khác không xóa được, kể cả khi gửi yêu cầu trực tiếp.
- [x] KHI mở danh sách hoạt động THÌ mới nhất trước; mỗi dòng có tên, loại, ngày, số người tham dự;
  lọc theo loại, theo năm đúng; 20 hoạt động một trang, có nút xem thêm; chưa có hoạt động THÌ nói vậy.

Điểm danh hoạt động
- [x] KHI mở điểm danh một hoạt động chưa ghi THÌ thấy mọi Đoàn sinh và Huynh trưởng đang sinh hoạt, xếp
  theo Đoàn rồi Đội/Chúng/Đàn rồi "Chưa xếp", Huynh trưởng mục riêng; không ai được đánh dấu sẵn;
  người đã nghỉ, chuyển đi không có trong danh sách.
- [x] KHI chạm một người THÌ đổi giữa "Có tham dự" và chưa đánh dấu; dòng cao ít nhất 44px; số tham dự
  cập nhật ngay.
- [x] KHI chạm ô của một Đoàn hoặc một Đội/Chúng/Đàn THÌ mọi người đang hiện của nhóm đó thành "Có tham dự"; chạm lại thì bỏ hết; còn một phần được chọn thì ô nhóm hiện trạng thái "một phần".
- [x] KHI gõ tên vào ô tìm hoặc chọn một Đoàn THÌ danh sách lọc theo; số tham dự vẫn tính cả người đang
  bị ẩn bởi bộ lọc.
- [x] KHI lưu không có ai tham dự THÌ lưu được (hoạt động không ai đến, số khách có thể khác 0).
- [x] KHI nhập số khách THÌ chỉ nhận số nguyên từ 0; sai thì không lưu, báo ô sai.
- [x] KHI lưu THÌ trang hoạt động hiện "Tham dự X người (Đoàn sinh A, Huynh trưởng B), khách K", ai lưu
  lần cuối, lúc nào.
- [x] KHI mở lại hoạt động đã điểm danh THÌ thấy dấu đã lưu; sửa, lưu thay bản cũ; mỗi hoạt động chỉ một
  bản ghi tham dự.
- [x] KHI mở lại bản ghi có người nay đã nghỉ, chuyển đi THÌ họ vẫn hiện với dấu cũ, không thêm được
  người đã nghỉ, chuyển đi.
- [x] KHI hai người cùng mở điểm danh một hoạt động và người thứ hai lưu sau người thứ nhất THÌ bản của
  người thứ nhất không bị ghi đè; người thứ hai được báo đã có người ghi, lựa chọn của họ còn, mở lại
  để xem bản mới (như spec 007).
- [x] KHI lưu không được vì mất mạng hoặc lỗi máy chủ THÌ các lựa chọn vẫn còn, có thông báo thử lại.
- [x] KHI gửi bản ghi có người không thuộc đơn vị đang mở, hoặc người đã nghỉ, chuyển đi và chưa có
  trong bản cũ THÌ bị từ chối.
- [x] KHI đơn vị 150 người THÌ điểm danh một hoạt động được trên một trang cuộn, không treo.

Xem lại
- [x] KHI mở trang hoạt động THÌ thấy thông tin hoạt động, danh sách người tham dự theo Đoàn (Huynh trưởng
  mục riêng), số tham dự từng Đoàn.
- [x] KHI mở hồ sơ một Đoàn sinh hoặc Huynh trưởng THÌ thấy mục "Hoạt động đã tham dự": 10 hoạt động gần
  nhất có tên người đó (tên, loại, ngày), số hoạt động theo loại, nút xem thêm; chưa có THÌ ghi "Chưa
  tham dự hoạt động nào". Hoạt động không có tên họ không hiện.

Cách ly, liên quan spec khác
- [x] KHI Huynh trưởng đơn vị A thử xem, tạo, sửa, xóa, điểm danh hoạt động của đơn vị B (sửa đường dẫn,
  gửi mã trực tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị B (theo đơn vị đang
  mở, spec 002).
- [x] KHI xóa hẳn một Đoàn sinh (spec 001) hoặc Huynh trưởng (spec 002) THÌ dấu tham dự của họ bị xóa,
  số tham dự các hoạt động tính lại không có họ.
- [x] KHI chuyển Đoàn một Đoàn sinh THÌ bản ghi hoạt động cũ không đổi; trang hoạt động cũ vẫn xếp họ vào
  Đoàn lúc ghi (không đổi theo Đoàn mới).
- [x] KHI xóa một Đoàn (spec 001) THÌ hoạt động và dấu tham dự không bị xóa; người của Đoàn đó vẫn hiện
  là "Chưa xếp Đoàn" ở bản ghi cũ.
- [x] KHI đơn vị bị xóa thật (spec 005) THÌ mọi hoạt động, dấu tham dự bị xóa theo; trong 7 ngày chờ xóa
  THÌ không ai tạo, sửa, xóa, điểm danh được.
- [x] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Hoạt động" (mỗi
  hoạt động một dòng: tên, loại, ngày bắt đầu, ngày kết thúc, địa điểm, số khách, ghi chú) và sheet
  "Tham dự hoạt động" (mỗi người mỗi hoạt động một dòng: hoạt động, ngày, Mã, họ tên, Đoàn sinh hay Huynh
  trưởng, Đoàn). Spec 006 thêm dòng Sửa đổi khi phần này được build.

Giao diện
- [x] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng được
  trên điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; mọi nút, liên kết bấm được có
  vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- **Danh sách ngày lễ của GĐPT** (Phật đản, vía Phật, vía Bồ tát, Thành đạo, Vu lan, Chu niên, sinh
  nhật Đoàn…): làm spec riêng (issue riêng). Spec này không có "ngày lễ định sẵn": lễ chỉ là một
  hoạt động loại "Lễ" người dùng tự tạo.
- **Lịch âm** (đổi âm ↔ dương, hiện ngày âm, ngày Sóc Vọng, lễ lặp lại theo âm lịch hằng năm): làm
  spec riêng (issue riêng), cần ADR chọn cách tính. Spec này chỉ lưu ngày dương lịch.
- Nhắc trước ngày lễ, hoạt động lặp lại, lịch tháng, đồng bộ Google Calendar.
- Điểm danh từng ngày của hoạt động nhiều ngày; vắng có phép, vắng không phép; lý do vắng; đi trễ, về sớm.
- Ghi tên từng khách, đơn vị khác; đăng ký trước, mã QR, tự điểm danh; thu phí, ngân sách, danh sách
  vật dụng, chương trình trại (Thủ quỹ, tài sản làm việc khác).
- Tự đồng bộ sang "Trại huấn luyện" của hồ sơ cá nhân (spec 009), số quyết định, trúng cách.
- Ảnh, tệp đính kèm hoạt động; báo cáo lên Phân ban, biểu đồ, in; tổng hợp theo năm ngoài danh sách lọc.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Không còn. PO trả lời ngày 12/12/2026: gọi là "hoạt động" (không phải "sự kiện"); chỉ có/không,
không vắng có phép; điểm danh cả hoạt động, không từng ngày; khách chỉ một ô số; trại huấn luyện
cấp trên (spec 009) độc lập; mọi Huynh trưởng tạo, sửa, điểm danh, chỉ người quản lý xóa; xếp
theo Đoàn lúc ghi; ngày lễ GĐPT và lịch âm tách làm spec riêng, đã tạo issue #95, #96.
