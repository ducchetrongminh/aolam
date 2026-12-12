# Spec 009: Export a person's record (Xuất hồ sơ một người)

Trạng thái: Approved
Phê duyệt: PO duyệt nội dung ngày 11/12/2026 (yêu cầu lập kế hoạch); chính thức khi PO merge PR này
Sửa đổi 12/12/2026 (PO, lần 2): giữ 4 bậc ngành Thanh; số danh bộ một dãy chung, không trùng, không đặt lại theo năm, chỉ người đã phát nguyện được tự điền (Đoàn sinh và Huynh trưởng). Sửa đổi 12/12/2026 (PO): Huynh trưởng nhập được quá trình tu học lúc còn là Đoàn sinh; trại Đoàn sinh lưu ngày thay năm; số danh bộ Gia đình tự điền, đơn vị chỉnh định dạng; số quyết định không bắt buộc.
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/86 (hỏi lại khi điều khoản đổi, làm riêng); issue https://github.com/ducchetrongminh/aolam/issues/12 (xuất dữ liệu cho chủ thể dữ liệu); issue https://github.com/ducchetrongminh/aolam/issues/48 (xuất để in đoàn phả); spec 001 (Đoàn sinh); spec 002 (Huynh trưởng); spec 003 (nhập Excel: cột trại đổi từ năm sang ngày); spec 006 (xuất cả đơn vị ra Excel); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0015 (mã số nguyên)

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
Một trang A4 dọc cho mỗi người, chữ có chân, tiêu đề mục chữ hoa đậm, giá trị điền nổi bật trên đường chấm như sổ in sẵn. Hai mẫu: Đoàn sinh, Huynh trưởng (khác nhau ở mục A: Đoàn sinh có Đoàn, Đội/Chúng/Đàn, phụ huynh; Huynh trưởng có chức vụ, phụ trách Đoàn; và không in email). Giá trị nào chưa có để **đường chấm trống** (để viết tay bổ sung), không ghi "Chưa có".
- **Đầu trang**: tên đơn vị; "Số danh bộ Gia đình" và "Số danh bộ BHD" (BHD: Ban Hướng Dẫn).
- **A. Phần lý lịch**: họ và tên, ngày tháng năm sinh, nơi sinh, pháp danh, địa chỉ, ngày vào đơn vị, ngày phát nguyện, ngày Quy y, Bổn sư truyền giới, tên cha, tên mẹ; **ô ảnh 3×4** để trống (dán ảnh); Đoàn sinh thêm: Đoàn, Đội/Chúng/Đàn, vai trò, phụ huynh (tên, điện thoại) khi khác cha mẹ.
- **B. Phần tu học trường kỳ**, hai nhóm như sổ in sẵn: **1. Đoàn sinh**, mỗi bậc một dòng "Vượt bậc <tên> ngày … Quyết định số …", các bậc của mọi ngành (Đồng, Thiếu, Thanh; xem câu hỏi mở 2); **2. Huynh trưởng**: bậc Kiên, Trì, Định, Lực (Nội quy V.26). **Cả hai mẫu in cả hai nhóm**: Huynh trưởng nào cũng từng là Đoàn sinh, nên nhóm 1 của Huynh trưởng là quá trình tu học lúc còn là Đoàn sinh; nhóm 2 của Đoàn sinh để trống.
- **C. Phần trại huấn luyện**, hai nhóm tương tự: **1. Đoàn sinh**: Tuyết Sơn, Anoma – Ni Liên, Tu Đạt Đa – Tỳ Xá Khư; **2. Huynh trưởng**: Lộc Uyển, A Dục Sơn, Huyền Trang, Vạn Hạnh. Mỗi dòng "Trúng cách <tên> ngày … Quyết định số …".
- **Cuối trang**: ngày xuất, chỗ ký "Gia trưởng" và "Huynh trưởng lập hồ sơ", chỉ là khoảng trống để ký tay.
- Trại (Đoàn sinh và Huynh trưởng): lưu **ngày** (PO, 12/12/2026), thay cho "năm dự" của spec 001; vẫn có "đạt hay chưa" cho trại Đoàn sinh. Dòng trại in ngày; nếu có dự mà chưa trúng cách thì in thêm "(dự, chưa trúng cách)".

