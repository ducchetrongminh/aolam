# Spec 013: Drive file storage (Lưu file lên Google Drive chung của đơn vị)

Trạng thái: Approved
Phê duyệt: 12/12/2026, PO duyệt bản sửa (cây thư mục, sao lưu, làm mới, Đoàn sinh chuyển Đoàn thì chuyển thư mục; `Sao lưu` chỉ người quản lý thấy)
Sửa đổi: 12/12/2026 — PO đổi hướng: từ "danh sách tệp phẳng, gắn Loại" sang **cây thư mục** như Google Drive (đi từ thư mục tới file), thư mục chia theo chủ thể; thêm sao lưu từ xuất Excel; thêm làm mới theo Drive khi mở thư mục; bỏ Khí mãnh; phần tích hợp tải lên vào từng chức năng tách sang spec 015. Bản đã duyệt trước đó nằm trong lịch sử git (12/12/2026).
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/79; spec 001 (Đoàn, Đoàn sinh), spec 002 (người quản lý, Huynh trưởng), spec 005 (xóa đơn vị), spec 006 (xuất dữ liệu: nút sao lưu), spec 012 (hoạt động: thư mục tạo sẵn ở đây, tích hợp ở spec 015); ADR 0006 (cách ly dữ liệu), ADR 0008 (đăng nhập Google), ADR 0009, 0010 (nơi đặt dữ liệu), ADR 0018 (nén hình ở điện thoại), ADR 0023, 0024, 0025 (Accepted; ADR 0024 sẽ được sửa phần dữ liệu bằng ADR mới ở bước plan); hiến pháp VI (bảo vệ dữ liệu), IX (điện thoại và máy tính).

## Tại sao
Giấy tờ Đoàn sinh, ảnh sinh hoạt, biên bản (PDF, ảnh) đang nằm rải rác trên máy và Zalo của từng Huynh trưởng: khó tìm, khó sắp xếp, mất khi người giữ nghỉ sinh hoạt. Đơn vị cần một nơi chung, do đơn vị sở hữu, **sắp gọn theo cây thư mục** để ai cũng biết cái gì nằm ở đâu.

## Cái gì
Đơn vị kết nối **một** tài khoản Google Drive chung. Màn "Tệp" trong ứng dụng giống Google Drive: đi từ thư mục tới file. Huynh trưởng tải file vào thư mục; ứng dụng tự tạo thư mục thiếu theo cây dưới đây.

**Kết nối** (không đổi so với bản đã duyệt)
- Mỗi đơn vị kết nối đúng 1 tài khoản Drive, là tài khoản chung của đơn vị, không phải Drive cá nhân (PO).
- Chỉ người quản lý kết nối và ngắt kết nối (PO).
- Chỉ xin quyền Drive khi bấm "Kết nối Drive". Đăng nhập vẫn chỉ xin `openid email` (ADR 0008).
- Chỉ xin quyền `drive.file`, không xin quyền `drive` đầy đủ (PO, 12/12/2026, chốt lại). Hệ quả: ứng dụng chỉ thấy file và thư mục **do chính nó tạo**; file, thư mục người dùng tự tạo hoặc tự kéo vào trên Drive **không hiện trong ứng dụng**, ứng dụng không quản lý chúng. Muốn thêm thư mục, tạo trong ứng dụng (ứng dụng tạo luôn trên Drive).
- Khi mất kết nối (quyền bị thu hồi): báo "Mất kết nối Drive, kết nối lại" cho người quản lý và cho người tải lên.
- Ngắt kết nối, hoặc xóa đơn vị: **file trên Drive giữ nguyên**. Ứng dụng xóa thông tin kết nối và danh sách tệp của đơn vị (không xóa gì trên Drive).

**Cây thư mục** (đề xuất, PO sẽ hỏi thêm người dùng): mỗi file thuộc **đúng một chủ thể** (thứ file nói về), thư mục chia theo chủ thể, không chia theo loại file. Tên thư mục hệ thống do ứng dụng quyết định, người dùng không đổi tên, không xóa.

