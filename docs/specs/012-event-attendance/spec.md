# Spec 012: Event attendance (Sự kiện và điểm danh sự kiện)

Trạng thái: Draft
Phê duyệt: (chưa)
Liên quan: spec 007 (điểm danh hằng tuần; mục Ngoài phạm vi ghi "ngày lễ, Sóc Vọng, vía Phật, vía
Bồ tát, Chu niên, trại" cho spec này); spec 001 (Đoàn sinh, Đoàn); spec 002 (Huynh trưởng); spec 005
(xóa đơn vị); spec 006 (xuất dữ liệu đơn vị); spec 009 (trại huấn luyện ghi trên hồ sơ cá nhân);
ADR 0006 (cách ly dữ liệu giữa các đơn vị); `NQ III.17.4.b`; `docs/constitution.md` VI.
Ghi chú: hai ý tưởng đi kèm (danh sách ngày lễ của GĐPT; lịch âm) **không nằm trong spec này**, làm
spec riêng; xem "Ngoài phạm vi" và "Câu hỏi mở".

## Tại sao
Ngoài sinh hoạt hằng tuần (spec 007), đơn vị và Ban Hướng Dẫn (BHD) tổ chức nhiều đợt khác: trại,
khóa tu, lễ Phật đản, vía Phật, vía Bồ tát, Chu niên… (`NQ III.17.4.b`). Những đợt này không ghi
được trong điểm danh hằng tuần (mỗi tuần một buổi, vào ngày sinh hoạt cố định). Hiện không có chỗ
nào ghi: đợt đó diễn ra khi nào, ai tham dự. Hậu quả: khó trả lời "Đoàn sinh này đã đi những trại nào
của đơn vị", "Lễ Phật đản năm ngoái có bao nhiêu người", "ai thường xuyên tham gia hoạt động".

## Cái gì
Người dùng ghi lại **sự kiện** của đơn vị và đánh dấu ai tham dự; xem lại lịch sử theo sự kiện, và
theo từng người.

### Sự kiện
Một sự kiện gồm:

| Ô | Ý nghĩa |
|---|---|
| Tên | Bắt buộc, vd. "Trại hè Lộc Uyển 2026", "Lễ Phật đản" |
| Loại | Chọn một: **Trại**, **Lễ**, **Khóa tu**, **Khác** (xem câu hỏi mở 1) |
| Ngày bắt đầu, ngày kết thúc | Ngày dương lịch `dd/mm/yyyy`. Sự kiện một ngày thì ngày kết thúc bỏ trống hoặc bằng ngày bắt đầu. Ngày kết thúc không trước ngày bắt đầu |
| Địa điểm | Không bắt buộc |
| Ghi chú | Không bắt buộc, chữ tự do (không ghi thông tin nhạy cảm của người) |

- Ngày tính theo giờ Việt Nam. Không có giờ trong ngày.
- Sự kiện không gắn với tuần, không bị giới hạn một sự kiện mỗi tuần: một ngày có thể có nhiều
  sự kiện; sự kiện cùng ngày sinh hoạt hằng tuần vẫn được ghi, điểm danh tuần (spec 007) không đổi.
- Ghi sự kiện **không bắt buộc** gắn với ngày lễ nào; lễ âm lịch ghi bằng ngày dương của năm đó. Ứng
  dụng không biết ngày lễ (xem Ngoài phạm vi).
- Sửa, xóa được sự kiện. Xóa sự kiện xóa luôn danh sách người tham dự, hỏi xác nhận trước.

### Điểm danh sự kiện
- Mở sự kiện, đánh dấu từng người **Có tham dự**. Người không đánh dấu là không tham dự; **không có**
  "vắng có phép", "vắng không phép" như tuần (sự kiện không bắt buộc; PO xác nhận, câu hỏi mở 2).
- **Điểm danh cho cả sự kiện, không từng ngày** của sự kiện nhiều ngày (câu hỏi mở 3).
- Danh sách để đánh dấu: mọi Đoàn sinh và mọi Huynh trưởng **đang sinh hoạt** của đơn vị, xếp theo
  Đoàn rồi Đội/Chúng/Đàn (như spec 001), Huynh trưởng ở mục riêng. Có ô tìm theo tên, ô lọc theo Đoàn;
  nút "Chọn cả Đoàn".
- Người đã nghỉ, chuyển đi mà từng được đánh dấu thì vẫn hiện trong bản ghi cũ với dấu cũ; không thêm
  được người đã nghỉ, chuyển đi.
- Người ngoài đơn vị (khách, Đoàn sinh đơn vị bạn, phụ huynh) **không ghi từng người**; chỉ có một ô
  số "Khách, người ngoài đơn vị" tùy chọn (câu hỏi mở 4).
- Bản ghi lưu: sự kiện, danh sách người tham dự, số khách, ai lưu lần cuối, lúc nào. Giữ đến khi
  người, sự kiện hoặc đơn vị bị xóa. Không khóa theo thời gian, sửa tuần cũ, sự kiện cũ được.
- Hiện số: "Tham dự X người (Đoàn sinh A, Huynh trưởng B), khách K".

### Xem lại
- **Danh sách sự kiện** của đơn vị: mới nhất trước, mỗi sự kiện một dòng (tên, loại, ngày, số người
  tham dự); lọc theo loại và theo năm; 20 sự kiện một trang, có nút xem thêm; chưa có thì nói vậy.
- **Trang sự kiện**: thông tin, danh sách tham dự theo Đoàn, số tham dự từng Đoàn.
- **Hồ sơ một Đoàn sinh hoặc Huynh trưởng**: mục "Sự kiện đã tham dự": các sự kiện người đó có tên,
  mới nhất trước (tên, loại, ngày), kèm số sự kiện theo loại; 10 sự kiện gần nhất, có nút xem thêm.
  Chưa có thì ghi "Chưa tham dự sự kiện nào".
- Không thay "Trại huấn luyện" trên hồ sơ cá nhân (spec 009): đó là trại do cấp trên tổ chức, có ngày
  trúng cách, số quyết định; sự kiện chỉ là nhật ký tham dự của đơn vị. Hai nơi không tự đồng bộ (câu
  hỏi mở 5).

### Quyền (đề xuất, câu hỏi mở 6)

| Ai | Sự kiện, điểm danh sự kiện |
|---|---|
| Mọi Huynh trưởng của đơn vị (kể cả Tập sự) | Xem; tạo, sửa, xóa sự kiện; điểm danh |
| Đoàn sinh, phụ huynh | Không đăng nhập |

Lý do đề xuất: sự kiện thường do nhiều Huynh trưởng cùng lo; sĩ số gia đình (spec 007) cũng mọi Huynh
trưởng ghi được. Xóa sự kiện chỉ người quản lý (Thường vụ, Quản trị viên) vì mất cả danh sách.

## User stories
- Là Huynh trưởng, tôi muốn ghi lại trại hè, khóa tu, lễ vừa tổ chức và ai đã đi, để đơn vị có lịch
  sử hoạt động ngoài sinh hoạt hằng tuần.
- Là Đoàn trưởng, tôi muốn thấy một Đoàn sinh đã tham gia những sự kiện nào, để biết ai tích cực và
  ai chưa từng đi trại.
- Là Thường vụ, tôi muốn xem lại số người tham dự Lễ Phật đản các năm, để lập báo cáo và kế hoạch.
- Là Huynh trưởng, tôi muốn điểm danh nhanh cả Đoàn trên điện thoại khi cả Đoàn cùng đi.
- Là người quản lý, tôi muốn xóa sự kiện ghi nhầm.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được.

Sự kiện
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ có lối vào "Sự kiện".
- [ ] KHI tạo sự kiện đủ tên, loại, ngày bắt đầu THÌ lưu được; hiện trong danh sách; địa điểm, ghi chú,
  ngày kết thúc bỏ trống được.
- [ ] KHI thiếu tên, loại hoặc ngày bắt đầu, hoặc ngày kết thúc trước ngày bắt đầu, hoặc ngày không
  hợp lệ THÌ không lưu, báo ô nào sai, dữ liệu đã nhập vẫn còn.
- [ ] KHI hai sự kiện cùng ngày, hoặc trùng ngày sinh hoạt hằng tuần THÌ vẫn tạo được cả hai.
- [ ] KHI sửa sự kiện THÌ thay đổi hiện ngay; danh sách tham dự giữ nguyên.
- [ ] KHI người quản lý xóa sự kiện THÌ hỏi xác nhận; xác nhận thì sự kiện và danh sách tham dự biến
  mất; Huynh trưởng khác không xóa được, kể cả khi gửi yêu cầu trực tiếp.
- [ ] KHI mở danh sách sự kiện THÌ mới nhất trước; mỗi dòng có tên, loại, ngày, số người tham dự;
  lọc theo loại, theo năm đúng; 20 sự kiện một trang, có nút xem thêm; chưa có sự kiện THÌ nói vậy.

Điểm danh sự kiện
- [ ] KHI mở điểm danh một sự kiện chưa ghi THÌ thấy mọi Đoàn sinh và Huynh trưởng đang sinh hoạt, xếp
  theo Đoàn rồi Đội/Chúng/Đàn rồi "Chưa xếp", Huynh trưởng mục riêng; không ai được đánh dấu sẵn;
  người đã nghỉ, chuyển đi không có trong danh sách.
- [ ] KHI chạm một người THÌ đổi giữa "Có tham dự" và chưa đánh dấu; dòng cao ít nhất 44px; số tham dự
  cập nhật ngay.
- [ ] KHI bấm "Chọn cả Đoàn" THÌ mọi người của Đoàn đó thành "Có tham dự"; người đã chọn giữ nguyên.
- [ ] KHI gõ tên vào ô tìm hoặc chọn một Đoàn THÌ danh sách lọc theo; số tham dự vẫn tính cả người đang
  bị ẩn bởi bộ lọc.
- [ ] KHI lưu không có ai tham dự THÌ lưu được (sự kiện không ai đến, số khách có thể khác 0).
- [ ] KHI nhập số khách THÌ chỉ nhận số nguyên từ 0; sai thì không lưu, báo ô sai.
- [ ] KHI lưu THÌ trang sự kiện hiện "Tham dự X người (Đoàn sinh A, Huynh trưởng B), khách K", ai lưu
  lần cuối, lúc nào.
- [ ] KHI mở lại sự kiện đã điểm danh THÌ thấy dấu đã lưu; sửa, lưu thay bản cũ; mỗi sự kiện chỉ một
  bản ghi tham dự.
- [ ] KHI mở lại bản ghi có người nay đã nghỉ, chuyển đi THÌ họ vẫn hiện với dấu cũ, không thêm được
  người đã nghỉ, chuyển đi.
- [ ] KHI hai người cùng mở điểm danh một sự kiện và người thứ hai lưu sau người thứ nhất THÌ bản của
  người thứ nhất không bị ghi đè; người thứ hai được báo đã có người ghi, lựa chọn của họ còn, mở lại
  để xem bản mới (như spec 007).
- [ ] KHI lưu không được vì mất mạng hoặc lỗi máy chủ THÌ các lựa chọn vẫn còn, có thông báo thử lại.
- [ ] KHI gửi bản ghi có người không thuộc đơn vị đang mở, hoặc người đã nghỉ, chuyển đi và chưa có
  trong bản cũ THÌ bị từ chối.
- [ ] KHI đơn vị 150 người THÌ điểm danh một sự kiện được trên một trang cuộn, không treo.

Xem lại
- [ ] KHI mở trang sự kiện THÌ thấy thông tin sự kiện, danh sách người tham dự theo Đoàn (Huynh trưởng
  mục riêng), số tham dự từng Đoàn.
- [ ] KHI mở hồ sơ một Đoàn sinh hoặc Huynh trưởng THÌ thấy mục "Sự kiện đã tham dự": 10 sự kiện gần
  nhất có tên người đó (tên, loại, ngày), số sự kiện theo loại, nút xem thêm; chưa có THÌ ghi "Chưa
  tham dự sự kiện nào". Sự kiện không có tên họ không hiện.

Cách ly, liên quan spec khác
- [ ] KHI Huynh trưởng đơn vị A thử xem, tạo, sửa, xóa, điểm danh sự kiện của đơn vị B (sửa đường dẫn,
  gửi mã trực tiếp) THÌ bị từ chối, kể cả khi họ cũng là Huynh trưởng của đơn vị B (theo đơn vị đang
  mở, spec 002).
- [ ] KHI xóa hẳn một Đoàn sinh (spec 001) hoặc Huynh trưởng (spec 002) THÌ dấu tham dự của họ bị xóa,
  số tham dự các sự kiện tính lại không có họ.
- [ ] KHI chuyển Đoàn một Đoàn sinh THÌ bản ghi sự kiện cũ không đổi; trang sự kiện cũ vẫn xếp họ vào
  Đoàn lúc ghi (không đổi theo Đoàn mới). *(nếu PO muốn xếp theo Đoàn hiện tại thì sửa — câu hỏi mở 7)*
- [ ] KHI xóa một Đoàn (spec 001) THÌ sự kiện và dấu tham dự không bị xóa; người của Đoàn đó vẫn hiện
  là "Chưa xếp Đoàn" ở bản ghi cũ.
- [ ] KHI đơn vị bị xóa thật (spec 005) THÌ mọi sự kiện, dấu tham dự bị xóa theo; trong 7 ngày chờ xóa
  THÌ không ai tạo, sửa, xóa, điểm danh được.
- [ ] KHI người quản lý tải tệp xuất dữ liệu đơn vị (spec 006) THÌ tệp có thêm sheet "Sự kiện" (mỗi
  sự kiện một dòng: tên, loại, ngày bắt đầu, ngày kết thúc, địa điểm, số khách, ghi chú) và sheet
  "Tham dự sự kiện" (mỗi người mỗi sự kiện một dòng: sự kiện, ngày, Mã, họ tên, Đoàn sinh hay Huynh
  trưởng, Đoàn). Spec 006 thêm dòng Sửa đổi khi phần này được build.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; Đội/Chúng/Đàn không bao giờ gọi là "nhóm"; dùng được
  trên điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; mọi nút, liên kết bấm được có
  vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- **Danh sách ngày lễ của GĐPT** (Phật đản, vía Phật, vía Bồ tát, Thành đạo, Vu lan, Chu niên, sinh
  nhật Đoàn…): làm spec riêng (issue riêng). Spec này không có "ngày lễ định sẵn": lễ chỉ là một
  sự kiện loại "Lễ" người dùng tự tạo.
- **Lịch âm** (đổi âm ↔ dương, hiện ngày âm, ngày Sóc Vọng, lễ lặp lại theo âm lịch hằng năm): làm
  spec riêng (issue riêng), cần ADR chọn cách tính. Spec này chỉ lưu ngày dương lịch.
- Nhắc trước ngày lễ, sự kiện lặp lại, lịch tháng, đồng bộ Google Calendar.
- Điểm danh từng ngày của sự kiện nhiều ngày; vắng có phép, vắng không phép; lý do vắng; đi trễ, về sớm.
- Ghi tên từng khách, đơn vị khác; đăng ký trước, mã QR, tự điểm danh; thu phí, ngân sách, danh sách
  vật dụng, chương trình trại (Thủ quỹ, tài sản làm việc khác).
- Tự đồng bộ sang "Trại huấn luyện" của hồ sơ cá nhân (spec 009), số quyết định, trúng cách.
- Ảnh, tệp đính kèm sự kiện; báo cáo lên Phân ban, biểu đồ, in; tổng hợp theo năm ngoài danh sách lọc.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. **Từ "sự kiện" có đúng không? Loại gồm những gì?** Đề xuất giữ "Sự kiện" (từ chung, hợp trại, lễ,
   khóa tu) với bốn loại Trại / Lễ / Khóa tu / Khác. Nội quy dùng "lễ", "trại", "khóa tu học", chưa có
   từ chung. Nếu PO quen từ khác ("Phật sự", "hoạt động") thì đổi.
2. **Điểm danh sự kiện chỉ có/không**, không có "vắng có phép / không phép" — đồng ý không?
3. **Sự kiện nhiều ngày** điểm danh cả sự kiện (một dấu) hay từng ngày? Đề xuất cả sự kiện: trại ai
   đến một nửa vẫn tính tham dự. Từng ngày phức tạp gấp nhiều lần.
4. **Khách, người ngoài đơn vị**: chỉ một ô số như đề xuất, hay ghi tên? Đề xuất chỉ số (tên khách là
   dữ liệu cá nhân của người ngoài đơn vị, `docs/constitution.md` VI).
5. **Trại huấn luyện cấp trên tổ chức** (Lộc Uyển, A Dục…) đã có ngày trúng cách trên hồ sơ (spec 009).
   Giữ hai nơi độc lập, hay khi người đó dự một sự kiện loại "Trại" thì gợi ý điền vào hồ sơ?
   Đề xuất độc lập (ngoài phạm vi), vì trại có số quyết định, kết quả thi, không phải ai tham dự cũng
   trúng cách.
6. **Quyền**: đề xuất mọi Huynh trưởng tạo, sửa, điểm danh; chỉ người quản lý xóa. Đúng không?
   Hay chỉ người quản lý và Huynh trưởng phụ trách Đoàn?
7. **Xếp theo Đoàn**: bản ghi sự kiện cũ xếp người theo Đoàn lúc ghi (đề xuất, giữ lịch sử) hay Đoàn
   hiện tại (đơn giản hơn, nhưng đổi theo thời gian)? Spec 007 giữ theo lúc ghi.
8. **Ngày lễ và lịch âm — tách hay gộp?** Đề xuất **tách, hai spec riêng**, làm sau spec này:
   - Lịch âm là nền tảng kỹ thuật (thuật toán lịch âm Việt Nam, múi giờ UTC+7 khác lịch Trung Quốc ở
     một số năm), cần ADR riêng, kiểm thử riêng; dùng cho nhiều việc khác (Sóc Vọng, ngày giỗ, ngày
     sinh âm lịch).
   - Danh sách ngày lễ chưa rõ nhu cầu (PO: "chưa biết use case"). Gợi ý khi có lịch âm: lễ chung
     (Phật đản…) và lễ riêng của đơn vị (Chu niên, sinh nhật Đoàn) nhắc trước và **tạo sự kiện từ
     ngày lễ** bằng một nút. Trường "Loại" ở đây đã để chỗ cho việc đó.
   - Spec 012 vẫn dùng được độc lập: người dùng tự ghi lễ bằng ngày dương lịch.
   PO có đồng ý tách, và tạo hai issue riêng (lịch âm; ngày lễ GĐPT) không?