### 3. Lưu thêm thông tin để điền đủ mẫu
Thêm vào hồ sơ (nhập ở form sửa Đoàn sinh và form sửa Huynh trưởng). **Mọi trường mới đều không bắt buộc**, kể cả số quyết định (PO).
- **Cả hai**: số danh bộ Gia đình, số danh bộ BHD, nơi sinh, địa chỉ, ngày Quy y, Bổn sư truyền giới.
- **Đoàn sinh**: tên cha, tên mẹ (thêm vào tên phụ huynh có sẵn, không thay).
- **Huynh trưởng**: ngày sinh, ngày vào đơn vị, ngày phát nguyện (Đoàn sinh đã có hai trường sau; Huynh trưởng chưa có ngày sinh).
- **Quá trình tu học lúc còn là Đoàn sinh** của Huynh trưởng: nhập được đủ như Đoàn sinh (ngày lên bậc, ngày thi, trại, đạt hay chưa). Hiện form chỉ có cho Đoàn sinh, nên Huynh trưởng không nhập được (PO, 12/12/2026).
- **Quá trình tu học của Huynh trưởng**: ngày cho từng bậc Kiên, Trì, Định, Lực và từng trại Lộc Uyển, A Dục Sơn, Huyền Trang, Vạn Hạnh. Chưa có cấp Tập, Tín, Tấn, Dũng (sách tịch, làm sau).
- **Số quyết định** (chữ) cho từng bậc và từng trại của cả hai nhóm.
- **Trại lưu ngày** (không lưu năm nữa). Dữ liệu cũ: năm dự được đổi thành ngày 1 tháng 1 của năm đó (như quy ước ở spec 001 khi chỉ biết năm); người dùng sửa lại khi biết ngày.
- Các trường mới có trong tệp Excel (spec 006) và nhập từ Excel (spec 003) chỉ đổi cột trại từ năm sang ngày; các trường khác chưa nhập từ Excel.
- Điều khoản sử dụng (danh mục dữ liệu thu thập) thêm: nơi sinh, địa chỉ, tên cha mẹ, Bổn sư, số danh bộ, số quyết định.

