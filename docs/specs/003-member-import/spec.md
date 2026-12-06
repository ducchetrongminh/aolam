# Spec 003: Import members from Excel/Google Sheets (Nhập danh sách Đoàn sinh từ Excel/Google Sheets)

Trạng thái: Draft — PO phê duyệt sau spec 002 (PO, 06/12/2026)
Phê duyệt: —
Liên quan: https://github.com/ducchetrongminh/aolam/issues/5; spec 001 (hồ sơ Đoàn sinh,
quá trình tu học, quyền); ADR 0006 (cách ly dữ liệu giữa các đơn vị);
`docs/constitution.md` VI.
Phụ thuộc: spec 001 (Approved) và spec 002 (đơn vị, đăng nhập, chức vụ — chưa viết). Các Đoàn
của đơn vị được lập khi tạo đơn vị (PO, 06/12/2026; thuộc spec 002), nên lúc nhập Đoàn đã có.
Không đưa dữ liệu thật vào trước khi chốt ai chịu trách nhiệm dữ liệu cá nhân theo Nghị định
13/2023/NĐ-CP (ADR 0006, phần Consequences) — nhập file là lúc dữ liệu trẻ em vào nhiều nhất.

## Tại sao
Các đơn vị đang giữ danh sách Đoàn sinh trên giấy, Excel hoặc Google Sheets (PO, 06/12/2026).
Nhập tay lại khoảng 50 người mỗi đơn vị thì tốn công và dễ sai. PO xác nhận cần chuyển dữ
liệu cũ (spec 001, "Ngoài phạm vi"). Danh sách trên giấy vẫn nhập tay bằng spec 001.

## Cái gì
Thường vụ tải **file mẫu** của ứng dụng, chép danh sách cũ của đơn vị vào đúng các cột của
file mẫu (bằng Excel hoặc Google Sheets), rồi tải file lên. Ứng dụng hiện từng dòng sẽ được
thêm, dòng nào bị lỗi và vì sao; người dùng xác nhận thì Đoàn sinh hợp lệ được thêm vào đơn
vị, kèm quá trình tu học, theo đúng các quy tắc của spec 001. Đội/Chúng/Đàn chưa có thì được
tạo khi nhập. Có thể nhập nhiều lần: người đã có trong ứng dụng thì bỏ qua (PO, 06/12/2026).

Vì sao dùng file mẫu: mỗi đơn vị đặt tên cột khác nhau, và PO yêu cầu không đoán tên cột, giữ
đơn giản và thông dụng (PO, 06/12/2026). File mẫu thay cho việc tự ghép cột ở bản nháp trước
(câu hỏi 4).

### File mẫu
Một file `.xlsx`, trang tính "Đoàn sinh" có dòng 1 là tên cột, mỗi dòng sau là một Đoàn sinh;
trang tính "Hướng dẫn" ghi nghĩa từng cột, cột nào bắt buộc, giá trị được dùng (bậc, trại,
cách ghi ngày). Màn hình nhập có nút tải file mẫu và hướng dẫn dùng với Google Sheets (mở file
mẫu bằng Google Sheets, điền, rồi **Tệp → Tải xuống** dạng `.xlsx` hoặc `.csv`).

| Cột | Bắt buộc | Giá trị |
|---|---|---|
| Họ và tên | Có | Chữ |
| Pháp danh | Không | Chữ |
| Ngày sinh | Có | Ngày, hoặc chỉ năm (1900 đến năm hiện tại) — xem "Chỉ biết năm sinh" |
| Giới tính | Có | Nam / Nữ |
| Đoàn | Có | Tên một Đoàn đã có của đơn vị |
| Đội / Chúng / Đàn | Không | Tên nhóm; chưa có thì được tạo |
| Ngày gia nhập | Không | Ngày |
| Ngày phát nguyện | Không | Ngày |
| Họ tên phụ huynh | Không | Chữ |
| Số điện thoại phụ huynh | Không | Số điện thoại |
| Mở Mắt, Cánh Mềm, Chân Cứng, Tung Bay, Hướng Thiện, Sơ Thiện, Trung Thiện, Chánh Thiện, Hòa, Minh, Kiến, Trực (12 cột) | Không | Ngày lên bậc đó (`NQ V.24`) |
| Tuyết Sơn, Anoma – Ni Liên, Tu Đạt Đa – Tỳ Xá Khư (3 cột) | Không | Năm dự trại (`NQ V.25`) |
| Tuyết Sơn trúng cách, Anoma – Ni Liên trúng cách, Tu Đạt Đa – Tỳ Xá Khư trúng cách (3 cột) | Không | Có / Không (trống = Không) |