```
Aolam/<Đơn vị>/
├─ Hành chính/                 chủ thể: cả đơn vị
│   ├─ Quyết định và công văn
│   ├─ Biên bản họp
│   ├─ Tài chính
│   ├─ Tài liệu chung
│   └─ Sao lưu                 (bản xuất Excel; chỉ người quản lý thấy, xem mục Sao lưu)
├─ Đoàn/<Đoàn>/                chủ thể: Đoàn (kế hoạch, báo cáo của Đoàn)
│   └─ Đoàn sinh/<Họ tên>/
│       ├─ Giấy tờ
│       └─ Ảnh
├─ Huynh trưởng/<Họ tên>/      chủ thể: Huynh trưởng (hồ sơ, chứng chỉ)
├─ Hoạt động/<năm>/<yyyy-mm-dd Tên hoạt động>/   chủ thể: hoạt động (spec 012; tải lên từ trang hoạt động làm ở spec 015)
└─ Khác/                       thư mục người dùng tự tạo ở gốc
```

- Thư mục hệ thống được tạo khi có file đầu tiên cần tới (không tạo sẵn cả cây). Thư mục theo Đoàn, Đoàn sinh, Huynh trưởng, hoạt động mang tên lúc tạo; **đổi tên Đoàn/người sau đó không đổi tên thư mục trên Drive** (chỉ chuyển Đoàn mới chuyển thư mục, xem dưới), ứng dụng tìm thư mục theo mã, không theo tên (PO chấp nhận ở bản trước).
- **Đoàn sinh chuyển Đoàn:** thư mục `Đoàn sinh/<Họ tên>` được chuyển sang thư mục Đoàn mới trên Drive, kèm mọi file bên trong (PO, 12/12/2026). Nếu Drive không làm được lúc đó (mất kết nối, lỗi mạng), việc chuyển Đoàn sinh vẫn xong, thư mục được chuyển ở lần mở thư mục đó kế tiếp; trong lúc chờ, quyền quản lý file đã theo Đoàn mới.
- **Thư mục tự tạo:** người dùng tạo thư mục con trong ứng dụng ở bất kỳ thư mục nào (kể cả thư mục hệ thống như `Biên bản họp`); thư mục này tạo luôn trên Drive. Thư mục tự tạo thuộc cùng chủ thể với thư mục cha.
- Màn "Tệp": thanh đường dẫn (vd. Tệp › Đoàn › Oanh Vũ), danh sách thư mục rồi file, nút "Tải lên" và "Thư mục mới" trong thư mục đang mở. Điện thoại: dạng thẻ; máy tính: dạng bảng.

**Sao lưu từ xuất Excel** (spec 006)
- Trang xuất dữ liệu có thêm nút "Lưu bản sao lưu lên Drive": tạo tệp Excel như nút tải về và lưu vào `Hành chính/Sao lưu/` với tên có ngày, vd. `Sao-luu-Lien-Hoa-2026-12-12.xlsx`. Mỗi lần bấm là một tệp mới, không ghi đè.
- Chỉ người quản lý (như xuất dữ liệu). Chỉ người quản lý thấy thư mục `Sao lưu`, vì tệp chứa dữ liệu cá nhân của mọi Đoàn sinh (hiến pháp VI).
- Không có token, không có dữ liệu nào ngoài những gì xuất Excel đã có.

**Làm mới theo Drive khi mở thư mục**
- Mỗi lần mở một thư mục, ứng dụng hỏi Drive một lần về file và thư mục con của thư mục đó mà ứng dụng đã tạo. File đã bị xóa trên Drive: ẩn khỏi danh sách (ghi chú "đã xóa trên Drive"), người quản lý gỡ hẳn. File đổi tên trên Drive: cập nhật tên trong ứng dụng.
- Không có đồng bộ nền, không có nút bắt buộc. Nếu Drive không trả lời: vẫn hiện danh sách đã lưu và ghi chú "chưa cập nhật được từ Drive".

