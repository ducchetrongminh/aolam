# Spec 013: Drive file storage (Lưu file lên Google Drive chung của đơn vị)

Trạng thái: Approved
Phê duyệt: 12/12/2026, PO duyệt spec trong phiên làm việc với Claude
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/79; spec 001 (Đoàn, Đoàn sinh), spec 002 (người quản lý), spec 005 (xóa đơn vị); ADR 0006 (cách ly dữ liệu), ADR 0008 (đăng nhập Google), ADR 0009, 0010 (nơi đặt dữ liệu), ADR 0018 (nén hình ở điện thoại); hiến pháp VI (bảo vệ dữ liệu), IX (điện thoại và máy tính). ADR mới cần viết ở bước plan: lưu refresh token mã hóa (ADR 0008 chỉ cho lưu email).

## Tại sao
Giấy tờ Đoàn sinh, ảnh sinh hoạt, biên bản (PDF, ảnh) đang nằm rải rác trên máy và Zalo của từng Huynh trưởng: khó tìm, khó sắp xếp, mất khi người giữ nghỉ sinh hoạt. Đơn vị cần một nơi chung, do đơn vị sở hữu.

## Cái gì
Đơn vị kết nối **một** tài khoản Google Drive chung. Huynh trưởng tải file lên từ ứng dụng; file nằm trên Drive đó, tự sắp vào thư mục, và xem lại được trong ứng dụng.

**Kết nối**
- Mỗi đơn vị kết nối đúng 1 tài khoản Drive, là tài khoản chung của đơn vị, không phải Drive cá nhân của từng Huynh trưởng (PO).
- Chỉ người quản lý kết nối và ngắt kết nối (PO).
- Chỉ xin quyền Drive khi bấm "Kết nối Drive". Đăng nhập vẫn chỉ xin `openid email` (ADR 0008).
- Chỉ xin quyền `drive.file` (ứng dụng chỉ thấy file do nó tạo), không xin quyền `drive` đầy đủ.
- Khi mất kết nối (quyền bị thu hồi): báo "Mất kết nối Drive, kết nối lại" cho người quản lý và cho người tải lên.
- Ngắt kết nối, hoặc xóa đơn vị: **file trên Drive giữ nguyên**; đơn vị tự quản lý hoặc xóa trên Drive (PO, 12/12/2026). Ứng dụng chỉ xóa thông tin kết nối.

**Loại file**
- Giấy tờ Đoàn sinh, ảnh sinh hoạt, biên bản (PO). Mỗi file gắn một trong ba loại này và gắn với đơn vị, Đoàn hoặc Đoàn sinh tương ứng.
- Không giới hạn loại file (PO): file đi thẳng lên Drive của đơn vị. Không đặt trần dung lượng (PO, 12/12/2026): đơn vị tự chịu trách nhiệm về dung lượng Drive của mình; video và file lớn vẫn tải lên được.

**Thư mục trên Drive** (tự tạo): `Aolam/<Đơn vị>/<Đoàn>/<Đoàn sinh>/`; file của cả đơn vị hoặc cả Đoàn nằm ở thư mục cấp tương ứng.

**Tải lên**
- Mọi Huynh trưởng đang sinh hoạt của đơn vị đều tải lên được (PO).
- Trình duyệt gửi file thẳng lên Google; file không đi qua máy chủ ứng dụng.
- **Nén trước khi lưu**, chạy ở điện thoại/máy người dùng, bật sẵn:
  - Ảnh: thu nhỏ còn cạnh dài khoảng 2000 px, JPEG hoặc WebP chất lượng khoảng 0.8. Người dùng chọn mức "Gốc", "Vừa (khuyên dùng)", "Nhỏ".
  - PDF scan hoặc chụp: có nút "Nén"; mỗi trang vẽ thành ảnh, nén, ghép lại thành PDF. Chấp nhận mất khả năng bôi đen, sao chép chữ.
  - PDF chữ (xuất từ Word) và loại file khác: giữ nguyên.
- Chụp nhiều trang giấy tờ bằng điện thoại, ứng dụng nén và ghép thành một PDF ngay trên máy.

**Xóa và đổi tên** (PO, 12/12/2026)
- Ban Thường vụ quản lý mọi file của đơn vị.
- Đoàn trưởng, Đoàn phó quản lý file của Đoàn mình phụ trách (kể cả file của Đoàn sinh trong Đoàn).
- Người tải lên không có quyền gì thêm chỉ vì đã tải. Xóa trong ứng dụng là xóa file trên Drive (chỉ file do ứng dụng tạo).

**Xem**
- Mọi người trong đơn vị (Huynh trưởng đã đăng nhập) xem được mọi file của đơn vị mình (PO).
- Ứng dụng kiểm tra quyền xem rồi lấy file từ Drive trả về; ảnh nhỏ dùng hình thu nhỏ của Drive.
- File trả về không được chạy như trang web: ứng dụng ép kiểu nội dung an toàn, không cho trình duyệt đoán kiểu, và loại không xem trực tiếp được thì cho tải về.

