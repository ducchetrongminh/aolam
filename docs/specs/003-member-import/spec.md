# Spec 003: Import members from Excel/Google Sheets (Nhập danh sách Đoàn sinh từ Excel/Google Sheets)

Trạng thái: Draft
Phê duyệt: —
Liên quan: https://github.com/ducchetrongminh/aolam/issues/5; spec 001 (hồ sơ Đoàn sinh,
quyền); ADR 0006 (cách ly dữ liệu giữa các đơn vị); `docs/constitution.md` VI.
Phụ thuộc: spec 001 (Approved) và spec 002 (đăng nhập, chức vụ — chưa viết). Cũng như spec
001, không đưa vào sử dụng trước khi spec 002 xong.

## Tại sao
Các đơn vị đang giữ danh sách Đoàn sinh trên giấy, Excel hoặc Google Sheets (PO, 06/12/2026).
Nhập tay lại khoảng 50 người mỗi đơn vị thì tốn công và dễ sai. PO xác nhận cần chuyển dữ
liệu cũ (spec 001, "Ngoài phạm vi"). Danh sách trên giấy vẫn nhập tay bằng spec 001.

## Cái gì
Thường vụ chọn một file Excel (hoặc file tải xuống từ Google Sheets), cho ứng dụng biết cột
nào là thông tin nào, xem trước từng dòng sẽ được thêm, dòng nào bị lỗi và vì sao, rồi xác
nhận. Ứng dụng thêm các Đoàn sinh hợp lệ vào đơn vị của người nhập, theo đúng các quy tắc
hồ sơ của spec 001. Có thể nhập nhiều lần: người đã có trong ứng dụng thì bỏ qua, không
thêm trùng. File gốc không được giữ lại sau khi nhập xong.

### File nhận được
- Excel `.xlsx` và `.csv` (UTF-8). Google Sheets: **Tệp → Tải xuống → Microsoft Excel
  (.xlsx)**; màn hình nhập có ghi hướng dẫn này.
- Một lần nhập lấy một trang tính (sheet); file nhiều trang thì chọn trang.
- Dòng tiêu đề (tên cột) không nhất thiết là dòng đầu (file hay có dòng tên đơn vị ở trên):
  ứng dụng đoán dòng tiêu đề, người dùng đổi được.

### Ghép cột
Ứng dụng tự ghép cột theo tên cột (không phân biệt hoa thường, có dấu hay không, khoảng
trắng thừa), người dùng xem và sửa từng cột trước khi tiếp tục. Cột không ghép thì bị bỏ
qua và **không được lưu** (file có thể có địa chỉ, trường học, CCCD… mà spec 001 không cho
lưu, `docs/constitution.md` VI).

| Thông tin (spec 001) | Ghép từ | Tên cột tự nhận (ví dụ) |
|---|---|---|
| Họ và tên | Một cột, hoặc hai cột Họ (và tên đệm) + Tên ghép lại cách một khoảng trắng | Họ và tên, Họ tên, Họ, Họ và tên đệm, Tên |
| Pháp danh | Một cột | Pháp danh |
| Ngày sinh | Một cột | Ngày sinh |
| Giới tính | Một cột: Nam / Nữ | Giới tính, Phái |
| Đoàn | Một cột, **hoặc** chọn một Đoàn cho cả file | Đoàn |
| Đội / Chúng / Đàn | Một cột | Đội, Chúng, Đàn |
| Ngày gia nhập | Một cột | Ngày gia nhập, Ngày vào |
| Ngày phát nguyện | Một cột | Ngày phát nguyện |
| Họ tên phụ huynh | Một cột | Phụ huynh, Họ tên phụ huynh, Cha mẹ |
| Số điện thoại phụ huynh | Một cột | Số điện thoại, SĐT, Điện thoại |

