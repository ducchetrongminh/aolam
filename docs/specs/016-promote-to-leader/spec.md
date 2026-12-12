# Spec 016: Promote a Đoàn sinh to Huynh trưởng (Chuyển Đoàn sinh lên Huynh trưởng)

Trạng thái: Approved
Trả lời PO 12/12/2026: đã ghi vào spec (xem "Câu hỏi mở").
Phê duyệt: PO duyệt nội dung ngày 12/12/2026; chính thức khi PO merge PR của spec này
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/87; spec 001 (Đoàn sinh); spec 002 (Huynh trưởng, tài khoản, duyệt vào đơn vị); spec 007 (điểm danh); spec 009 (số danh bộ không trùng; hồ sơ, mẫu xuất); issue https://github.com/ducchetrongminh/aolam/issues/12, https://github.com/ducchetrongminh/aolam/issues/48; ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0011 (một bảng `member`, cột `kind`; nối email vào hồ sơ Huynh trưởng chưa có tài khoản để spec sau, nay là spec này)

## Tại sao
Đoàn sinh lớn lên làm Huynh trưởng, nhưng ứng dụng chưa có việc này: Huynh trưởng là một hồ sơ mới. Hồ sơ Đoàn sinh cũ còn nguyên, nên người dùng phải nhập lại quá trình tu học lúc còn là Đoàn sinh, số danh bộ, pháp danh, ngày vào, ngày phát nguyện, ngày Quy y. Số danh bộ cũ không nhập lại được vì không được trùng (spec 009). Người chịu thiệt: Thư ký, người quản lý hồ sơ; và chính người được chuyển, vì hồ sơ đoàn phả bị đứt đoạn.

## Cái gì
PO chọn (12/12/2026): **cùng một hồ sơ, đổi loại**, không tạo hồ sơ mới.

### 1. Chuyển lên Huynh trưởng
- **Người quản lý** (Thường vụ, Quản trị viên) thấy nút "Chuyển lên Huynh trưởng" trên trang chi tiết Đoàn sinh **đang sinh hoạt** của đơn vị đang mở. Người khác không thấy nút và gọi trực tiếp thì bị từ chối.
- **Không giới hạn độ tuổi** (PO).
- Trước khi chuyển, hộp xác nhận nêu rõ: người này sẽ thành Huynh trưởng; **mất** Đoàn, Đội/Chúng/Đàn, vai trò trưởng/phó; thông tin phụ huynh được **giữ ẩn** (mục 2); **giữ** phần còn lại. Hộp có: email (tùy chọn, mục 3), **bậc đang học mới** (mục 2), chức vụ (mặc định Huynh trưởng Tập sự, mục 3b).
- Sau khi chuyển, hồ sơ nằm trong danh sách Huynh trưởng (spec 002), không còn trong danh sách Đoàn sinh.

### 2. Giữ gì, bỏ gì
| Giữ nguyên | Bỏ |
|---|---|
| Mã hồ sơ, họ tên, giới tính, pháp danh, ngày sinh | Đoàn |
| Số danh bộ Gia đình (không đổi, spec 009) và số danh bộ BHD | Đội/Chúng/Đàn, vai trò trưởng/phó |
| Nơi sinh, địa chỉ, Bổn sư truyền giới | Bậc đang học của ngành Đoàn sinh (thay bằng bậc Huynh trưởng, người quản lý chọn) |
| Ngày vào đơn vị, ngày phát nguyện, ngày Quy y | Bậc đang học (của ngành Đoàn sinh) |
| Mọi bậc và trại lúc còn là Đoàn sinh (ngày, số quyết định) | |
| Tên, SĐT phụ huynh, tên cha, tên mẹ: **giữ nhưng ẩn** (PO), không hiện, không xuất, không vào tệp Excel của Huynh trưởng; hiện lại nếu chuyển ngược | |
| Điểm danh cũ (spec 007) | |

- Quá trình tu học lúc còn là Đoàn sinh hiện ở nhóm "Đoàn sinh" của hồ sơ Huynh trưởng (spec 009); ngày bậc, trại của Huynh trưởng (Kiên, Trì, Định, Lực; Lộc Uyển, …) để trống, nhập sau.
- **Bậc đang học mới** (PO): lúc chuyển, người quản lý chọn bậc Huynh trưởng đang học (Kiên, Trì, Định, Lực). Điền sẵn Trì, vì thường người lên Huynh trưởng đã đi trại Lộc Uyển; chọn lại được, hoặc để trống. Người quản lý nhập luôn ngày trại Lộc Uyển được ở form sửa (spec 009), không bắt buộc.
- Phụ trách Đoàn **không** gán khi chuyển; người quản lý gán sau như thường (spec 002). Chức vụ: mục 3b.
- Điểm danh cũ giữ nguyên, vẫn ghi người này là Đoàn sinh ở các buổi đã qua; sĩ số đã lưu không đổi.

