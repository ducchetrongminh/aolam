# Spec 003: Import members from Excel/Google Sheets (Nhập danh sách Đoàn sinh từ Excel/Google Sheets)

Trạng thái: Implemented
Sửa đổi 12/12/2026 (spec 009, PO): cột trại huấn luyện nhận ngày (ô chỉ ghi năm vẫn đọc là 01/01, kèm cảnh báo). Phê duyệt: khi PO merge PR của spec 009.
Phê duyệt: 06/12/2026, https://github.com/ducchetrongminh/aolam/pull/7
Sửa đổi: 08/12/2026 — bỏ "ngày chỉ biết năm" (spec 001): ô chỉ ghi năm được đọc là 01/01 của năm đó, kèm
cảnh báo. Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/43.
Sửa đổi: 08/12/2026 — thay ví dụ X/Y ở "Trùng" (còn sót từ "ngày chỉ biết năm"). Phê duyệt sửa
đổi: khi PO merge PR của plan 003.
Sửa đổi: 08/12/2026 — mỗi file tối đa 100 dòng có dữ liệu (trước là 1.000), để chạy được trên gói
miễn phí của máy chủ (PO, 08/12/2026, khi làm task T1; đơn vị lớn hơn chia thành nhiều file).
Sửa đổi: 08/12/2026 — ứng dụng không lưu lần nhập: tải lại trang, rời trang hay hủy thì về lại trang
nhập từ đầu, chọn file lại; bỏ "chỉ người bắt đầu thấy", "xóa trong vòng 24 giờ" và trang "lần nhập
không còn" (PO, 08/12/2026, khi duyệt mock-up task T3; ADR 0012, mục Sửa đổi).
Liên quan: https://github.com/ducchetrongminh/aolam/issues/5; spec 001 (hồ sơ Đoàn sinh,
quá trình tu học, quyền); ADR 0006 (cách ly dữ liệu giữa các đơn vị);
`docs/constitution.md` VI.
Phụ thuộc: spec 001 và spec 002 (Approved). Các Đoàn được nhập ngay khi tạo đơn vị (spec 002,
sửa đổi trong PR này; PO, 06/12/2026), tạo thêm bằng spec 001. Như spec 002, không dùng với dữ liệu thật trước khi spec trang giới
thiệu và điều khoản dữ liệu xong (đơn vị là bên kiểm soát dữ liệu theo Luật 91/2025/QH15, Nghị
định 356/2025/NĐ-CP — ADR 0006) — nhập file là lúc dữ liệu trẻ em vào nhiều nhất.

## Tại sao
Các đơn vị đang giữ danh sách Đoàn sinh trên giấy, Excel hoặc Google Sheets (PO, 06/12/2026).
Nhập tay lại khoảng 50 người mỗi đơn vị thì tốn công và dễ sai. PO xác nhận cần chuyển dữ
liệu cũ (spec 001, "Ngoài phạm vi"). Danh sách trên giấy vẫn nhập tay bằng spec 001.

## Cái gì
Người quản lý (Thường vụ, Quản trị viên — spec 002) tải **file mẫu** của ứng dụng, chép danh
sách cũ của đơn vị vào đúng các cột của
file mẫu (bằng Excel hoặc Google Sheets), rồi tải file lên. Ứng dụng hiện từng dòng sẽ được
thêm, dòng nào bị lỗi và vì sao; người dùng xác nhận thì Đoàn sinh hợp lệ được thêm vào đơn
vị, kèm quá trình tu học, theo đúng các quy tắc của spec 001. Đội/Chúng/Đàn chưa có thì được
tạo khi nhập. Có thể nhập nhiều lần: người đã có trong ứng dụng thì bỏ qua (PO, 06/12/2026).

Vì sao dùng file mẫu: mỗi đơn vị đặt tên cột khác nhau, và PO yêu cầu không đoán tên cột, giữ
đơn giản và thông dụng (PO, 06/12/2026). Chỉ dùng file mẫu, không tự ghép cột (PO, 06/12/2026).

### File mẫu
Một file `.xlsx`, trang tính "Đoàn sinh" có dòng 1 là tên cột, mỗi dòng sau là một Đoàn sinh;
trang tính "Hướng dẫn" ghi nghĩa từng cột, cột nào bắt buộc, giá trị được dùng (bậc, trại,
cách ghi ngày). Màn hình nhập có nút tải file mẫu và hướng dẫn dùng với Google Sheets (mở file
mẫu bằng Google Sheets, điền, rồi **Tệp → Tải xuống** dạng `.xlsx` hoặc `.csv`).

