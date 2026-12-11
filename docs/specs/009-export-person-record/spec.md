# Spec 009: Export a person's record (Xuất hồ sơ một người)

Trạng thái: Approved
Phê duyệt: PO duyệt nội dung ngày 11/12/2026 (yêu cầu lập kế hoạch); chính thức khi PO merge PR này
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/12 (xuất dữ liệu cho chủ thể dữ liệu); issue https://github.com/ducchetrongminh/aolam/issues/48 (xuất để in đoàn phả); spec 001 (Đoàn sinh); spec 002 (Huynh trưởng); spec 006 (xuất cả đơn vị ra Excel); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0015 (mã số nguyên)

## Tại sao
Hai nhu cầu, cùng một việc: lấy hồ sơ của **một người** ra tệp.
- **Quyền của chủ thể dữ liệu** (issue #12): Huynh trưởng, Đoàn sinh người lớn, hoặc phụ huynh thay cho trẻ em có quyền nhận dữ liệu của mình. Hiện đơn vị phải chép tay từ màn hình.
- **Đoàn phả** (issue #48): đơn vị in hồ sơ từng Đoàn sinh, Huynh trưởng vào sổ đoàn phả để lưu trữ. Sổ in sẵn của đơn vị (PO gửi ảnh trang mẫu 11/12/2026) có các mục: số danh bộ, lý lịch, tu học trường kỳ (từng bậc: ngày, số quyết định), trại huấn luyện (ngày, số quyết định). Ứng dụng chưa lưu nhiều mục trong đó.

Spec 006 chỉ xuất cả đơn vị ra Excel, không dùng để đưa cho một người hay để in.

## Cái gì

### 1. Xuất hồ sơ
Tải **hồ sơ một Đoàn sinh hoặc một Huynh trưởng** của đơn vị đang mở, dưới dạng **PDF** hoặc **Word (.docx)**, chọn khi tải.
- **Ai xuất được** (theo ai đang xem được trang chi tiết, PO 11/12/2026: Huynh trưởng vốn xem được hết): hồ sơ Đoàn sinh, mọi Huynh trưởng đang sinh hoạt; hồ sơ Huynh trưởng, người quản lý (Thường vụ, Quản trị viên) hoặc chính Huynh trưởng đó, vì trang chi tiết Huynh trưởng hiện chỉ hai nhóm này xem được (spec 002). Mở rộng cho mọi Huynh trưởng xem hồ sơ nhau: xem câu hỏi mở.
- Nút "Xuất hồ sơ" trên trang chi tiết người đó, chọn "PDF" hoặc "Word".
- **Chỉ dữ liệu của đúng một người**, của đúng đơn vị đang mở (ADR 0006). Không có thông tin của người khác (trừ tên cha, tên mẹ, phụ huynh là dữ liệu của chính hồ sơ này).
- Hai định dạng **cùng nội dung, cùng bố cục**. PDF để in, gửi; Word để sửa trước khi in.
- Trước khi tải, nhắc: tệp chứa dữ liệu cá nhân; chỉ đưa cho chính người đó hoặc phụ huynh (trẻ em); không gửi lên nhóm chung.
- Tên tệp: `<họ tên không dấu>-<ngày xuất>.pdf` hoặc `.docx`. Dùng được trên điện thoại và máy tính.
- Không kèm điểm danh; không ghi lại việc đã xuất (PO).

### 2. Mẫu đoàn phả (Claude thiết kế, PO duyệt qua bản xuất thử)
Một trang A4 dọc cho mỗi người, chữ có chân, tiêu đề mục chữ hoa đậm, giá trị điền nổi bật trên đường chấm như sổ in sẵn. Hai mẫu: Đoàn sinh, Huynh trưởng. Giá trị nào chưa có để **đường chấm trống** (để viết tay bổ sung), không ghi "Chưa có".
- **Đầu trang**: tên đơn vị; "Số danh bộ Gia đình" và "Số danh bộ BHD" (BHD: Ban Hướng Dẫn).
- **A. Phần lý lịch**: họ và tên, ngày tháng năm sinh, nơi sinh, pháp danh, địa chỉ, ngày vào đơn vị, ngày phát nguyện, ngày Quy y, Bổn sư truyền giới, tên cha, tên mẹ; **ô ảnh 3×4** để trống (dán ảnh); Đoàn sinh thêm: Đoàn, Đội/Chúng/Đàn, vai trò, phụ huynh (tên, điện thoại) khi khác cha mẹ.
- **B. Phần tu học trường kỳ**: mỗi bậc một dòng "Vượt bậc <tên> ngày … Quyết định số …". Đoàn sinh: các bậc của mọi ngành, nhóm theo ngành Đồng, Thiếu, Thanh. Huynh trưởng: bậc Kiên, Trì, Định, Lực (Nội quy V.26).
- **C. Phần trại huấn luyện**: mỗi trại một dòng "Trúng cách <tên> ngày … Quyết định số …". Đoàn sinh: Tuyết Sơn, Anoma – Ni Liên, Tu Đạt Đa – Tỳ Xá Khư. Huynh trưởng: Lộc Uyển, A Dục Sơn, Huyền Trang, Vạn Hạnh.
- **Cuối trang**: ngày xuất, chỗ ký "Gia trưởng" và "Huynh trưởng lập hồ sơ", chỉ là khoảng trống để ký tay.
- Trại của Đoàn sinh: ứng dụng đang lưu **năm dự** và **đạt hay chưa** (spec 001), không lưu ngày; mẫu in năm và "đạt" ("Trúng cách … năm 2024"). Có đổi sang lưu ngày không: xem câu hỏi mở.

### 3. Lưu thêm thông tin để điền đủ mẫu
Thêm vào hồ sơ (nhập ở form sửa Đoàn sinh, form sửa Huynh trưởng; mọi trường không bắt buộc):
- **Cả hai**: số danh bộ Gia đình, số danh bộ BHD, nơi sinh, địa chỉ, ngày Quy y, Bổn sư truyền giới.
- **Đoàn sinh**: tên cha, tên mẹ (thêm vào tên phụ huynh có sẵn, không thay).
- **Huynh trưởng**: ngày sinh, ngày vào đơn vị, ngày phát nguyện (Đoàn sinh đã có hai trường sau; Huynh trưởng chưa có ngày sinh).
- **Số quyết định** (văn bản) cho từng bậc và từng trại của Đoàn sinh.
- **Quá trình tu học của Huynh trưởng**: ngày và số quyết định cho từng bậc Kiên, Trì, Định, Lực và từng trại Lộc Uyển, A Dục Sơn, Huyền Trang, Vạn Hạnh. Chưa có cấp Tập, Tín, Tấn, Dũng (sách tịch, làm sau).
- Các trường mới cũng có trong tệp Excel của spec 006.
- Điều khoản sử dụng (danh mục dữ liệu thu thập) cập nhật thêm: nơi sinh, địa chỉ, tên cha mẹ, Bổn sư, số danh bộ, số quyết định.

### 4. Sửa lỗi nhãn ở spec 006
Cột "Ngày Quy y" trong sheet Đoàn sinh của tệp Excel hiện đang là **ngày phát nguyện** (`vow_on`). Sửa nhãn thành "Ngày phát nguyện" và thêm cột "Ngày Quy y" thật.

## User stories
- Là Huynh trưởng, tôi muốn xuất hồ sơ một Đoàn sinh (người quản lý: cả Huynh trưởng) ra PDF để gửi cho chính người đó hoặc phụ huynh khi họ yêu cầu.
- Là Huynh trưởng (vd. Thư ký), tôi muốn xuất hồ sơ từng người theo mẫu đoàn phả ra Word hoặc PDF để in vào sổ mà không phải gõ lại.
- Là Huynh trưởng, tôi muốn lưu số danh bộ, nơi sinh, địa chỉ, cha mẹ, số quyết định các bậc và trại để hồ sơ xuất ra đủ như sổ in sẵn.

## Tiêu chí chấp nhận

Xuất
- [ ] KHI Huynh trưởng mở một Đoàn sinh VÀ chọn "Xuất hồ sơ" → "PDF" THÌ nhận một tệp .pdf mở được, có đủ các mục A, B, C của mẫu Đoàn sinh.
- [ ] KHI chọn "Word" THÌ nhận một tệp .docx mở được bằng Word và Google Docs, cùng nội dung và bố cục với bản PDF.
- [ ] KHI xuất hồ sơ Huynh trưởng THÌ tệp theo mẫu Huynh trưởng (bậc Kiên, Trì, Định, Lực; trại Lộc Uyển, A Dục Sơn, Huyền Trang, Vạn Hạnh), không có mục Đoàn, Đội.
- [ ] KHI xuất hồ sơ người A THÌ tệp không có tên, số điện thoại hay dữ liệu của người khác (kể cả cùng Đội, cùng gia đình).
- [ ] KHI Huynh trưởng đơn vị A gọi trực tiếp xuất hồ sơ của người thuộc đơn vị B THÌ bị từ chối như không tồn tại (ADR 0006).
- [ ] KHI Huynh trưởng thường (không quản lý) xuất hồ sơ chính mình THÌ được; xuất hồ sơ Huynh trưởng khác THÌ bị từ chối; xuất hồ sơ Đoàn sinh THÌ được.
- [ ] KHI Huynh trưởng đã nghỉ, người chưa đăng nhập, hoặc Đoàn sinh gọi xuất THÌ bị từ chối.
- [ ] KHI Đoàn sinh đã nghỉ hoặc Huynh trưởng ngừng sinh hoạt THÌ vẫn xuất được.
- [ ] KHI một trường chưa có giá trị THÌ để đường chấm trống, bố cục không lệch.
- [ ] KHI tên có dấu tiếng Việt, dài, hoặc có ký tự đặc biệt THÌ hiển thị đúng dấu trong cả PDF và Word; tên tệp không dấu, không ký tự cấm.
- [ ] KHI xuất THÌ mỗi hồ sơ gọn trong một trang A4 (tên rất dài hoặc địa chỉ dài được xuống dòng, không tràn).
- [ ] Trước khi tải có lời nhắc về dữ liệu cá nhân.
- [ ] Màn hình xuất dùng được trên điện thoại và máy tính.

Lưu thêm
- [ ] KHI sửa Đoàn sinh THÌ nhập và lưu được các trường mới ở mục 3 (số danh bộ, nơi sinh, địa chỉ, ngày Quy y, Bổn sư, tên cha, tên mẹ, số quyết định từng bậc và trại); để trống vẫn lưu được.
- [ ] KHI sửa Huynh trưởng THÌ nhập và lưu được ngày sinh, ngày vào, ngày phát nguyện, các trường chung, và bậc, trại Huynh trưởng (ngày, số quyết định).
- [ ] KHI nhập ngày vào tương lai, hoặc ngày phát nguyện trước ngày vào, THÌ báo lỗi như Đoàn sinh (spec 001).
- [ ] KHI số quyết định có mà bậc hoặc trại chưa có ngày THÌ báo lỗi (như ngày thi cần ngày lên bậc).
- [ ] Người quản lý đơn vị A không đọc, không sửa được các trường mới của đơn vị B.
- [ ] Tệp Excel (spec 006) có cột mới; cột "Ngày phát nguyện" là ngày phát nguyện và cột "Ngày Quy y" là ngày Quy y.
- [ ] Điều khoản sử dụng liệt kê các loại dữ liệu mới.

## Ngoài phạm vi
- Xuất nhiều người một lần, in cả sổ đoàn phả, danh bộ, báo cáo theo Nội quy.
- Ảnh chân dung (ô ảnh để trống, dán tay).
- Cấp Huynh trưởng Tập, Tín, Tấn, Dũng; sách tịch; quyết định thuyên chuyển, khen thưởng, kỷ luật.
- Nhập các trường mới từ tệp Excel (spec 003); làm sau.
- Điểm danh trong hồ sơ; ghi lại việc đã xuất (PO, 11/12/2026).
- Xử lý yêu cầu xóa dữ liệu, đăng xuất khỏi mọi thiết bị: tách spec riêng.
- Chủ thể dữ liệu tự tải: họ không đăng nhập; Huynh trưởng tải và gửi.
- Cập nhật hồ sơ đánh giá tác động xử lý dữ liệu (PO, 11/12/2026: khỏi).

## Câu hỏi mở (PO trả lời trước khi `/build`)
0. Hồ sơ Huynh trưởng: giữ như trang chi tiết (quản lý hoặc chính người đó), hay cho mọi Huynh trưởng xuất? Cho mọi người nghĩa là mọi Huynh trưởng thấy được các trường mới (địa chỉ, cha mẹ, Bổn sư…) của nhau. Kế hoạch giả định giữ như trang chi tiết.
1. Trại Đoàn sinh: sổ in ghi **ngày**; ứng dụng đang lưu **năm** (spec 001, PO 08/12/2026). Giữ năm, hay đổi sang ngày? (Kế hoạch giả định giữ năm.)
2. Ảnh mẫu chỉ có 10 bậc Đoàn sinh (không có Minh, Kiến ngành Thanh, mà Nội quy V.24 có 4 bậc Hòa, Minh, Kiến, Trực; ứng dụng đang lưu cả 4). Kế hoạch in đủ 12 bậc. Có đúng không?
3. Cập nhật điều khoản sử dụng có buộc người dùng đồng ý lại không, hay chỉ sửa chữ?