**Loại nội dung và ghi chú dữ liệu** (đổi so với bản trước)
- Bỏ khái niệm "Loại" (Giấy tờ/Ảnh/Biên bản): thư mục thay cho Loại.
- Không giới hạn loại file (PO). Không đặt trần dung lượng (PO, 12/12/2026): đơn vị tự chịu trách nhiệm về dung lượng Drive của mình.

**Tải lên**
- Mọi Huynh trưởng đang sinh hoạt của đơn vị đều tải lên được (PO), vào bất kỳ thư mục nào mình xem được, trừ `Sao lưu` (chỉ ứng dụng ghi, qua nút sao lưu).
- Tải lên bắt đầu từ thư mục đang mở (đích đã chọn sẵn); từ trang Đoàn sinh có lối tắt vào thư mục `Giấy tờ` hoặc `Ảnh` của em đó.
- Trình duyệt gửi file thẳng lên Google; file không đi qua máy chủ ứng dụng. Riêng bản sao lưu: trình duyệt lấy tệp Excel từ ứng dụng rồi gửi lên Drive bằng cùng đường đó.
- **Nén trước khi lưu**, chạy ở điện thoại/máy người dùng, bật sẵn:
  - Ảnh: thu nhỏ còn cạnh dài khoảng 2000 px, JPEG hoặc WebP chất lượng khoảng 0.8. Người dùng chọn "Gốc", "Vừa (khuyên dùng)", "Nhỏ".
  - PDF có hình (scan, ảnh chụp: gần như không có chữ): nén tự động; mỗi trang vẽ thành ảnh, nén, ghép lại thành PDF, hiện dung lượng trước và sau; chỉ dùng bản nén khi nhỏ hơn bản gốc; người dùng có thể chọn "Giữ bản gốc". Chấp nhận mất khả năng bôi đen, sao chép chữ (PO, 12/12/2026: bỏ chụp nhiều trang ghép PDF; chỉ tải PDF lên, có hình thì nén).
  - PDF chữ (xuất từ Word) và loại file khác: giữ nguyên.

**Xóa và đổi tên** (file và thư mục tự tạo)
- Ban Thường vụ quản lý mọi file và thư mục của đơn vị.
- Đoàn trưởng, Đoàn phó quản lý file và thư mục thuộc Đoàn mình phụ trách (thư mục `Đoàn/<Đoàn>` và mọi thứ bên trong, kể cả của Đoàn sinh trong Đoàn).
- Thư mục `Hành chính`, `Huynh trưởng`, `Hoạt động`, `Khác`: chỉ Ban Thường vụ.
- Người tải lên không có quyền gì thêm chỉ vì đã tải. Xóa trong ứng dụng là xóa trên Drive (chỉ thứ do ứng dụng tạo).
- **Xóa thư mục tự tạo** (PO, 12/12/2026): trang xác nhận nói rõ thư mục có bao nhiêu file (và thư mục con) sẽ bị xóa luôn, trên cả Drive, kể cả file người dùng tự thêm vào thư mục đó trực tiếp trên Drive. Xác nhận thì xóa hết; muốn giữ file thì người dùng đã chuyển đi trước đó.

**Xem**
- Mọi Huynh trưởng đã đăng nhập của đơn vị xem được mọi file của đơn vị mình (PO), **trừ `Sao lưu`** (chỉ người quản lý).
- Ứng dụng kiểm tra quyền xem rồi lấy file từ Drive trả về; ảnh nhỏ dùng hình thu nhỏ của Drive.
- File trả về không được chạy như trang web: ứng dụng ép kiểu nội dung an toàn, không cho trình duyệt đoán kiểu, và loại không xem trực tiếp được thì cho tải về.