Không nhập: vai trò trưởng/phó Đội/Chúng/Đàn, trạng thái (mọi người nhập vào đều "Đang
sinh hoạt"), quá trình tu học. Các thông tin này sửa bằng spec 001 sau khi nhập.

### Đọc giá trị
- **Ngày:** ô ngày của Excel, hoặc chữ dạng ngày/tháng/năm (`15/8/2012`, `15-08-2012`,
  `15.08.2012`), năm phải đủ 4 chữ số. Luôn hiểu là ngày trước, tháng sau (cách viết Việt
  Nam). Dạng khác là lỗi.
- **Giới tính:** "Nam" hoặc "Nữ", không phân biệt hoa thường, có dấu hay không. Khác là lỗi.
- **Đoàn:** phải trùng tên (không phân biệt hoa thường, có dấu hay không) với một Đoàn đã có
  của đơn vị. Không có thì là lỗi; người dùng tạo Đoàn bằng spec 001 rồi nhập lại.
- **Đội/Chúng/Đàn:** phải trùng tên với một nhóm đã có trong Đoàn của dòng đó, và hợp giới
  tính (Đội nam, Chúng nữ, Đàn ai cũng được — spec 001). Không có hoặc không hợp thì Đoàn sinh
  vẫn được thêm, vào mục "Chưa xếp", kèm cảnh báo.
- **Số điện thoại:** giữ chữ số và dấu `+` ở đầu. Ô số 9 chữ số không có số 0 ở đầu (Excel
  hay làm mất số 0) thì thêm số 0.
- Dòng mà mọi cột đã ghép đều trống thì bỏ qua, không tính là lỗi.

### Xem trước, lỗi, trùng
Trước khi lưu, ứng dụng hiện từng dòng với giá trị đã đọc được (để thấy ngày, giới tính đọc
có đúng không) và xếp mỗi dòng vào một trong ba nhóm:
- **Sẽ thêm** (có thể kèm cảnh báo, như tuổi ngoài độ tuổi ngành hay "Chưa xếp" ở trên);
- **Đã có, bỏ qua:** đơn vị đã có Đoàn sinh cùng họ tên và ngày sinh (không phân biệt hoa
  thường và khoảng trắng thừa), kể cả người đã nghỉ, đã chuyển đi. Không cập nhật hồ sơ cũ;
- **Lỗi, không thêm:** kèm số dòng trong file và lý do bằng lời dễ hiểu (vd. "Dòng 12:
  thiếu ngày sinh"). Lỗi là mọi điều spec 001 không cho lưu (thiếu thông tin bắt buộc, ngày
  ở tương lai, ngày sai thứ tự…), cộng giá trị đọc không được, Đoàn chưa có, và dòng trùng
  họ tên + ngày sinh với một dòng phía trên trong cùng file.

### Quyền
Chỉ Thường vụ được nhập (giống quyền thêm Đoàn sinh ở spec 001). Đoàn sinh nhập vào luôn
thuộc đơn vị của người nhập, lấy từ phiên đăng nhập, không bao giờ từ nội dung file (ADR
0006).

## User stories
- Là Thư ký (Thường vụ), tôi muốn nhập danh bộ Excel / Google Sheets hiện có vào ứng dụng,
  để không phải gõ lại từng Đoàn sinh.
- Là Thư ký, tôi muốn xem trước dòng nào sẽ được thêm, dòng nào lỗi và vì sao, để sửa file
  hoặc nhập tay những người còn thiếu.
- Là Thư ký, tôi muốn nhập lại file đã sửa mà không bị thêm trùng những người đã nhập.
- Là Thư ký, tôi muốn tự chọn cột nào là thông tin nào, vì mỗi đơn vị đặt tên cột khác nhau.

## Tiêu chí chấp nhận
Quyền, cách ly
- [ ] KHI người không thuộc Thường vụ mở chức năng nhập hoặc gửi yêu cầu nhập trực tiếp
  không qua giao diện THÌ bị từ chối; giao diện không hiện chức năng nhập cho họ.
- [ ] KHI Thường vụ của đơn vị A nhập một file THÌ mọi Đoàn sinh được thêm đều thuộc đơn vị
  A, chỉ ghép được với Đoàn, Đội/Chúng/Đàn của đơn vị A, và chỉ so trùng với Đoàn sinh của
  đơn vị A; không có cách nào (kể cả sửa yêu cầu gửi lên) để thêm vào, đọc hay so với dữ
  liệu của đơn vị B (ADR 0006).
- [ ] KHI người dùng của đơn vị B (kể cả Thường vụ) thử mở bản xem trước hoặc xác nhận một
  lần nhập của đơn vị A (vd. sửa đường dẫn) THÌ bị từ chối và không thấy nội dung nào.

File
- [ ] KHI chọn file `.xlsx` hoặc `.csv` THÌ thấy danh sách cột của trang tính; file nhiều
  trang tính THÌ chọn được trang.
- [ ] KHI chọn file dạng khác (vd. `.xls`, `.pdf`), file hỏng, file quá 5 MB hoặc trang tính
  quá 1.000 dòng THÌ được báo lý do bằng tiếng Việt và không có gì được lưu; với `.xls` thì
  được hướng dẫn lưu lại thành `.xlsx`.
- [ ] KHI dòng tiêu đề không phải dòng đầu THÌ ứng dụng đoán đúng dòng có tên cột; người
  dùng đổi được dòng tiêu đề.
- [ ] KHI file `.csv` có chữ tiếng Việt có dấu (UTF-8) THÌ bản xem trước hiện đúng dấu.

Ghép cột
- [ ] KHI file có các cột tên như bảng "Ghép cột" (viết hoa, không dấu, thừa khoảng trắng
  đều được) THÌ các cột đó được ghép sẵn; người dùng đổi hoặc bỏ được từng cột.
- [ ] KHI chưa ghép Họ và tên (hoặc Họ + Tên), Ngày sinh, Giới tính, và chưa có Đoàn (cột
  hoặc chọn cho cả file) THÌ không đi tiếp được và thấy rõ còn thiếu gì.
- [ ] KHI ghép hai cột Họ và Tên THÌ họ tên lưu là "Họ Tên" cách đúng một khoảng trắng.
- [ ] KHI file có cột không ghép (vd. địa chỉ) THÌ sau khi nhập, không có giá trị nào của cột
  đó trong ứng dụng.

Đọc giá trị, xem trước
- [ ] KHI ô ngày là ngày Excel, hoặc chữ `15/8/2012`, `15-08-2012`, `15.08.2012` THÌ đọc là
  15 tháng 8 năm 2012; KHI là chữ dạng khác hoặc năm 2 chữ số THÌ dòng đó lỗi.
- [ ] KHI giới tính là "nam", "NỮ", "nu" THÌ đọc đúng; giá trị khác THÌ dòng đó lỗi.
- [ ] KHI tên Đoàn trong file trùng (không phân biệt hoa thường, dấu) với một Đoàn của đơn
  vị THÌ ghép vào Đoàn đó; KHI không trùng Đoàn nào THÌ dòng đó lỗi "Chưa có Đoàn …".
- [ ] KHI tên Đội/Chúng/Đàn không có trong Đoàn đó, hoặc không hợp giới tính THÌ dòng vẫn
  được thêm, vào "Chưa xếp", và bản xem trước có cảnh báo.
- [ ] KHI ô số điện thoại là số 9 chữ số (vd. 912345678) THÌ lưu là `0912345678`.
- [ ] KHI một dòng vi phạm bất kỳ quy tắc lưu nào của spec 001 (thiếu thông tin bắt buộc,
  ngày ở tương lai, ngày trước ngày sinh, ngày phát nguyện trước ngày gia nhập) THÌ dòng đó
  lỗi, kèm số dòng và lý do; tuổi ngoài độ tuổi ngành THÌ chỉ cảnh báo, vẫn thêm.
- [ ] KHI đơn vị đã có Đoàn sinh cùng họ tên và ngày sinh (kể cả đã nghỉ, đã chuyển đi) THÌ
  dòng đó vào nhóm "Đã có, bỏ qua" và hồ sơ cũ không đổi.
- [ ] KHI hai dòng trong file cùng họ tên và ngày sinh THÌ dòng đầu được thêm, dòng sau lỗi
  "Trùng với dòng …".
- [ ] KHI dòng có mọi cột đã ghép đều trống THÌ bị bỏ qua, không hiện là lỗi.
- [ ] KHI xem trước THÌ thấy số dòng của mỗi nhóm (Sẽ thêm / Đã có / Lỗi) và từng dòng với
  giá trị đã đọc; chưa có gì được lưu.

Xác nhận, hủy
- [ ] KHI xác nhận THÌ mọi dòng "Sẽ thêm" được thêm cùng lúc và hiện trong danh sách Đoàn sinh
  (spec 001) với trạng thái "Đang sinh hoạt"; nếu có trục trặc giữa chừng THÌ không dòng nào
  được thêm và người dùng được báo.
- [ ] KHI xác nhận xong THÌ thấy "Đã thêm N Đoàn sinh" và danh sách các dòng không được thêm
  kèm lý do.
- [ ] KHI bấm xác nhận hai lần, hoặc nhập lại đúng file đó THÌ không có Đoàn sinh nào bị thêm
  trùng.
- [ ] KHI hủy ở bất kỳ bước nào THÌ không có gì được lưu.

File gốc
- [ ] KHI lần nhập đã xác nhận hoặc hủy THÌ file gốc và bản xem trước bị xóa ngay; KHI bỏ dở
  (đóng trang) THÌ bị xóa trong vòng 24 giờ.
- [ ] Nội dung file (tên, ngày sinh, số điện thoại…) không xuất hiện trong nhật ký (log) của
  ứng dụng (`docs/constitution.md` VI).

Giao diện
- [ ] Mọi chữ bằng tiếng Việt; dùng được trên màn hình rộng 360px (chọn file, ghép cột, xem
  trước); mọi nút bấm được có vùng bấm ít nhất 44×44px.
- [ ] Màn hình chọn file có hướng dẫn tải Google Sheets về dạng `.xlsx`.

## Ngoài phạm vi
- Nhập từ danh sách trên giấy (nhập tay bằng spec 001).
- Kết nối trực tiếp tài khoản Google, đọc Google Sheets bằng đường link.
- File `.xls` (Excel đời cũ), `.ods`, dán dữ liệu vào ô chữ.
- Cập nhật hồ sơ đã có từ file (chỉ thêm người mới).
- Nhập quá trình tu học (bậc học, trại), vai trò trưởng/phó, trạng thái nghỉ/chuyển đi.
- Tự tạo Đoàn hay Đội/Chúng/Đàn chưa có.
- Sửa từng dòng lỗi ngay trên màn hình xem trước (sửa file rồi nhập lại, hoặc thêm tay).
- Hoàn tác cả một lần nhập (xóa từng người bằng spec 001).
- Nhập Huynh trưởng; xuất file.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Mỗi câu có đề xuất; các tiêu chí trên đang viết theo đề xuất.

1. **Nhập một lần hay nhiều lần?** Đề xuất: nhiều lần, chỉ thêm người mới; người trùng họ
   tên + ngày sinh thì bỏ qua, không cập nhật (tránh ghi đè chỗ đã sửa trong ứng dụng).
   Phương án khác: chỉ nhập một lần khi đơn vị mới bắt đầu.
2. **Ghép cột:** đề xuất tự ghép theo tên cột, người dùng xem và sửa. Phương án khác: chỉ tự
   ghép (nhanh hơn nhưng sai khi tên cột lạ), hoặc bắt dùng file mẫu của ứng dụng.
3. **Quá trình tu học (bậc, trại):** đề xuất không nhập ở spec này. Spec 001 bắt buộc ngày
   lên bậc, trong khi danh sách cũ thường chỉ ghi bậc. Nếu cần, có thể nhập "bậc hiện tại"
   kèm cột ngày lên bậc ở một spec sau.
4. **Danh sách cũ chỉ có năm sinh?** Spec 001 bắt buộc đủ ngày sinh, nên dòng chỉ có năm sinh
   sẽ lỗi. Nếu các đơn vị thường chỉ ghi năm sinh, nhập file gần như vô ích. Cần PO cho biết
   thực tế, và nếu vậy thì có cho phép "chỉ biết năm sinh" không (sẽ đổi spec 001).
5. **Trùng là gì?** Đề xuất: cùng họ tên và ngày sinh, phân biệt có dấu ("Đức" khác "Duc").
6. **Đoàn, Đội/Chúng/Đàn chưa có:** đề xuất Đoàn chưa có thì dòng lỗi, Đội/Chúng/Đàn chưa có
   thì vào "Chưa xếp" — người dùng tạo trước bằng spec 001. Phương án khác: tự tạo khi nhập
   (ít bước hơn, nhưng phải đoán ngành của Đoàn, loại nhóm).
7. **Loại file:** đề xuất `.xlsx` và `.csv`; Google Sheets tải về `.xlsx`. Có đơn vị nào còn
   dùng `.xls` không?
8. **Giới hạn:** đề xuất file tối đa 5 MB, 1.000 dòng (đơn vị khoảng 50 người); bản nhập bỏ
   dở bị xóa sau 24 giờ.
9. **Hoàn tác:** đề xuất không làm (bản xem trước là chỗ kiểm tra). Nếu lỡ nhập sai cả file
   thì phải xóa từng người. PO có muốn nút "Hủy lần nhập vừa rồi" không?
10. **Thứ tự:** issue của spec này ghi làm sau spec 002; bản nháp này viết trước theo yêu cầu
    `/spec 003`. Phê duyệt spec 003 trước spec 002 được không, hay chờ spec 002?