### 3b. Số danh bộ Gia đình: tự điền khi phát nguyện, không trùng, sửa tay được (PO)
- **Một dãy số chung** cho cả đơn vị (Đoàn sinh và Huynh trưởng), **không đặt lại theo năm**. Cả Đoàn sinh và Huynh trưởng đều có số (PO, 12/12/2026).
- Đơn vị đặt **định dạng** một lần trong cài đặt đơn vị (Thường vụ, Quản trị viên): tiền tố, số chữ số của phần số, và số bắt đầu. Ví dụ tiền tố "ĐS-", 3 chữ số, bắt đầu 1 cho "ĐS-001, ĐS-002, …". Có xem trước 3 số đầu.
- **Chỉ người đã phát nguyện mới được tự điền số** (PO): KHI lưu một Đoàn sinh hoặc Huynh trưởng có ngày phát nguyện mà chưa có số THÌ ứng dụng **tự điền** số kế tiếp của dãy (thêm mới, sửa, hay nhập Excel). Chưa có ngày phát nguyện thì không tự điền. Người sửa vẫn thấy và sửa tay được số vừa điền ngay trên form.
- **Đoàn sinh lên Huynh trưởng giữ số cũ** (PO). Ứng dụng hiện chưa có việc "lên Huynh trưởng": Huynh trưởng là một hồ sơ mới. Xem câu hỏi mở 4.
- **Không được trùng** (PO): trong một đơn vị mỗi số chỉ có một người, cả Đoàn sinh lẫn Huynh trưởng (kể cả người đã nghỉ, đã chuyển đi, để số không bị cấp lại cho người khác). Sửa tay thành số của người khác thì từ chối, báo tên người đang giữ số đó. So sánh bỏ qua chữ hoa, chữ thường và khoảng trắng đầu cuối. Số tự điền bỏ qua số đã có người giữ.
- Số đã điền **sửa tay được** bất kỳ lúc nào, và xóa trống được. Sửa tay không làm đổi dãy tự động. Xóa ngày phát nguyện không xóa số đã có.
- Nút **"Điền số danh bộ cho người chưa có"** (người quản lý): điền cho mọi Đoàn sinh và Huynh trưởng đã phát nguyện còn trống, theo thứ tự ngày phát nguyện rồi mã; có hỏi xác nhận kèm số người sẽ được điền.
- **Số danh bộ BHD** do Ban Hướng Dẫn cấp trên cấp, nhập tay, không tự điền.
- Đổi định dạng không đổi số đã điền.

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
- [ ] KHI sửa Huynh trưởng THÌ nhập và lưu được ngày sinh, ngày vào, ngày phát nguyện, các trường chung, bậc và trại Huynh trưởng (ngày, số quyết định), và bậc, trại lúc còn là Đoàn sinh (ngày lên bậc, ngày thi, ngày trại, đạt hay chưa, số quyết định).
- [ ] KHI Huynh trưởng có bậc, trại lúc còn là Đoàn sinh THÌ hồ sơ xuất ra in ở mục B.1, C.1.
- [ ] KHI nhập trại THÌ nhập là ngày, không phải năm; dữ liệu cũ có năm 2020 hiển thị 01/01/2020 sau khi chuyển.
- [ ] KHI nhập ngày vào tương lai, hoặc ngày phát nguyện trước ngày vào, THÌ báo lỗi như Đoàn sinh (spec 001).
- [ ] KHI số quyết định có mà bậc hoặc trại chưa có ngày THÌ báo lỗi (như ngày thi cần ngày lên bậc); số quyết định để trống vẫn lưu được.
- [ ] KHI đơn vị đặt định dạng "ĐS-" + 3 chữ số, bắt đầu 1, rồi lưu Đoàn sinh có ngày phát nguyện mà chưa có số THÌ người đó có "ĐS-001"; người kế tiếp "ĐS-002".
- [ ] KHI lưu Đoàn sinh hoặc Huynh trưởng chưa có ngày phát nguyện THÌ không có số tự điền; thêm ngày phát nguyện rồi lưu THÌ có số.
- [ ] KHI Đoàn sinh và Huynh trưởng cùng được tự điền THÌ số lấy từ cùng một dãy, không trùng nhau.
- [ ] KHI sửa tay số danh bộ thành giá trị khác THÌ lưu giá trị đó; dãy tự động không đổi; thêm người kế tiếp vẫn nhận số kế tiếp của dãy.
- [ ] KHI sửa tay số trùng số của người khác (Đoàn sinh hoặc Huynh trưởng, hoa thường khác nhau, thừa khoảng trắng) THÌ từ chối, báo tên người đang giữ; không lưu.
- [ ] KHI bấm "Điền số danh bộ cho người chưa có" rồi xác nhận THÌ mọi Đoàn sinh và Huynh trưởng đã phát nguyện còn trống có số, theo ngày phát nguyện rồi mã; người chưa phát nguyện và người đã có số không bị đổi; số đã có người giữ (nhập tay) được bỏ qua.
- [ ] KHI đổi định dạng THÌ số của người đã có không đổi; người thêm sau theo định dạng mới.
- [ ] KHI Huynh trưởng thường (không quản lý) THÌ không đổi được định dạng; đơn vị B không đổi được định dạng của đơn vị A.
- [ ] Người quản lý đơn vị A không đọc, không sửa được các trường mới của đơn vị B.
- [ ] Tệp Excel (spec 006) có cột mới; cột "Ngày phát nguyện" là ngày phát nguyện và cột "Ngày Quy y" là ngày Quy y.
- [ ] Điều khoản sử dụng liệt kê các loại dữ liệu mới.