**Điều khoản**: ghi rõ file nằm trên Google Drive của đơn vị (cập nhật ADR 0009/0010 hoặc điều khoản liên quan).

## User stories
- Là người quản lý, tôi muốn kết nối Drive chung của đơn vị để file không còn nằm trên máy cá nhân.
- Là Huynh trưởng, tôi muốn mở "Tệp" và đi từ thư mục tới file như Google Drive, biết ngay biên bản, giấy tờ, ảnh nằm ở đâu.
- Là Huynh trưởng, tôi muốn tải PDF scan hoặc ảnh lên và ứng dụng tự nén cho nhẹ, để không tốn dung lượng Drive.
- Là Huynh trưởng, tôi muốn tạo thư mục riêng khi cây có sẵn chưa đủ.
- Là người quản lý, tôi muốn bấm một nút để lưu bản sao lưu Excel của đơn vị lên Drive.
- Là người quản lý, tôi muốn thấy khi Drive mất kết nối để kết nối lại kịp thời.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý bấm "Kết nối Drive" VÀ đồng ý trên Google THÌ đơn vị có đúng 1 kết nối Drive, quyền xin là `drive.file`.
- [ ] KHI đăng nhập THÌ chỉ xin `openid email`, không xin quyền Drive.
- [ ] KHI người không phải người quản lý gọi kết nối hoặc ngắt kết nối THÌ bị từ chối.
- [ ] KHI đơn vị đã kết nối VÀ kết nối thêm tài khoản khác THÌ phải ngắt tài khoản cũ trước.
- [ ] Refresh token lưu mã hóa trong cơ sở dữ liệu; không có trong nhật ký, phản hồi, file xuất (spec 006).
- [ ] KHI đơn vị chưa kết nối THÌ Huynh trưởng thấy thông báo chưa kết nối Drive, không tải lên được.
- [ ] KHI mở "Tệp" THÌ thấy thanh đường dẫn, thư mục rồi file; bấm thư mục thì vào trong, bấm đường dẫn thì quay lại.
- [ ] KHI tải file lên một thư mục THÌ file nằm đúng thư mục đó trên Drive theo cây ở mục Cây thư mục; thư mục thiếu được tự tạo, hai người tải cùng lúc không tạo trùng.
- [ ] KHI Đoàn sinh chuyển sang Đoàn khác THÌ thư mục của em đó (cùng file bên trong) nằm dưới thư mục Đoàn mới trên Drive; Drive lỗi lúc chuyển thì Đoàn sinh vẫn chuyển được và thư mục được chuyển ở lần mở kế tiếp; file không bị xóa hay nhân đôi.
- [ ] KHI tạo thư mục mới trong ứng dụng THÌ thư mục có trên Drive, nằm trong thư mục cha, và cùng chủ thể với cha.
- [ ] KHI người dùng đổi tên hoặc xóa thư mục hệ thống THÌ không có nút và yêu cầu trực tiếp bị từ chối.
- [ ] KHI xóa thư mục tự tạo THÌ trang xác nhận ghi số file và số thư mục con bên trong; xác nhận thì thư mục và mọi thứ trong đó bị xóa khỏi ứng dụng và khỏi Drive; không xác nhận thì không mất gì.
- [ ] KHI tải ảnh lên với mức "Vừa" THÌ ảnh lưu có cạnh dài ≤ 2000 px và nhỏ hơn bản gốc.
- [ ] KHI chọn mức "Gốc" THÌ file lưu giống bản gốc.
- [ ] KHI tải PDF có hình (scan, ảnh chụp) lên THÌ PDF lưu nhỏ hơn bản gốc; chọn "Giữ bản gốc" thì lưu đúng bản gốc; PDF chữ giữ nguyên.
- [ ] KHI tải lên THÌ file đi từ trình duyệt thẳng tới Google, yêu cầu tới máy chủ ứng dụng không chứa nội dung file.
- [ ] KHI tải file loại bất kỳ, kích thước bất kỳ THÌ ứng dụng không từ chối vì loại hay dung lượng; lỗi do Drive (hết dung lượng) thì báo tiếng Việt.
- [ ] KHI tải video hoặc loại khác ảnh/PDF THÌ giữ nguyên, không nén.
- [ ] KHI Thường vụ xóa hoặc đổi tên file hay thư mục tự tạo bất kỳ THÌ được; Đoàn trưởng/Đoàn phó chỉ với thứ thuộc Đoàn mình phụ trách; Huynh trưởng khác, kể cả người tải lên, THÌ bị từ chối.
- [ ] KHI Huynh trưởng đã đăng nhập của đơn vị mở file của đơn vị THÌ xem được; Huynh trưởng đơn vị khác hoặc người chưa đăng nhập THÌ bị từ chối (ADR 0006).
- [ ] KHI xem file THÌ phản hồi có kiểu nội dung an toàn và không cho đoán kiểu; file HTML/SVG không chạy script trong ứng dụng.
- [ ] KHI người quản lý bấm "Lưu bản sao lưu lên Drive" THÌ có thêm một tệp Excel mới trong `Hành chính/Sao lưu/`, nội dung như bản tải về; Huynh trưởng không phải người quản lý không thấy nút và không thấy thư mục `Sao lưu`, kể cả gọi trực tiếp.
- [ ] KHI mở một thư mục VÀ một file trong đó đã bị xóa trên Drive THÌ file hiện ghi chú "đã xóa trên Drive"; file đổi tên trên Drive thì hiện tên mới; Drive không trả lời thì vẫn hiện danh sách cũ kèm ghi chú.
- [ ] KHI file hoặc thư mục do người dùng tự tạo trực tiếp trên Drive THÌ ứng dụng không hiện và không quản lý.
- [ ] KHI quyền Drive bị thu hồi THÌ tải lên và xem báo "Mất kết nối Drive, kết nối lại"; người quản lý kết nối lại được và file cũ xem lại được.
- [ ] KHI ngắt kết nối hoặc xóa đơn vị THÌ file trên Drive không bị xóa; thông tin kết nối và token bị xóa khỏi cơ sở dữ liệu.
- [ ] Màn hình tệp, tải lên và xem dùng được trên điện thoại và máy tính.