### 3. Đăng nhập: mời và duyệt như thường
Hồ sơ vừa chuyển **chưa có tài khoản** nên chưa đăng nhập được (ADR 0011).
- Nếu người quản lý nhập email lúc chuyển, email đó vào **danh sách email** của đơn vị và gắn với hồ sơ này (spec 002). Khi người đó đăng nhập Google bằng email ấy qua link đơn vị, họ vào thẳng **chính hồ sơ này** (không tạo hồ sơ thứ hai).
- Nếu không nhập email lúc chuyển, người quản lý thêm sau; hoặc khi người đó gửi yêu cầu tham gia qua link, người duyệt chọn **nối với hồ sơ Huynh trưởng chưa có tài khoản** (thay vì tạo mới).
- Chưa có tài khoản thì vẫn là Huynh trưởng trong danh sách, xuất hồ sơ được (spec 009).

### 3b. Chức vụ khi chuyển (PO)
- Mặc định gán **Huynh trưởng Tập sự** (spec 002; không phụ trách Đoàn, không quyền quản lý). Người quản lý bỏ chọn hoặc chọn chức vụ khác ngay trên hộp chuyển; việc gán theo đúng luật spec 002 (số lượng tối đa, ai được gán Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên). Sau đó gán, đổi tiếp như thường.

### 3c. Chuyển ngược về Đoàn sinh (PO)
- Người quản lý thấy nút "Chuyển về Đoàn sinh" trên trang Huynh trưởng. Hộp xác nhận bắt chọn **Đoàn** (bắt buộc, Đoàn cùng giới tính hoặc Đoàn Chung, spec 001) và tùy chọn Đội/Chúng/Đàn; nêu rõ sẽ **mất** chức vụ, phụ trách Đoàn, quyền Quản trị viên, tài khoản đăng nhập; hồ sơ, số danh bộ, bậc, trại, thông tin phụ huynh cũ (nếu có) được giữ.
- Không chuyển về được nếu đó là người quản lý cuối cùng còn sinh hoạt của đơn vị (spec 002: đơn vị luôn còn ít nhất một người quản lý).
- Chỉ người quản lý; người quản lý không tự chuyển mình về.

### 4. Số danh bộ
Số danh bộ Gia đình không đổi khi đổi loại; không tự điền lại, không cấp lại số cũ cho người khác (spec 009).

## User stories
- Là Thư ký, tôi muốn chuyển một Đoàn sinh lớn lên làm Huynh trưởng bằng một nút để không phải nhập lại hồ sơ và số danh bộ.
- Là Huynh trưởng mới (vốn là Đoàn sinh), tôi muốn quá trình tu học cũ của mình còn nguyên để hồ sơ đoàn phả liền mạch.
- Là Gia trưởng, tôi muốn người mới chuyển lên vào đơn vị qua mời và duyệt như mọi Huynh trưởng để việc phân quyền không bị lách.

## Tiêu chí chấp nhận
Chuyển
- [ ] KHI người quản lý mở trang một Đoàn sinh đang sinh hoạt THÌ thấy nút "Chuyển lên Huynh trưởng"; Huynh trưởng thường, Đoàn trưởng/phó (không quản lý) không thấy.
- [ ] KHI người không phải người quản lý gọi trực tiếp việc chuyển THÌ bị từ chối và hồ sơ không đổi.
- [ ] KHI chuyển một Đoàn sinh đã nghỉ hoặc đã chuyển đi, hoặc một Huynh trưởng THÌ bị từ chối.
- [ ] KHI bấm chuyển THÌ hộp xác nhận liệt kê dữ liệu sẽ mất; hủy thì hồ sơ không đổi.
- [ ] KHI xác nhận THÌ hồ sơ có `kind` Huynh trưởng, mã không đổi, không còn trong danh sách Đoàn sinh, có trong danh sách Huynh trưởng.
- [ ] KHI chuyển THÌ giữ đủ các trường ở cột "Giữ nguyên" và bỏ đủ các trường ở cột "Bỏ" (kể cả vai trò trưởng/phó Đội; Đội không còn trưởng đó).
- [ ] KHI chuyển xong THÌ hồ sơ Huynh trưởng không có chức vụ, không phụ trách Đoàn nào, quyền quản lý không có.
- [ ] KHI chuyển hai lần liên tiếp (hai tab) THÌ lần hai bị từ chối, hồ sơ không hỏng.
- [ ] KHI chuyển lúc Đoàn sinh vừa bị người khác đánh dấu nghỉ THÌ không tạo trạng thái lỗi (một trong hai thành công).