## Ngoài phạm vi
- Xuất nhiều người một lần, in cả sổ đoàn phả, danh bộ, báo cáo theo Nội quy.
- Ảnh chân dung (ô ảnh để trống, dán tay).
- Cấp Huynh trưởng Tập, Tín, Tấn, Dũng; sách tịch; quyết định thuyên chuyển, khen thưởng, kỷ luật.
- Nhập các trường mới từ tệp Excel (spec 003), trừ cột trại đổi sang ngày; làm sau.
- Bắt đồng ý lại điều khoản khi điều khoản đổi: ứng dụng chỉ ghi phiên bản điều khoản lúc tạo đơn vị, chưa có luồng hỏi lại; tách ra issue https://github.com/ducchetrongminh/aolam/issues/86 (PO, 12/12/2026). Spec này chỉ đổi chữ và tăng `TERMS_VERSION`.
- Điểm danh trong hồ sơ; ghi lại việc đã xuất (PO, 11/12/2026).
- Xử lý yêu cầu xóa dữ liệu, đăng xuất khỏi mọi thiết bị: tách spec riêng.
- Chủ thể dữ liệu tự tải: họ không đăng nhập; Huynh trưởng tải và gửi.
- Cập nhật hồ sơ đánh giá tác động xử lý dữ liệu (PO, 11/12/2026: khỏi).

## Câu hỏi mở (PO trả lời trước khi `/build`)
Đã trả lời 12/12/2026: hồ sơ Huynh trưởng giữ như trang chi tiết; trại lưu ngày; số quyết định không bắt buộc; **giữ 4 bậc ngành Thanh (Hòa, Minh, Kiến, Trực)**, mẫu in đủ 12 bậc; điều khoản: chỉ đổi chữ ở spec này, việc hỏi lại làm ở issue #86; số danh bộ một dãy chung, không trùng, chỉ người đã phát nguyện được tự điền, Huynh trưởng cũng có số.

4. **Đoàn sinh lên Huynh trưởng giữ số cũ**: hiện không có chức năng này; người lên Huynh trưởng được thêm thành hồ sơ Huynh trưởng mới, còn hồ sơ Đoàn sinh cũ vẫn giữ số, nên nhập lại số cũ sẽ bị từ chối vì trùng. Hai cách:
   - **(a) Khuyến nghị**: thêm nút **"Chuyển lên Huynh trưởng"** trên trang Đoàn sinh (người quản lý). Cùng một hồ sơ đổi loại: giữ nguyên mã, số danh bộ, pháp danh, ngày sinh, ngày vào, phát nguyện, Quy y, bậc và trại lúc còn là Đoàn sinh; bỏ Đoàn, Đội/Chúng/Đàn, phụ huynh. Đây cũng là cách Huynh trưởng có sẵn quá trình tu học lúc còn là Đoàn sinh mà không phải nhập lại. Là tính năng lớn, đụng spec 001, 002 và ADR 0011: nên làm spec riêng (me tạo issue), spec 009 chỉ cần số danh bộ không đổi khi đổi loại.
   - **(b)** Ở form thêm Huynh trưởng có ô "Từng là Đoàn sinh của đơn vị": chọn người, ứng dụng chuyển số sang hồ sơ mới và xóa số ở hồ sơ Đoàn sinh cũ (hồ sơ cũ chuyển sang "Đã chuyển đi"). Nhỏ hơn, nhưng để lại hai hồ sơ cho một người.
   Chọn (a) hay (b)? Trong lúc chờ, Huynh trưởng nhập số cũ của Đoàn sinh phải xóa số ở hồ sơ Đoàn sinh trước.