Không nhập: ngày trúng cách thi khảo sát, vai trò trưởng/phó Đội/Chúng/Đàn, trạng thái (mọi
người nhập vào đều "Đang sinh hoạt"). Các thông tin này sửa bằng spec 001 sau khi nhập.

### File nhận được
- `.xlsx` (Excel, Google Sheets tải về): đọc trang tính đầu tiên.
- `.csv` (PO, 06/12/2026): phải là UTF-8 (có hoặc không có BOM), ngăn cột bằng dấu phẩy hoặc
  chấm phẩy. File không phải UTF-8 (vd. Excel trên Windows lưu "CSV" thường) thì bị từ chối,
  kèm hướng dẫn lưu lại bằng "CSV UTF-8", để không lưu tên hỏng dấu.
- Tên cột so **lỏng**: không phân biệt hoa thường, có dấu hay không, khoảng trắng thừa. Thứ tự
  cột không quan trọng. Cột không có trong file mẫu thì bỏ qua và **không được lưu** (file có
  thể có địa chỉ, CCCD… mà spec 001 không cho lưu, `docs/constitution.md` VI); bản xem trước
  ghi tên các cột bị bỏ qua.

### So sánh
- **So lỏng** (tên cột; giá trị Nam/Nữ, Có/Không): không phân biệt hoa thường, có dấu hay
  không, khoảng trắng thừa.
- **So tên** (họ tên Đoàn sinh, tên Đoàn, tên Đội/Chúng/Đàn): không phân biệt hoa thường và
  khoảng trắng thừa, **có phân biệt dấu** ("Đức" khác "Duc", "Hoa" khác "Hòa"); chữ được chuẩn
  hóa trước khi so, để cùng một chữ gõ trên máy khác nhau (Unicode dựng sẵn / tổ hợp) hoặc
  bỏ dấu kiểu cũ / mới ("Hoà" và "Hòa") vẫn là một.

### Đọc giá trị
- **Ngày:** ô ngày của Excel, hoặc chữ dạng ngày/tháng/năm (`15/8/2012`, `15-08-2012`,
  `15.08.2012`) hay `2012-08-15`; năm đủ 4 chữ số. Dạng ngày/tháng/năm luôn hiểu là ngày
  trước, tháng sau. Bản xem trước ghi ngày bằng chữ ("15 tháng 8 năm 2012") để người dùng
  thấy nếu file ghi theo kiểu tháng trước.
- **Giới tính:** "Nam" hoặc "Nữ", so lỏng.
- **Đoàn:** so tên với các Đoàn của đơn vị; phải khớp một Đoàn.
- **Đội/Chúng/Đàn:** so tên với các nhóm trong Đoàn của dòng đó.
  - Khớp một nhóm và hợp giới tính (Đội nam, Chúng nữ, Đàn ai cũng được — spec 001) thì
    xếp vào nhóm đó.
  - Không khớp nhóm nào thì **tạo nhóm mới** (PO, 06/12/2026), tên lấy như ở dòng đầu tiên
    ghi nhóm đó: Đoàn ngành Đồng tạo Đàn; Đoàn ngành Thiếu, Thanh tạo Đội nếu mọi dòng "Sẽ thêm"
    ghi nhóm đó là nam, Chúng nếu đều là nữ. Chỉ tính các dòng "Sẽ thêm"; nhóm không có dòng
    "Sẽ thêm" nào thì không tạo.
  - Còn lại (không hợp giới tính, nhóm mới có cả nam và nữ ở ngành Thiếu, Thanh) thì Đoàn
    sinh vẫn được thêm, vào mục "Chưa xếp", kèm cảnh báo.
