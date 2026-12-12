# Spec 015: Unit home (Trang chủ đơn vị)

Trạng thái: Implemented
Phê duyệt: 12/12/2026, PO duyệt trong PR của spec này (trả lời mọi câu hỏi mở; cho build cùng PR)
Liên quan: spec 002 (đơn vị, người quản lý, điểm đến sau đăng nhập); spec 004 (trang giới thiệu dự án
ở `/`, không đổi); spec 007 (sĩ số, điểm danh hằng tuần); spec 011 (Khí mãnh); spec 012 (hoạt động);
spec 005, 006 (xóa, xuất dữ liệu đơn vị); spec 014 (lịch âm, chưa làm); ADR 0006;
`docs/constitution.md` IV, V, VI, IX; `.claude/skills/uiux` (`data-visualization.md`, `tile.md`,
`badge.md`, `button.md`, `empty-state.md`, `section-message.md`, `form.md`).
Ghi chú: mock tĩnh do PO duyệt nằm trong phiên làm việc (hero, 4 ô số, biểu đồ, Sắp tới, lưới lối
vào, trang Quản lý đơn vị, ô Giới thiệu đơn vị); bản duyệt sẽ đính vào PR.

## Tại sao
Trang chủ đơn vị (`/don-vi/<đơn vị>`) hiện chỉ là một danh sách nút. Huynh trưởng mở ra không thấy
đơn vị mình đang ra sao: bao nhiêu em, tuần rồi đi bao nhiêu, sắp có gì. Danh sách nút còn trộn
việc dùng hằng tuần (sĩ số, điểm danh) với việc làm một lần (nhập file, mời người, đặt Đoàn). PO muốn
trang này **đẹp, có số liệu thật của đơn vị**, để Huynh trưởng thích mở, và để chụp màn hình giới
thiệu ứng dụng cho đơn vị khác (PO: dùng làm marketing). Trang chỉ cho Huynh trưởng đã đăng nhập; không
đổi quy tắc riêng tư (ADR 0006, constitution VI).

## Cái gì
Trang chủ đơn vị đổi bố cục, tiếng Việt, đọc được trên điện thoại 360 px và máy tính (constitution V, IX).
Chữ thân bài không nhỏ hơn 16 px. **Không có tên hay dữ liệu cá nhân của Đoàn sinh**: chỉ con số tổng.

Thứ tự từ trên xuống:

1. **Hero**: tên đơn vị (tiêu đề của trang), một dòng **Giới thiệu đơn vị** bên dưới, hình nền xanh có
   **huy hiệu hoa sen** làm hình chìm (trang trí, không chữ thay thế). Không ghi tên chùa, không ghi
   "Gia Đình Phật Tử", không chip phụ.
2. **Bốn ô số liệu**, mỗi ô một số lớn, một nhãn một dòng, nhiều nhất một dòng phụ:
   | Thứ tự | Số | Nhãn | Dòng phụ |
   |---|---|---|---|
   | 1 | Số Đoàn sinh + Huynh trưởng đang sinh hoạt | "Sĩ số tổng" | "▲ N mới · 3 tháng" (N = tổng Đoàn sinh mới ghi ở sĩ số các tuần trong 3 tháng gần nhất; ẩn khi N = 0) |
   | 2 | Hiện diện toàn gia đình (Đoàn sinh và Huynh trưởng, spec 007) của tuần gần nhất có sĩ số | "Hiện diện" + ngày, vd. "Hiện diện 7/12" | không |
   | 3 | Tỉ lệ hiện diện (hiện diện toàn gia đình chia sĩ số toàn gia đình) trung bình các tuần có sĩ số trong 3 tháng gần nhất, làm tròn %, vd. "78%" | "Hiện diện 3 tháng" | "trung bình" |
   | 4 | Số hoạt động có ngày bắt đầu trong năm dương lịch hiện tại | "Hoạt động" + năm, vd. "Hoạt động 2026" | không |
   Không hiện số Đoàn, không hiện tỉ lệ phần trăm của tuần gần nhất (ô 3 đã có tỉ lệ).
3. **Biểu đồ đường "Sĩ số và hiện diện"**, 3 tháng gần nhất (13 tuần tính từ tuần hiện tại): đường
   Sĩ số và đường Hiện diện, hai đường liền, hai màu đủ tương phản trên nền trắng (3:1), điểm cuối
   khác hình (tròn, thoi) và số cuối hiện bên phải điểm, kèm chú giải. Tuần chưa ghi sĩ số thì bỏ
   trống, đường nối qua. Dưới biểu đồ có liên kết "Xem sĩ số từng tuần" (trang lịch sử sĩ số, spec 007).