Số danh bộ
- [ ] KHI chuyển THÌ hộp có bậc đang học điền sẵn Trì; lưu thì bậc đang học của hồ sơ đúng bậc đã chọn (hoặc trống nếu bỏ).
- [ ] KHI chuyển có chọn chức vụ mặc định THÌ hồ sơ có chức vụ Huynh trưởng Tập sự; bỏ chọn thì không có; chọn chức vụ vi phạm luật spec 002 (vd. Gia trưởng thứ hai, người không đủ quyền gán Gia trưởng) THÌ bị từ chối, hồ sơ chưa chuyển.
- [ ] KHI chuyển rồi xuất hồ sơ hoặc xem hồ sơ Huynh trưởng THÌ không thấy thông tin phụ huynh; tệp Excel (spec 006) không có.
- [ ] KHI chuyển Đoàn sinh có số danh bộ THÌ Huynh trưởng giữ đúng số đó; số không bị cấp lại cho người khác.
- [ ] KHI chuyển Đoàn sinh chưa có số mà đã phát nguyện THÌ không tự điền ngoài quy tắc spec 009 (như khi lưu bình thường).

Đăng nhập
- [ ] KHI nhập email lúc chuyển THÌ email vào danh sách email, gắn với hồ sơ; người đó đăng nhập bằng email ấy qua link đơn vị thì vào thẳng chính hồ sơ này, không sinh hồ sơ mới.
- [ ] KHI email đã có trong đơn vị (Huynh trưởng, danh sách email, hoặc yêu cầu chờ) THÌ từ chối, báo rõ.
- [ ] KHI không nhập email THÌ chuyển được; hồ sơ chưa đăng nhập được.
- [ ] KHI người chưa có tài khoản gửi yêu cầu qua link THÌ người duyệt chọn được nối với hồ sơ chưa có tài khoản; nối xong thì không còn hồ sơ trùng.

Chuyển ngược
- [ ] KHI người quản lý chuyển Huynh trưởng về Đoàn sinh, chọn Đoàn THÌ hồ sơ có `kind` Đoàn sinh, đúng Đoàn đã chọn, mất chức vụ, phụ trách Đoàn, quyền Quản trị viên và tài khoản; mã, số danh bộ, bậc, trại không đổi; thông tin phụ huynh cũ hiện lại.
- [ ] KHI chuyển về mà chưa chọn Đoàn, chọn Đoàn khác giới tính, hoặc người đó là người quản lý cuối cùng THÌ bị từ chối.
- [ ] KHI người không phải người quản lý gọi chuyển ngược THÌ bị từ chối.

Dữ liệu cũ, cách ly
- [ ] KHI chuyển THÌ điểm danh cũ của người đó vẫn xem được, đúng như trước.
- [ ] KHI xuất hồ sơ sau khi chuyển THÌ dùng mẫu Huynh trưởng, nhóm "Đoàn sinh" còn đủ bậc, trại cũ (spec 009).
- [ ] KHI người quản lý đơn vị A gọi chuyển hồ sơ thuộc đơn vị B THÌ bị từ chối như không tồn tại (ADR 0006).

## Ngoài phạm vi
- Chuyển hàng loạt nhiều người một lần.
- Nhập bậc, trại Huynh trưởng (Kiên, Trì, …): có sẵn ở spec 009, nhập tay.
- Chuyển đơn vị khác (chỉ đổi loại trong một đơn vị).
- Cấp sách tịch Huynh trưởng (Tập, Tín, Tấn, Dũng).

## Câu hỏi mở
Đã trả lời 12/12/2026 (PO): (1) cho chuyển ngược; (2) giữ thông tin phụ huynh, ẩn; (3) không giới hạn tuổi; (4) người quản lý chọn bậc đang học mới, thường là Trì sau trại Lộc Uyển; (5) làm luôn việc nối email, gồm cả nối khi duyệt yêu cầu; (6) mặc định gán Huynh trưởng Tập sự, vẫn chọn được chức vụ khác.

Không còn câu hỏi mở.