- **Số điện thoại phụ huynh:** bỏ khoảng trắng, dấu chấm, gạch; 9 chữ số không có số 0 ở đầu
  (Excel hay làm mất số 0) thì thêm số 0; `+84…` đổi thành `0…`. Kết quả phải là 10 chữ số
  bắt đầu bằng 0; không thì bỏ trống số này, kèm cảnh báo.
- **Bậc, trại:** mỗi ô có giá trị thành một dòng trong quá trình tu học (spec 001). Ô "…
  trúng cách" ghi "Có" mà ô năm của trại đó trống thì không có dòng trại, kèm cảnh báo.
- **Cột bắt buộc** (Họ và tên, Ngày sinh, Giới tính, Đoàn) trống, đọc không được hoặc phạm
  quy tắc của spec 001 thì **dòng lỗi**.
- **Cột không bắt buộc** (ngày gia nhập, ngày phát nguyện, số điện thoại, bậc, trại…) đọc
  không được hoặc phạm quy tắc của spec 001 (ngày ở tương lai, trước ngày sinh, năm trại sau
  năm hiện tại, giá trị trúng cách lạ) thì **bỏ giá trị đó** (với bậc, trại: bỏ dòng tu học
  đó), kèm cảnh báo nêu ô nào; Đoàn sinh vẫn được thêm. Ngày phát nguyện trước ngày gia nhập
  thì bỏ cả hai ngày.
- Dòng mà mọi cột trong file mẫu đều trống thì bỏ qua, không tính là lỗi.

### Chỉ biết năm sinh (đổi spec 001)
Danh sách cũ có thể chỉ ghi năm sinh. Đề xuất (PO gợi ý, 06/12/2026; chờ PO chốt — câu hỏi
1): lưu ngày 01/01 của năm đó kèm dấu **"chỉ biết năm sinh"**; ứng dụng hiện "2012", không
hiện "01/01/2012", để không bịa ra ngày. Áp dụng cả trong spec 001, vì hồ sơ nhập vào phải
sửa và lưu lại được:
- Ô ngày sinh nhận ngày đủ, hoặc chỉ năm (1900 đến năm hiện tại); Huynh trưởng đổi sang ngày
  đủ được khi biết.
- Tuổi vẫn là năm hiện tại trừ năm sinh (spec 001), nên không đổi.
- Khi chỉ biết năm sinh, quy tắc "ngày nào đó trước ngày sinh" của spec 001 so theo năm: lỗi
  khi năm của ngày đó nhỏ hơn năm sinh.

### Xem trước, lỗi, trùng
Trước khi lưu, ứng dụng hiện từng dòng với giá trị đã đọc được và xếp mỗi dòng vào một
trong ba nhóm:
- **Sẽ thêm**, có thể kèm cảnh báo (tuổi ngoài độ tuổi ngành, "Chưa xếp", giá trị không bắt
  buộc bị bỏ);
- **Đã có, bỏ qua:** đơn vị đã có Đoàn sinh cùng họ tên và ngày sinh, kể cả người đã nghỉ,
  đã chuyển đi. Không cập nhật hồ sơ cũ;