4. **Sắp tới**: tối đa 2 hoạt động từ hôm nay trở đi, gần nhất trước; mỗi dòng có ngày, tên, loại (nhãn
   phân loại), địa điểm nếu có. Liên kết "Tất cả hoạt động". Lễ âm lịch và ngày lễ GĐPT thêm sau, khi
   spec 014 và issue ngày lễ xong.
5. **Việc hằng tuần**: lưới thẻ có biểu tượng dẫn tới Sĩ số đơn vị, Điểm danh, Khí mãnh, Hoạt động,
   Huynh trưởng, Đoàn sinh; mỗi thẻ một dòng phụ ngắn (vd. "86 em"). Tên thẻ "Sĩ số" đổi thành
   "Sĩ số đơn vị".
6. **Quản lý đơn vị**: một dòng rộng dưới lưới, dẫn tới trang riêng (bên dưới). Người quản lý có
   yêu cầu tham gia đang chờ thì dòng này có số đếm (badge) kèm chữ "chờ duyệt" ở dòng phụ.
7. Cảnh báo "Đơn vị chỉ có một người quản lý" (spec 002) giữ nguyên, hiện cho người quản lý ngay dưới hero
   dưới dạng thông báo có chữ "Cảnh báo" và liên kết "Gán thêm người quản lý".

"Rời đơn vị" **không còn ở trang chủ đơn vị**; chuyển vào trang Quản lý đơn vị.

### Cách tính sĩ số và hiện diện (PO, 12/12/2026: mọi số đều gồm Huynh trưởng)
- **Hiện diện toàn gia đình của một tuần** = như spec 007: Đoàn sinh cũ + Đoàn sinh mới + Huynh trưởng hiện diện của các
  Đoàn, cộng Ban Thường vụ hiện diện. Đoàn để trống "Chưa ghi" thì không cộng.
- **Sĩ số toàn gia đình của một tuần** = sĩ số Đoàn sinh các Đoàn đã lưu tuần đó (spec 007) + số Huynh trưởng
  đang sinh hoạt (gồm Ban Thường vụ) **lúc xem trang**. Ứng dụng chưa lưu sĩ số Huynh trưởng theo tuần,
  nên số Huynh trưởng của mọi tuần trong biểu đồ là số hiện tại; thay đổi Huynh trưởng trong 3 tháng chưa thể hiện.
- Ô 1 = Đoàn sinh + Huynh trưởng đang sinh hoạt từ danh sách, lúc xem trang. Điểm cuối đường Sĩ số có thể khác ô 1 nếu
  sĩ số Đoàn sinh đã lưu khác số trong danh sách.
- Tỉ lệ một tuần không có sĩ số toàn gia đình (bằng 0) thì bỏ qua tuần đó khi lấy trung bình.

### Trạng thái rỗng
- Chưa có tuần nào ghi sĩ số: khối biểu đồ hiện "Chưa có sĩ số tuần nào" + một câu nói biểu đồ sẽ
  hiện khi ghi sĩ số + nút "Ghi sĩ số tuần này"; ô 2 và ô 3 hiện "—".
- Chưa có hoạt động sắp tới: "Chưa có hoạt động sắp tới" + nút "Thêm hoạt động".
- Không có hoạt động trong năm: ô 4 hiện 0.

### Trang Quản lý đơn vị
Trang `/don-vi/<đơn vị>/quan-ly`, tiêu đề "Quản lý đơn vị", liên kết "‹ <tên đơn vị>" quay lại. Danh sách
chia nhóm, mỗi dòng tên mục + một dòng mô tả:
- **Tổ chức**: "Thông tin đơn vị" (người quản lý); "Đoàn / Đội / Chúng / Đàn" (mọi Huynh trưởng).
- **Nhân sự**: "Mời Huynh trưởng", "Yêu cầu tham gia" (có số đếm), "Nhập Đoàn sinh từ file" (người quản lý).
- **Dữ liệu**: "Xuất dữ liệu đơn vị", "Xóa đơn vị" (người quản lý).
- **Cá nhân**: "Rời đơn vị" (mọi Huynh trưởng).