**Điều khoản**: ghi rõ file nằm trên Google Drive của đơn vị (cập nhật ADR 0009/0010 hoặc điều khoản liên quan).

## User stories
- Là người quản lý, tôi muốn kết nối Drive chung của đơn vị để file không còn nằm trên máy cá nhân.
- Là Huynh trưởng, tôi muốn chụp giấy tờ bằng điện thoại và tải lên, app tự nén và ghép PDF, để không cần app scan riêng.
- Là Huynh trưởng, tôi muốn tìm và xem lại biên bản, ảnh sinh hoạt, giấy tờ Đoàn sinh trong app.
- Là người quản lý, tôi muốn thấy khi Drive mất kết nối để kết nối lại kịp thời.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý bấm "Kết nối Drive" VÀ đồng ý trên Google THÌ đơn vị có đúng 1 kết nối Drive, quyền xin là `drive.file`.
- [ ] KHI đăng nhập THÌ chỉ xin `openid email`, không xin quyền Drive.
- [ ] KHI người không phải người quản lý gọi kết nối hoặc ngắt kết nối THÌ bị từ chối.
- [ ] KHI đơn vị đã kết nối VÀ kết nối thêm tài khoản khác THÌ phải ngắt tài khoản cũ trước (không có 2 kết nối cùng lúc).
- [ ] Refresh token lưu mã hóa trong cơ sở dữ liệu; không có trong nhật ký, phản hồi, file xuất (spec 006).
- [ ] KHI đơn vị chưa kết nối THÌ Huynh trưởng thấy thông báo chưa kết nối Drive, không tải lên được.
- [ ] KHI tải ảnh lên với mức "Vừa" THÌ ảnh lưu có cạnh dài ≤ 2000 px và nhỏ hơn bản gốc.
- [ ] KHI chọn mức "Gốc" THÌ file lưu giống bản gốc.
- [ ] KHI tải PDF scan lên VÀ bấm "Nén" THÌ PDF lưu nhỏ hơn bản gốc; không bấm thì giữ nguyên.
- [ ] KHI chụp nhiều trang THÌ ghép thành một PDF đúng thứ tự chụp.
- [ ] KHI tải lên THÌ file đi từ trình duyệt thẳng tới Google, yêu cầu tới máy chủ ứng dụng không chứa nội dung file.
- [ ] KHI tải lên THÌ file nằm đúng thư mục `Aolam/<Đơn vị>/<Đoàn>/<Đoàn sinh>/` trên Drive; thư mục thiếu được tự tạo.
- [ ] KHI tải file loại bất kỳ, kích thước bất kỳ THÌ ứng dụng không từ chối vì loại hay dung lượng; lỗi do Drive (hết dung lượng) thì báo tiếng Việt.
- [ ] KHI tải video hoặc loại khác ảnh/PDF THÌ giữ nguyên, không nén.
- [ ] KHI Thường vụ xóa hoặc đổi tên file bất kỳ của đơn vị THÌ được; Đoàn trưởng/Đoàn phó chỉ với file thuộc Đoàn mình phụ trách; Huynh trưởng khác, kể cả người tải lên, THÌ bị từ chối.
- [ ] KHI Huynh trưởng đã đăng nhập của đơn vị mở file của đơn vị THÌ xem được; Huynh trưởng đơn vị khác hoặc người chưa đăng nhập THÌ bị từ chối (ADR 0006).
- [ ] KHI xem file THÌ phản hồi có kiểu nội dung an toàn và không cho đoán kiểu; file HTML/SVG không chạy script trong ứng dụng.
- [ ] KHI quyền Drive bị thu hồi THÌ tải lên và xem báo "Mất kết nối Drive, kết nối lại"; người quản lý kết nối lại được và file cũ xem lại được.
- [ ] KHI ngắt kết nối hoặc xóa đơn vị THÌ file trên Drive không bị xóa; thông tin kết nối và token bị xóa khỏi cơ sở dữ liệu.
- [ ] Màn hình tải lên và xem dùng được trên điện thoại và máy tính; chụp từ máy ảnh điện thoại được.

## Ngoài phạm vi
- Quyền riêng theo chức vụ (vd. chỉ Thư ký xóa biên bản): chưa tính ở hiện tại (PO, 12/12/2026).
- Giới hạn loại file, trần dung lượng (PO).
- Dọn Drive khi ngắt kết nối hoặc xóa đơn vị.
- Mỗi Huynh trưởng dùng Drive cá nhân; nhiều Drive cho một đơn vị.
- Xem trước nội dung bằng OCR, tìm trong nội dung file.
- Cloudflare R2 hoặc nơi lưu khác (đã cân nhắc, bỏ vì đơn vị không tự mở file được).
- Ghostscript chạy trong trình duyệt để nén PDF.

## Câu hỏi mở
Không còn. PO đã trả lời 12/12/2026: không giới hạn loại và dung lượng; mọi Huynh trưởng tải lên; Thường vụ quản lý hết, Huynh trưởng phụ trách Đoàn quản lý file của Đoàn.