- **Lỗi, không thêm:** kèm số dòng trong file và lý do dễ hiểu (vd. "Dòng 12: thiếu ngày
  sinh"): lỗi ở cột bắt buộc, và các dòng trùng nhau trong cùng file — mọi dòng trùng đều
  lỗi, vì không biết dòng nào đúng.

Mỗi dòng vào đúng một nhóm, xét theo thứ tự: (1) họ tên hoặc ngày sinh trống, đọc không được
→ Lỗi; (2) trùng một Đoàn sinh đã có → Đã có; (3) trùng một dòng khác trong file mà dòng đó
chưa vào "Đã có" → Lỗi; (4) lỗi khác ở cột bắt buộc → Lỗi; (5) còn lại → Sẽ thêm.

Bản xem trước cũng liệt kê các Đội/Chúng/Đàn sẽ được tạo.

**Dòng đã thêm kèm cảnh báo** (vd. bỏ một ô bậc, "Chưa xếp") thì nhập lại file đã sửa sẽ
không sửa được, vì người đó đã "Đã có". Phần còn thiếu phải sửa trong ứng dụng (spec 001);
màn hình kết quả nói rõ điều này.

**Trùng** (PO, 06/12/2026): cùng họ tên (so tên) và cùng ngày sinh; nếu một bên chỉ biết năm
sinh thì so cùng năm sinh.

### Quyền
Chỉ Thường vụ được nhập (giống quyền thêm Đoàn sinh, tạo Đội/Chúng/Đàn ở spec 001). Đoàn
sinh nhập vào luôn thuộc đơn vị của người nhập, lấy từ phiên đăng nhập, không bao giờ từ nội
dung file (ADR 0006).

## User stories
- Là Thư ký (Thường vụ), tôi muốn chép danh bộ Excel / Google Sheets hiện có vào file mẫu
  rồi nhập vào ứng dụng, để không phải gõ lại từng Đoàn sinh và quá trình tu học của họ.
- Là Thư ký, tôi muốn xem trước dòng nào sẽ được thêm, dòng nào lỗi và vì sao, để sửa file
  hoặc nhập tay những người còn thiếu.
- Là Thư ký, tôi muốn sửa các dòng lỗi trong file rồi nhập lại mà không bị thêm trùng những
  người đã nhập.
- Là Thư ký, tôi muốn nhập được Đoàn sinh mà danh sách cũ chỉ ghi năm sinh.

## Tiêu chí chấp nhận
Quyền, cách ly
- [ ] KHI người không thuộc Thường vụ mở chức năng nhập hoặc gửi yêu cầu nhập trực tiếp
  không qua giao diện THÌ bị từ chối; giao diện không hiện chức năng nhập cho họ.
- [ ] KHI Thường vụ của đơn vị A nhập một file THÌ mọi Đoàn sinh, quá trình tu học,
  Đội/Chúng/Đàn được thêm đều thuộc đơn vị A; chỉ ghép với Đoàn, nhóm của đơn vị A và chỉ so
  trùng với Đoàn sinh của đơn vị A; không có cách nào (kể cả sửa yêu cầu gửi lên) để thêm
  vào, đọc hay so với dữ liệu của đơn vị B (ADR 0006).
- [ ] KHI người dùng của đơn vị B (kể cả Thường vụ) thử mở bản xem trước hoặc xác nhận một
  lần nhập của đơn vị A (vd. sửa đường dẫn) THÌ bị từ chối và không thấy nội dung nào.

File mẫu, file
- [ ] KHI bấm tải file mẫu THÌ nhận file `.xlsx` có đúng các cột của bảng "File mẫu" ở dòng 1
  và trang tính "Hướng dẫn"; nhập lại chính file mẫu đó, đã điền, thì không có lỗi về cột.
- [ ] KHI chọn file `.xlsx`, hoặc `.csv` UTF-8 ngăn bằng dấu phẩy hay chấm phẩy, có chữ có
  dấu THÌ bản xem trước hiện đúng chữ có dấu.
- [ ] KHI chọn file `.csv` không phải UTF-8 THÌ bị từ chối kèm hướng dẫn lưu bằng "CSV
  UTF-8".
- [ ] KHI chọn file dạng khác (vd. `.xls`, `.pdf`), file hỏng, file quá 5 MB, hoặc có quá
  1.000 dòng có dữ liệu THÌ được báo lý do bằng tiếng Việt và không Đoàn sinh nào được thêm;
  với `.xls` thì được hướng dẫn lưu lại thành `.xlsx`.
- [ ] KHI file có 1.000 dòng trống (như trang tính mới của Google Sheets) và 50 dòng có dữ
  liệu THÌ nhập được.
- [ ] KHI tên cột viết hoa, không dấu, thừa khoảng trắng, hoặc đổi thứ tự cột THÌ vẫn nhận
  đúng cột.
- [ ] KHI file thiếu cột bắt buộc (Họ và tên, Ngày sinh, Giới tính, Đoàn) hoặc có một cột hai
  lần THÌ không đi tiếp được và thấy rõ cột nào.
- [ ] KHI file có cột ngoài file mẫu (vd. địa chỉ) THÌ bản xem trước ghi cột đó bị bỏ qua, và
  sau khi nhập không có giá trị nào của cột đó trong ứng dụng.

Đọc giá trị
- [ ] KHI ô ngày là ngày Excel, hoặc chữ `15/8/2012`, `15-08-2012`, `15.08.2012`, `2012-08-15`
  THÌ đọc là 15 tháng 8 năm 2012 và bản xem trước ghi "15 tháng 8 năm 2012"; KHI là chữ dạng
  khác hoặc năm 2 chữ số THÌ giá trị đó đọc không được.
- [ ] KHI giới tính là "nam", "NỮ", "nu" THÌ đọc đúng; giá trị khác THÌ dòng đó lỗi.
- [ ] KHI tên Đoàn so tên khớp một Đoàn của đơn vị (vd. "oanh vũ" với "Oanh Vũ") THÌ ghép vào
  Đoàn đó; KHI không khớp (kể cả "Oanh Vu" khi Đoàn tên "Oanh Vũ") THÌ dòng đó lỗi và nêu tên
  Đoàn trong file.
- [ ] KHI ô số điện thoại là 912345678, `0912 345 678` hoặc `+84912345678` THÌ lưu là
  `0912345678`; KHI ô ghi hai số hoặc không ra 10 chữ số bắt đầu bằng 0 THÌ Đoàn sinh vẫn
  được thêm, số điện thoại để trống, có cảnh báo.
- [ ] KHI cột bắt buộc trống, đọc không được hoặc phạm quy tắc lưu của spec 001 (vd. ngày sinh
  ở tương lai) THÌ dòng đó lỗi, kèm số dòng và lý do; tuổi ngoài độ tuổi ngành THÌ chỉ cảnh
  báo, vẫn thêm.
- [ ] KHI ngày gia nhập hoặc ngày phát nguyện đọc không được, ở tương lai hoặc trước ngày sinh
  THÌ Đoàn sinh vẫn được thêm, không có ngày đó, kèm cảnh báo; KHI ngày phát nguyện trước ngày
  gia nhập THÌ không có cả hai ngày, kèm cảnh báo.
- [ ] KHI dòng có mọi cột đều trống THÌ bị bỏ qua, không hiện là lỗi.

Đội / Chúng / Đàn
- [ ] KHI tên nhóm so tên khớp một nhóm trong Đoàn (vd. "đội 1" với "Đội 1") và hợp giới tính
  THÌ xếp vào nhóm đó, không tạo nhóm mới; KHI file có "Đàn Hoa" và "Đàn Hòa" chưa có THÌ hai
  Đàn được tạo.
- [ ] KHI tên nhóm chưa có trong một Đoàn ngành Đồng THÌ khi xác nhận, một Đàn tên đó được tạo
  và mọi dòng ghi nhóm đó được xếp vào.
- [ ] KHI tên nhóm chưa có trong một Đoàn ngành Thiếu hay Thanh VÀ mọi dòng "Sẽ thêm" ghi nhóm
  đó là nam (nữ) THÌ khi xác nhận, một Đội (Chúng) tên đó được tạo và các dòng đó được xếp
  vào; dòng lỗi hoặc "Đã có" không được tính; KHI các dòng "Sẽ thêm" có cả nam và nữ THÌ không
  tạo nhóm, các dòng đó vào "Chưa xếp" có cảnh báo.
- [ ] KHI tên nhóm khớp một nhóm có sẵn nhưng không hợp giới tính THÌ Đoàn sinh vào "Chưa xếp"
  có cảnh báo.
- [ ] KHI xem trước THÌ thấy danh sách nhóm sẽ được tạo; KHI hủy THÌ không nhóm nào được tạo.

Quá trình tu học
- [ ] KHI ô bậc (vd. "Hướng Thiện") có ngày THÌ Đoàn sinh có dòng bậc học đó với ngày lên bậc
  đó; bậc hiện tại là bậc có ngày gần nhất (spec 001).
- [ ] KHI ô trại (vd. "Tuyết Sơn") có năm THÌ Đoàn sinh có dòng trại đó với năm đó; trúng
  cách khi ô "… trúng cách" là "Có" (so lỏng), không trúng cách khi trống hoặc "Không".
- [ ] KHI ô bậc hoặc trại đọc không được hoặc phạm quy tắc spec 001 (vd. ngày lên bậc trước
  ngày sinh), hoặc ô "… trúng cách" là "Có" mà ô năm trống THÌ dòng tu học đó không được thêm,
  Đoàn sinh vẫn được thêm, và bản xem trước có cảnh báo nêu ô nào.

Chỉ biết năm sinh (đổi spec 001)
- [ ] KHI ô ngày sinh là năm từ 1900 đến năm hiện tại (ô số hoặc chữ, vd. `2012`) THÌ Đoàn sinh
  được thêm với "chỉ biết năm sinh", và mọi nơi hiện ngày sinh ghi "2012", không ghi ngày,
  tháng; KHI năm ngoài khoảng đó THÌ dòng lỗi.
- [ ] KHI thêm hoặc sửa Đoàn sinh bằng spec 001 THÌ chọn được "chỉ biết năm sinh" và chỉ nhập
  năm; hồ sơ chỉ biết năm sinh sửa và lưu được mà không phải nhập đủ ngày; đổi sang ngày đủ
  được.
- [ ] KHI chỉ biết năm sinh VÀ một ngày khác trong hồ sơ hoặc quá trình tu học có năm nhỏ hơn
  năm sinh THÌ không lưu được (nhập file: như các lỗi ở trên); cùng năm hoặc lớn hơn thì được.

Trùng
- [ ] KHI đơn vị đã có Đoàn sinh cùng họ tên (không phân biệt hoa thường, khoảng trắng thừa)
  và cùng ngày sinh — hoặc cùng năm sinh nếu một bên chỉ biết năm sinh — kể cả đã nghỉ, đã
  chuyển đi THÌ dòng đó vào nhóm "Đã có, bỏ qua" và hồ sơ cũ không đổi.
- [ ] KHI "Đức" có trong ứng dụng và file có "Duc" cùng ngày sinh THÌ "Duc" không bị coi là
  trùng; KHI "Nguyễn Thị Hoà" có trong ứng dụng và file có "Nguyễn Thị Hòa" (hoặc cùng chữ
  nhưng gõ bằng Unicode tổ hợp) cùng ngày sinh THÌ là trùng.
- [ ] KHI một dòng vừa trùng một Đoàn sinh đã có vừa trùng một dòng khác trong file THÌ cả hai
  dòng vào "Đã có"; mỗi dòng chỉ được tính ở một nhóm (thứ tự ở "Xem trước, lỗi, trùng").
- [ ] KHI hai dòng trở lên trong file trùng nhau (theo cách trên) THÌ mọi dòng đó lỗi "Trùng
  với dòng …".

Xem trước, xác nhận, hủy
- [ ] KHI xem trước THÌ thấy số dòng của mỗi nhóm (Sẽ thêm / Đã có / Lỗi), từng dòng với giá
  trị đã đọc và cảnh báo; chưa có gì được lưu.
- [ ] KHI xác nhận THÌ mọi dòng "Sẽ thêm", quá trình tu học của họ và các nhóm mới được thêm
  cùng lúc và hiện trong danh sách Đoàn sinh (spec 001) với trạng thái "Đang sinh hoạt"; nếu
  có trục trặc giữa chừng THÌ không gì được thêm và người dùng được báo.
- [ ] KHI xác nhận xong THÌ thấy "Đã thêm N Đoàn sinh", danh sách các dòng không được thêm
  kèm lý do, danh sách các dòng đã thêm kèm cảnh báo, và lời nhắc rằng phần bị bỏ của các
  dòng đã thêm phải sửa trong ứng dụng, nhập lại file sẽ không sửa được; rời màn hình này thì
  các danh sách đó không còn.
- [ ] KHI giữa lúc xem trước và lúc xác nhận dữ liệu của đơn vị đổi (vd. Thường vụ khác thêm
  đúng người đó, tạo nhóm cùng tên, đổi tên hoặc xóa Đoàn, hoặc cùng file được nhập ở thẻ
  khác) THÌ khi xác nhận, ứng dụng kiểm tra lại; nếu kết quả khác bản xem trước THÌ không gì
  được thêm và người dùng thấy bản xem trước mới.
- [ ] KHI bấm xác nhận hai lần, hoặc nhập lại đúng file đó THÌ không có Đoàn sinh, dòng tu
  học hay nhóm nào bị thêm trùng.
- [ ] KHI hủy ở bất kỳ bước nào THÌ không gì được thêm và dữ liệu của lần nhập bị xóa ngay.

Giữ dữ liệu càng ít càng tốt (`docs/constitution.md` VI)
- [ ] KHI đã đọc xong file (hiện bản xem trước) THÌ file gốc bị xóa; từ đó ứng dụng chỉ giữ
  giá trị các cột của file mẫu.
- [ ] KHI lần nhập đã xác nhận (và đã rời màn hình kết quả) hoặc đã hủy THÌ không còn dữ liệu
  nào của lần nhập ngoài những gì đã thêm; KHI bỏ dở (đóng trang) THÌ bị xóa trong vòng 24
  giờ.
- [ ] File gốc và dữ liệu của lần nhập đang dở không được đưa vào bản sao lưu (backup), và
  nội dung của chúng (tên, ngày sinh, số điện thoại…) không xuất hiện trong nhật ký (log).

Giao diện
- [ ] Mọi chữ bằng tiếng Việt, kể cả file mẫu; dùng được trên màn hình rộng 360px (tải file
  mẫu, chọn file, xem trước); mọi nút bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Nhập từ danh sách trên giấy (nhập tay bằng spec 001).
- Ghép cột theo file riêng của từng đơn vị (dùng file mẫu; làm sau nếu đơn vị cần).
- Kết nối trực tiếp tài khoản Google, đọc Google Sheets bằng đường link.
- File `.xls` (Excel đời cũ), `.ods`; dán dữ liệu vào ô chữ.
- Cập nhật hồ sơ đã có từ file (chỉ thêm người mới).
- Ngày trúng cách thi khảo sát; một trại dự nhiều lần (file mẫu có một cột cho mỗi trại;
  thêm tay bằng spec 001); vai trò trưởng/phó; trạng thái nghỉ/chuyển đi.
- Tạo Đoàn khi nhập (Đoàn lập khi tạo đơn vị, spec 002).
- Sửa từng dòng lỗi ngay trên màn hình xem trước (sửa file rồi nhập lại, hoặc thêm tay).
- Hoàn tác cả một lần nhập (PO, 06/12/2026: không làm).
- Nhập Huynh trưởng; xuất file.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Các tiêu chí trên đang viết theo đề xuất.

1. **Chỉ biết năm sinh** (đổi spec 001; nếu không, hồ sơ nhập vào sẽ không sửa, lưu được):
   - (a) Đề xuất: lưu 01/01 của năm kèm dấu "chỉ biết năm sinh", hiện là "2012". Vẫn một ô
     ngày sinh, nên so ngày, sắp xếp, tính tuổi như cũ; chỉ chỗ hiện và chỗ so "trước ngày
     sinh" phải xem dấu.
   - (b) Thêm một ô "năm sinh" riêng, ngày sinh để trống. Rõ nghĩa hơn, nhưng mọi chỗ dùng
     ngày sinh (tuổi, sắp xếp, so trùng, so ngày) phải xử lý hai trường hợp.
   PO chọn (a) hay (b)? Khi PO duyệt, spec 001 được sửa theo trong cùng PR.
2. **Quá trình tu học trong file mẫu:** đề xuất mỗi Đoàn sinh một dòng, mỗi bậc một cột (ghi
   ngày lên bậc), mỗi trại hai cột (năm, trúng cách Có/Không) — 28 cột, phần lớn để trống.
   Phương án khác: một trang tính riêng "Tu học", mỗi bậc/trại một dòng (gọn hơn nhưng phải
   ghi lại họ tên, ngày sinh để nối với Đoàn sinh — khó hơn với người ít dùng Excel).
   Ngày lên bậc, ngày gia nhập, ngày phát nguyện chỉ có năm thì đang bị bỏ kèm cảnh báo; có cần
   nhận cả năm như ngày sinh không?
3. **`.xls`:** PO trả lời "Maybe". Đề xuất chưa nhận, chỉ hướng dẫn lưu lại thành `.xlsx`
   (Excel nào cũng làm được); nhận thêm nếu đơn vị phàn nàn. Được không?
4. **File mẫu thay cho tự ghép cột?** Ở câu 2 PO đồng ý "tự ghép theo tên cột, người dùng sửa";
   ở câu 11 PO đề xuất file mẫu, không đoán tên cột. Spec này đang chỉ dùng file mẫu (đơn giản
   hơn), tự ghép cột để sau. PO xác nhận?