Mục người dùng không được dùng thì **ẩn**; Huynh trưởng không phải người quản lý thấy dòng ghi mục nào chỉ
người quản lý dùng và hỏi ai ("Thông tin đơn vị, mời Huynh trưởng, duyệt yêu cầu, nhập file, xuất và xóa dữ liệu: chỉ người quản lý
dùng. Hãy hỏi Thường vụ của đơn vị."). Các trang con giữ nguyên đường dẫn và quyền hiện có.

### Giới thiệu đơn vị
- Thêm ô "Giới thiệu đơn vị" vào trang Thông tin đơn vị (spec 002): ô văn bản nhiều dòng, tối đa 120 ký
  tự, có bộ đếm ký tự, chữ thường (không định dạng, không liên kết). Có dòng giải thích ngắn
  "Hiện ở đầu trang chủ đơn vị."
- Đơn vị chưa từng đặt: dùng mặc định **"Cùng nhau tu học, sinh hoạt và lớn lên dưới mái nhà áo lam."**,
  gồm cả đơn vị đã có trước khi tính năng ra mắt. Ô hiện sẵn câu mặc định để sửa.
- Đã xóa hết rồi lưu: **trang chủ không hiện dòng giới thiệu** (hero chỉ có tên).
- **Người quản lý** (Thường vụ hoặc Quản trị viên, spec 002) được sửa; Huynh trưởng khác không thấy trang
  này và không sửa được, kể cả khi gửi yêu cầu trực tiếp.

## User stories
- Là Huynh trưởng, tôi muốn mở đơn vị thấy ngay số Đoàn sinh, tuần rồi đi bao nhiêu và sắp có hoạt động
  gì, để khỏi mở từng trang.
- Là Huynh trưởng, tôi muốn thấy biểu đồ sĩ số và hiện diện 3 tháng, để biết đơn vị đang tăng hay giảm.
- Là Thư ký hoặc Gia trưởng, tôi muốn chụp màn hình trang chủ đơn vị đưa lên nhóm Zalo giới thiệu ứng dụng
  cho đơn vị khác, mà không lộ tên Đoàn sinh.
- Là người quản lý, tôi muốn viết dòng giới thiệu riêng của đơn vị.
- Là Huynh trưởng lớn tuổi, tôi muốn chữ to, không bị cắt, các việc ít dùng gom vào một chỗ.

## Tiêu chí chấp nhận
Hero và giới thiệu
- [ ] KHI Huynh trưởng mở trang chủ đơn vị THÌ thấy tên đơn vị làm tiêu đề, dòng giới thiệu, huy hiệu hoa sen
  chìm; không có tên chùa, không có chữ "Gia Đình Phật Tử" ở hero.
- [ ] KHI đơn vị chưa đặt giới thiệu THÌ hiện câu mặc định; ô trong Thông tin đơn vị hiện sẵn câu đó.
- [ ] KHI người quản lý sửa giới thiệu THÌ trang chủ hiện nội dung mới ngay; HTML nhập vào hiện thành chữ, không chạy.
- [ ] KHI người quản lý xóa hết nội dung rồi lưu THÌ trang chủ không hiện dòng giới thiệu, và không quay lại
  câu mặc định.
- [ ] KHI nhập quá 120 ký tự THÌ không lưu, báo ô sai, nội dung đã nhập còn nguyên.
- [ ] KHI Huynh trưởng không phải người quản lý mở Thông tin đơn vị hoặc gửi yêu cầu sửa THÌ bị từ chối.

Số liệu và biểu đồ
- [ ] KHI mở trang THÌ có đúng bốn ô theo thứ tự Sĩ số tổng, Hiện diện (ngày), Hiện diện 3 tháng, Hoạt động (năm).
- [ ] KHI đơn vị có 86 Đoàn sinh và 12 Huynh trưởng đang sinh hoạt THÌ ô 1 hiện 98; người Đã nghỉ, chuyển
  đơn vị không tính.
- [ ] KHI 3 tháng gần nhất ghi tổng 6 Đoàn sinh mới THÌ ô 1 có dòng "▲ 6 mới · 3 tháng"; bằng 0 THÌ không có dòng.
- [ ] KHI tuần gần nhất có sĩ số là Chủ nhật 07/12 và hiện diện 74 THÌ ô 2 hiện 74 và "Hiện diện 7/12".
- [ ] KHI các tuần có sĩ số trong 3 tháng có tỉ lệ hiện diện khác nhau THÌ ô 3 hiện trung bình các tỉ lệ đó, làm tròn %.
- [ ] KHI tuần có sĩ số Đoàn sinh 86, đơn vị có 12 Huynh trưởng đang sinh hoạt, hiện diện toàn gia đình 74 THÌ điểm tuần đó
  trên đường Sĩ số là 98, trên đường Hiện diện là 74, tỉ lệ tuần đó là 76% (74/98).
- [ ] KHI thêm hoặc cho nghỉ một Huynh trưởng THÌ điểm Sĩ số của mọi tuần trong biểu đồ đổi theo số Huynh trưởng mới.
- [ ] KHI có 5 hoạt động bắt đầu trong năm nay và 3 hoạt động năm khác THÌ ô 4 hiện 5.
- [ ] KHI xem THÌ không có tỉ lệ phần trăm trong ô 2 và không có số lượng Đoàn.
- [ ] KHI biểu đồ vẽ THÌ có 13 tuần; tuần chưa ghi bỏ trống; hai đường liền, hai màu đạt 3:1 trên nền trắng,
  điểm cuối khác hình, số cuối nằm cạnh điểm (không đè lên đường), có chú giải; có mô tả chữ thay thế
  (aria-label) nêu số mới nhất.
- [ ] KHI chưa ghi sĩ số tuần nào THÌ khối biểu đồ hiện trạng thái rỗng với nút "Ghi sĩ số tuần này"; ô 2, 3 hiện "—".
- [ ] KHI có hoạt động từ hôm nay trở đi THÌ "Sắp tới" hiện tối đa 2, gần nhất trước; không có THÌ hiện trạng thái rỗng
  với nút "Thêm hoạt động"; hoạt động đã qua không hiện.
- [ ] KHI người dùng xem trang THÌ trang không chứa tên hay thông tin cá nhân của Đoàn sinh (kiểm bằng test).
- [ ] KHI hai đơn vị có số liệu khác nhau THÌ mỗi đơn vị chỉ thấy số của mình (ADR 0006).

Lối vào và quản lý
- [ ] KHI mở trang THÌ có sáu thẻ Sĩ số đơn vị, Điểm danh, Khí mãnh, Hoạt động, Huynh trưởng, Đoàn sinh, mỗi thẻ dẫn đến
  đúng trang hiện có, và một dòng "Quản lý đơn vị".
- [ ] KHI mở trang chủ đơn vị THÌ không có "Rời đơn vị", "Đoàn", "Nhập Đoàn sinh từ file", "Mời Huynh trưởng", "Thông tin đơn vị" ở ngoài.
- [ ] KHI người quản lý có yêu cầu tham gia chờ duyệt THÌ dòng "Quản lý đơn vị" và dòng "Yêu cầu tham gia" có số đếm đúng; Huynh trưởng khác không thấy số.
- [ ] KHI người quản lý mở Quản lý đơn vị THÌ thấy đủ các nhóm Tổ chức, Nhân sự, Dữ liệu, Cá nhân, mỗi mục dẫn tới trang đúng.
- [ ] KHI Huynh trưởng không phải người quản lý mở Quản lý đơn vị THÌ chỉ thấy "Đoàn / Đội / Chúng / Đàn" và "Rời đơn vị", cùng dòng
  giải thích mục nào chỉ người quản lý dùng; vào thẳng đường dẫn mục đó vẫn bị từ chối như hiện nay.
- [ ] KHI đơn vị đang chờ xóa (spec 005) THÌ hành vi trang chủ và Quản lý đơn vị theo spec 005, không đổi.

Hiển thị
- [ ] KHI xem trên điện thoại 360 px và 320 px, laptop 1280 px THÌ không cuộn ngang; nhãn bốn ô không bị cắt; chữ thân bài ≥ 16 px;
  nút và dòng bấm cao ≥ 44 px.
- [ ] KHI trang tải THÌ không dùng ảnh hay phông từ bên ngoài, không cookie mới; huy hiệu là tệp của ứng dụng.
- [ ] Mọi chữ tiếng Việt; Đội/Chúng/Đàn không gọi là "nhóm".

## Ngoài phạm vi
- Trang công khai của đơn vị cho phụ huynh hoặc người ngoài (cần spec riêng: quy tắc riêng tư ở spec 002, 004).
- Ngày lễ GĐPT, ngày âm trên trang (spec 014 và issue ngày lễ); sinh nhật Đoàn sinh; Đoàn sinh vắng nhiều tuần.
- Nút "Lưu ảnh thẻ đơn vị", ảnh bìa đơn vị tải lên, năm thành lập, màu hay huy hiệu riêng của từng đơn vị.
- Chọn khoảng thời gian khác 3 tháng; xuất biểu đồ; so sánh giữa các Đoàn.
- Đổi quyền sửa các mục trong Quản lý đơn vị so với hiện nay.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã trả lời (PO, 12/12/2026):
1. Mọi số (ô số liệu và biểu đồ) gồm cả Huynh trưởng; cách tính ghi ở mục "Cách tính sĩ số và hiện diện". Số Huynh trưởng
   theo tuần chưa lưu: dùng số hiện tại cho mọi tuần.
2. Dùng huy hiệu hoa sen làm hình chìm; gỡ nếu cần thì tính sau (PO). Dòng "không chính thức" (spec 004, constitution IV) vẫn giữ trên trang.
   Cần tệp SVG hoặc ảnh lớn rõ nét thay ảnh 1280 px hiện có.
3. "Mới 3 tháng" lấy từ số Đoàn sinh mới ghi ở sĩ số các tuần (spec 007), không từ ngày vào Gia đình trên hồ sơ. Đúng.
4. "Hoạt động" tính theo năm dương lịch, theo ngày bắt đầu. Đúng.

Còn mở: không.