## Ngoài phạm vi
- Tải lên từ trang hoạt động và hiện ảnh hoạt động như bài đăng: spec 015.
- Khí mãnh: bỏ (PO, 12/12/2026).
- Quyền riêng theo chức vụ (vd. chỉ Thư ký xóa biên bản): chưa tính ở hiện tại (PO).
- Giới hạn loại file, trần dung lượng (PO).
- Chụp nhiều trang bằng điện thoại rồi ghép thành PDF (PO bỏ, 12/12/2026); app scan riêng.
- Quản lý file không do ứng dụng tạo, đồng bộ nền, quyền Drive đầy đủ, Google Picker (PO, 12/12/2026).
- Dọn Drive khi ngắt kết nối hoặc xóa đơn vị.
- Mỗi Huynh trưởng dùng Drive cá nhân; nhiều Drive cho một đơn vị.
- Di chuyển file giữa thư mục, kéo thả; xem trước nội dung bằng OCR, tìm trong nội dung file.
- Cloudflare R2 hoặc nơi lưu khác; Ghostscript chạy trong trình duyệt để nén PDF.

## Câu hỏi mở
- Cây thư mục là đề xuất; PO sẽ tham khảo người dùng. Cấu trúc trong mã đặt ở một chỗ, đổi cây không cần đổi màn hình.
- Đã chốt (PO, 12/12/2026): thư mục `Sao lưu` chỉ người quản lý thấy, ngoại lệ so với "mọi Huynh trưởng xem mọi file".