| Cột | Bắt buộc | Giá trị |
|---|---|---|
| Họ và tên | Có | Chữ |
| Pháp danh | Không | Chữ |
| Ngày sinh | Có | Ngày, hoặc chỉ năm — xem "Ô chỉ ghi năm" |
| Giới tính | Có | Nam / Nữ |
| Đoàn | Có | Tên một Đoàn đã có của đơn vị |
| Đội / Chúng / Đàn | Không | Tên Đội, Chúng hoặc Đàn; chưa có thì được tạo |
| Ngày gia nhập | Không | Ngày, hoặc chỉ năm |
| Ngày phát nguyện | Không | Ngày, hoặc chỉ năm |
| Họ tên phụ huynh | Không | Chữ |
| Số điện thoại phụ huynh | Không | Số điện thoại |
| Mở Mắt, Cánh Mềm, Chân Cứng, Tung Bay, Hướng Thiện, Sơ Thiện, Trung Thiện, Chánh Thiện, Hòa, Minh, Kiến, Trực (12 cột) | Không | Ngày lên bậc đó, hoặc chỉ năm (`NQ V.24`) |
| Tuyết Sơn, Anoma – Ni Liên, Tu Đạt Đa – Tỳ Xá Khư (3 cột) | Không | Ngày dự trại, hoặc chỉ năm (`NQ V.25`) |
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
  thấy nếu file ghi theo kiểu tháng trước. Ô (số hoặc chữ, không phải ô ngày của Excel) chỉ
  ghi một năm từ 1900 đến năm hiện tại, vd. `2012`, được đọc là **01/01 của năm đó** (xem "Ô chỉ ghi năm"). Ô ngày của Excel
  trước năm 1910 thì coi là đọc không được: gõ `2012` vào ô định dạng ngày, Excel lưu thành
  04/07/1905. Các cột ngày, bậc trong file mẫu để định dạng chữ (Text) để tránh việc này.
- **Giới tính:** "Nam" hoặc "Nữ", so lỏng.
- **Đoàn:** so tên với các Đoàn của đơn vị; phải khớp đúng một Đoàn (không khớp, hoặc khớp nhiều
  Đoàn như "Đoàn 1" và "đoàn 1", thì dòng lỗi).
- **Đội/Chúng/Đàn:** so tên với các Đội/Chúng/Đàn trong Đoàn của dòng đó.
  - Khớp một Đội/Chúng/Đàn và hợp giới tính (Đội nam, Chúng nữ, Đàn ai cũng được — spec 001) thì
    xếp vào đó.
  - Không khớp Đội/Chúng/Đàn nào thì **tạo mới** (PO, 06/12/2026), tên lấy như ở dòng đầu tiên
    ghi tên đó: Đoàn ngành Đồng tạo Đàn; Đoàn ngành Thiếu, Thanh tạo Đội nếu Đoàn Nam, Chúng
    nếu Đoàn Nữ (chỉ khi có ít nhất một dòng "Sẽ thêm" hợp giới tính); Đoàn Chung thì tạo Đội nếu mọi dòng "Sẽ thêm" ghi tên đó là nam, Chúng nếu
    đều là nữ. Chỉ tính các dòng "Sẽ thêm"; tên không có dòng "Sẽ thêm" nào thì không tạo.
  - Còn lại (khớp nhiều Đội/Chúng/Đàn, không hợp giới tính, Đội/Chúng mới có cả nam và nữ ở Đoàn Chung ngành
    Thiếu, Thanh) thì Đoàn sinh vẫn được thêm, vào mục "Chưa xếp", kèm cảnh báo.
- **Giới tính khác Đoàn** (nữ ở Đoàn Nam, nam ở Đoàn Nữ — spec 001): Đoàn sinh vẫn được thêm,
  kèm cảnh báo.
- **Số điện thoại phụ huynh:** bỏ khoảng trắng, dấu chấm, gạch; 9 chữ số không có số 0 ở đầu
  (Excel hay làm mất số 0) thì thêm số 0; `+84…` đổi thành `0…`. Kết quả phải là 10 chữ số
  bắt đầu bằng 0; không thì bỏ trống số này, kèm cảnh báo.
- **Bậc, trại:** mỗi ô có giá trị thành một dòng trong quá trình tu học (spec 001). Ô "…
  trúng cách" ghi "Có" mà ô năm của trại đó trống thì không có dòng trại, kèm cảnh báo.
- **Cột bắt buộc** (Họ và tên, Ngày sinh, Giới tính, Đoàn) trống, đọc không được hoặc phạm
  quy tắc của spec 001 thì **dòng lỗi**.
- **Cột không bắt buộc** (ngày gia nhập, ngày phát nguyện, số điện thoại, bậc, trại…) đọc
  không được hoặc phạm quy tắc của spec 001 (ngày ở tương lai, trước ngày sinh, giá trị trúng cách lạ) thì **bỏ giá trị đó** (với bậc, trại: bỏ dòng tu học
  đó), kèm cảnh báo nêu ô nào; Đoàn sinh vẫn được thêm. Ngày phát nguyện trước ngày gia nhập
  thì bỏ cả hai ngày.
- Dòng mà mọi cột trong file mẫu đều trống thì bỏ qua, không tính là lỗi.

### Ô chỉ ghi năm (đổi spec 001, PO 08/12/2026)
Danh sách cũ có thể chỉ ghi năm. Spec 001 không còn "ngày chỉ biết năm": mọi ngày là ngày đủ. Ô
chỉ ghi năm được đọc là **01/01 của năm đó**; bản xem trước ghi ngày bằng chữ ("1 tháng 1 năm
2012") kèm cảnh báo "chỉ ghi năm, lấy ngày 1/1" để người dùng thấy và sửa sau nếu biết ngày.

### Xem trước, lỗi, trùng
Trước khi lưu, ứng dụng hiện từng dòng với giá trị đã đọc được và xếp mỗi dòng vào một
trong ba nhóm:
- **Sẽ thêm**, có thể kèm cảnh báo (tuổi ngoài độ tuổi ngành, giới tính khác Đoàn, "Chưa
  xếp", giá trị không bắt buộc bị bỏ);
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

**Trùng** (PO, 06/12/2026): cùng họ tên (so tên) và cùng ngày sinh.

### Quyền
Chỉ Thường vụ và Quản trị viên được nhập (giống quyền thêm Đoàn sinh, tạo Đội/Chúng/Đàn ở spec
001). Một Huynh trưởng có thể thuộc nhiều đơn vị (spec 002): lần nhập thuộc đơn vị đang mở trên
trang nhập; mỗi yêu cầu, máy chủ kiểm tra người đó còn đang sinh hoạt và còn quyền ở chính đơn
vị đó (ADR 0006). Đơn vị không bao giờ lấy từ nội
dung file (ADR 0006).

## User stories
- Là Thư ký (Thường vụ), tôi muốn chép danh bộ Excel / Google Sheets hiện có vào file mẫu
  rồi nhập vào ứng dụng, để không phải gõ lại từng Đoàn sinh và quá trình tu học của họ.
- Là Thư ký, tôi muốn xem trước dòng nào sẽ được thêm, dòng nào lỗi và vì sao, để sửa file
  hoặc nhập tay những người còn thiếu.
- Là Thư ký, tôi muốn sửa các dòng lỗi trong file rồi nhập lại mà không bị thêm trùng những
  người đã nhập.
- Là Thư ký, tôi muốn nhập được Đoàn sinh mà danh sách cũ chỉ ghi năm (năm sinh, năm lên
  bậc…).

## Tiêu chí chấp nhận
Quyền, cách ly
- [ ] KHI người không thuộc Thường vụ, không phải Quản trị viên mở chức năng nhập hoặc gửi yêu
  cầu nhập trực tiếp
  không qua giao diện THÌ bị từ chối; giao diện không hiện chức năng nhập cho họ.
- [ ] KHI người quản lý đang mở đơn vị A nhập một file THÌ mọi Đoàn sinh, quá trình tu học,
  Đội/Chúng/Đàn được thêm đều thuộc đơn vị A; chỉ ghép với Đoàn, Đội/Chúng/Đàn của đơn vị A và chỉ so
  trùng với Đoàn sinh của đơn vị A; không có cách nào (kể cả sửa yêu cầu gửi lên) để thêm
  vào, đọc hay so với dữ liệu của đơn vị B, kể cả khi chính họ cũng là người quản lý của B
  (ADR 0006).
- [ ] KHI người không đang sinh hoạt ở đơn vị A (kể cả người quản lý của đơn vị B) gửi file hoặc
  gửi yêu cầu xác nhận nhập vào đơn vị A (vd. sửa đường dẫn) THÌ bị từ chối như ở mọi trang của
  đơn vị A, không gì được thêm (spec 002).
- [ ] KHI người quản lý bắt đầu nhập ở đơn vị A, rồi mở đơn vị B ở thẻ khác, rồi quay lại xác nhận
  ở trang của A THÌ Đoàn sinh vào A, không bao giờ vào B (spec 002).
- [ ] KHI người nhập bị đổi sang "Đã nghỉ", bị gỡ chức vụ Thường vụ hoặc quyền Quản trị viên giữa
  lúc xem trước và lúc xác nhận, để không còn là Thường vụ hay Quản trị viên, THÌ xác nhận bị
  từ chối, không gì được thêm (spec 002).

File mẫu, file
- [ ] KHI đơn vị không còn Đoàn nào (vd. đã xóa hết ở spec 001) và người quản lý mở chức năng
  nhập THÌ thấy lời nhắc tạo các Đoàn trước (spec 001), kèm nút tới trang tạo Đoàn.
- [ ] KHI bấm tải file mẫu THÌ nhận file `.xlsx` có đúng các cột của bảng "File mẫu" ở dòng 1
  và trang tính "Hướng dẫn"; nhập lại chính file mẫu đó, đã điền, thì không có lỗi về cột.
- [ ] KHI chọn file `.xlsx`, hoặc `.csv` UTF-8 ngăn bằng dấu phẩy hay chấm phẩy, có chữ có
  dấu THÌ bản xem trước hiện đúng chữ có dấu.
- [ ] KHI chọn file `.csv` không phải UTF-8 THÌ bị từ chối kèm hướng dẫn lưu bằng "CSV
  UTF-8".
- [ ] KHI chọn file dạng khác (vd. `.xls`, `.pdf`), file hỏng, file quá 5 MB, hoặc có quá
  100 dòng có dữ liệu THÌ được báo lý do bằng tiếng Việt và không Đoàn sinh nào được thêm;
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
- [ ] KHI tên Đoàn so tên khớp một Đoàn của đơn vị (vd. "oanh vũ nam" với "Oanh Vũ Nam") THÌ
  ghép vào Đoàn đó; KHI không khớp (kể cả "Oanh Vu Nam" hay "Nam Oanh Vũ" khi Đoàn tên "Oanh Vũ
  Nam") THÌ dòng đó lỗi, nêu tên Đoàn trong file và liệt kê tên các Đoàn của
  đơn vị để sửa.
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
- [ ] KHI tên Đội/Chúng/Đàn so tên khớp một Đội/Chúng/Đàn trong Đoàn (vd. "đội 1" với "Đội 1") và hợp giới tính
  THÌ xếp vào đó, không tạo mới; KHI file có "Đàn Hoa" và "Đàn Hòa" chưa có THÌ hai
  Đàn được tạo.
- [ ] KHI tên Đàn chưa có trong một Đoàn ngành Đồng THÌ khi xác nhận, một Đàn tên đó được tạo
  và mọi dòng ghi tên đó được xếp vào.
- [ ] KHI tên Đội/Chúng chưa có trong một Đoàn Nam (Nữ) ngành Thiếu hay Thanh VÀ có ít nhất một dòng
  "Sẽ thêm" nam (nữ) ghi tên đó THÌ khi xác nhận, một Đội (Chúng) tên đó được tạo; dòng nam
  (nữ) được xếp vào, dòng khác giới tính vào "Chưa xếp" có cảnh báo. KHI mọi dòng đều khác giới
  tính THÌ không tạo, các dòng vào "Chưa xếp" có cảnh báo.
- [ ] KHI tên Đội/Chúng chưa có trong một Đoàn Chung ngành Thiếu hay Thanh VÀ mọi dòng "Sẽ thêm" ghi
  tên đó là nam (nữ) THÌ khi xác nhận, một Đội (Chúng) tên đó được tạo và các dòng đó được xếp
  vào; dòng lỗi hoặc "Đã có" không được tính; KHI các dòng "Sẽ thêm" có cả nam và nữ THÌ không
  tạo, các dòng đó vào "Chưa xếp" có cảnh báo.
- [ ] KHI dòng là nữ mà Đoàn là Đoàn Nam (hoặc nam ở Đoàn Nữ) THÌ Đoàn sinh vẫn được thêm, có
  cảnh báo; Đoàn Chung thì không cảnh báo.
- [ ] KHI tên Đội/Chúng/Đàn khớp một Đội/Chúng/Đàn có sẵn nhưng không hợp giới tính THÌ Đoàn sinh vào "Chưa xếp"
  có cảnh báo.
- [ ] KHI xem trước THÌ thấy danh sách Đội/Chúng/Đàn sẽ được tạo; KHI hủy THÌ không Đội/Chúng/Đàn nào được tạo.

Quá trình tu học
- [ ] KHI ô bậc (vd. "Hướng Thiện") có ngày THÌ Đoàn sinh có dòng bậc học đó với ngày lên bậc
  đó; bậc đang học là bậc có ngày lên bậc gần nhất (cùng ngày: bậc đứng sau), không có ngày thì bậc nhỏ nhất của
  ngành của Đoàn (spec 001).
- [ ] KHI ô trại (vd. "Tuyết Sơn") có ngày THÌ Đoàn sinh có dòng trại đó với ngày đó (ô chỉ ghi năm: 01/01, kèm cảnh báo); trúng
  cách khi ô "… trúng cách" là "Có" (so lỏng), không trúng cách khi trống hoặc "Không".
- [ ] KHI ô bậc hoặc trại đọc không được hoặc phạm quy tắc spec 001 (vd. ngày lên bậc trước
  ngày sinh), hoặc ô "… trúng cách" là "Có" mà ô ngày trống THÌ dòng tu học đó không được thêm,
  Đoàn sinh vẫn được thêm, và bản xem trước có cảnh báo nêu ô nào.

Ô chỉ ghi năm (đổi spec 001)
- [ ] KHI ô ngày sinh, ngày gia nhập, ngày phát nguyện hoặc ô bậc là năm từ 1900 đến năm hiện
  tại (ô số hoặc chữ, vd. `2012`) THÌ giá trị đó được đọc là 01/01 của năm đó, bản xem trước ghi
  "1 tháng 1 năm 2012" kèm cảnh báo, và sau khi nhập mọi nơi hiện đủ ngày 01/01/2012; KHI là năm
  ngoài khoảng đó THÌ giá trị đó đọc không được (ngày sinh: dòng lỗi; ngày khác: bỏ, kèm cảnh
  báo).
- [ ] KHI ô ngày của Excel (vd. 15/08/2012) THÌ vẫn là ngày đủ, không bị coi là năm; KHI ô ngày
  của Excel trước năm 1910 (vd. 04/07/1905) THÌ giá trị đó đọc không được.
- [ ] KHI mở file mẫu THÌ các cột ngày và bậc có định dạng chữ (Text), gõ `2012` vẫn là `2012`.

Trùng
- [ ] KHI đơn vị đã có Đoàn sinh cùng họ tên (không phân biệt hoa thường, khoảng trắng thừa)
  và cùng ngày sinh kể cả đã nghỉ, đã
  chuyển đi THÌ dòng đó vào nhóm "Đã có, bỏ qua" và hồ sơ cũ không đổi.
- [ ] KHI "Đức" có trong ứng dụng và file có "Duc" cùng ngày sinh THÌ "Duc" không bị coi là
  trùng; KHI "Nguyễn Thị Hoà" có trong ứng dụng và file có "Nguyễn Thị Hòa" (hoặc cùng chữ
  nhưng gõ bằng Unicode tổ hợp) cùng ngày sinh THÌ là trùng.
- [ ] KHI dòng X trùng một Đoàn sinh đã có và cũng trùng dòng Y trong file THÌ X vào "Đã có";
  Y chỉ vào "Đã có" nếu chính Y trùng một Đoàn sinh đã có, không thì Y được xét tiếp như thường.
  Vì ngày sinh luôn là ngày đủ, Y trùng X mà X trùng Đoàn sinh A thì Y cũng trùng A, nên Y cũng vào
  "Đã có"; quy tắc (3) chỉ xảy ra khi không dòng nào trong các dòng trùng nhau có trong ứng dụng.
  Mỗi dòng chỉ được tính ở một nhóm (thứ tự ở "Xem trước, lỗi, trùng").
- [ ] KHI hai dòng trở lên trong file trùng nhau (theo cách trên) THÌ mọi dòng đó lỗi "Trùng
  với dòng …".

Xem trước, xác nhận, hủy
- [ ] KHI xem trước THÌ thấy số dòng của mỗi nhóm (Sẽ thêm / Đã có / Lỗi), từng dòng với giá
  trị đã đọc và cảnh báo; chưa có gì được lưu.
- [ ] KHI xác nhận THÌ mọi dòng "Sẽ thêm", quá trình tu học của họ và các Đội/Chúng/Đàn mới được thêm
  cùng lúc và hiện trong danh sách Đoàn sinh (spec 001) với trạng thái "Đang sinh hoạt"; nếu
  có trục trặc giữa chừng THÌ không gì được thêm và người dùng được báo.
- [ ] KHI xác nhận xong THÌ thấy "Đã thêm N Đoàn sinh", danh sách các dòng không được thêm
  kèm lý do, danh sách các dòng đã thêm kèm cảnh báo, và lời nhắc rằng phần bị bỏ của các
  dòng đã thêm phải sửa trong ứng dụng, nhập lại file sẽ không sửa được; rời màn hình này thì
  các danh sách đó không còn.
- [ ] KHI giữa lúc xem trước và lúc xác nhận dữ liệu của đơn vị đổi (vd. người quản lý khác thêm
  đúng người đó, tạo Đội/Chúng/Đàn cùng tên, đổi tên hoặc xóa Đoàn, hoặc cùng file được nhập ở thẻ
  khác) THÌ khi xác nhận, ứng dụng kiểm tra lại; nếu kết quả khác bản xem trước THÌ không gì
  được thêm và người dùng thấy bản xem trước mới.
- [ ] KHI bấm xác nhận hai lần, hoặc nhập lại đúng file đó THÌ không có Đoàn sinh, dòng tu
  học hay Đội/Chúng/Đàn nào bị thêm trùng.
- [ ] KHI hủy ở bất kỳ bước nào THÌ không gì được thêm và về lại trang nhập.

Giữ dữ liệu càng ít càng tốt (`docs/constitution.md` VI)
- [ ] KHI đã đọc xong file (hiện bản xem trước) THÌ file gốc bị xóa; từ đó ứng dụng chỉ giữ
  giá trị các cột của file mẫu.
- [ ] Ứng dụng không lưu lần nhập trên máy chủ: KHI xác nhận (và đã rời màn hình kết quả), hủy,
  tải lại trang hay rời trang THÌ không còn dữ liệu nào của lần nhập ngoài những gì đã thêm;
  muốn nhập tiếp thì chọn file lại từ đầu.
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
- Tạo Đoàn khi nhập (Đoàn có từ lúc tạo đơn vị, spec 002; tạo thêm bằng spec 001).
- Sửa từng dòng lỗi ngay trên màn hình xem trước (sửa file rồi nhập lại, hoặc thêm tay).
- Hoàn tác cả một lần nhập (PO, 06/12/2026: không làm).
- Nhập Huynh trưởng; xuất file.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Không còn.

Đã trả lời (PO, 06/12/2026): nhập nhiều lần; trùng = họ tên + ngày sinh; có nhập quá trình tu
học (mỗi bậc một cột, mỗi trại hai cột); ô chỉ ghi năm đọc là 01/01 (sửa 08/12/2026); Đội/Chúng/Đàn tạo khi
nhập; nhận `.xlsx` và `.csv`, không nhận `.xls`; chỉ dùng file mẫu; không làm hoàn tác; giới hạn
5 MB, 100 dòng (sửa 08/12/2026, trước là 1.000), 24 giờ (bỏ 08/12/2026); phê duyệt sau spec 002 (spec 002 đã Approved);
Đoàn nhập ngay khi tạo đơn vị, điền sẵn 6 Đoàn, ít nhất một; người tạo
chọn được Đoàn trưởng hoặc Đoàn phó của một Đoàn lúc tạo (sửa spec 002 trong PR này); Đoàn
có giới tính Nam / Nữ / Chung, bắt buộc chọn; Đoàn sinh khác giới tính thì cảnh báo, vẫn lưu
(sửa spec 001, 002).
