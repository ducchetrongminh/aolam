# Spec 016: Promote a Đoàn sinh to Huynh trưởng (Chuyển Đoàn sinh lên Huynh trưởng)

Trạng thái: Draft
Phê duyệt: chưa; chính thức khi PO merge PR của spec này
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/87; spec 001 (Đoàn sinh); spec 002 (Huynh trưởng, tài khoản, duyệt vào đơn vị); spec 007 (điểm danh); spec 009 (số danh bộ không trùng; hồ sơ, mẫu xuất); issue https://github.com/ducchetrongminh/aolam/issues/12, https://github.com/ducchetrongminh/aolam/issues/48; ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0011 (một bảng `member`, cột `kind`; nối email vào hồ sơ Huynh trưởng chưa có tài khoản để spec sau, nay là spec này)

## Tại sao
Đoàn sinh lớn lên làm Huynh trưởng, nhưng ứng dụng chưa có việc này: Huynh trưởng là một hồ sơ mới. Hồ sơ Đoàn sinh cũ còn nguyên, nên người dùng phải nhập lại quá trình tu học lúc còn là Đoàn sinh, số danh bộ, pháp danh, ngày vào, ngày phát nguyện, ngày Quy y. Số danh bộ cũ không nhập lại được vì không được trùng (spec 009). Người chịu thiệt: Thư ký, người quản lý hồ sơ; và chính người được chuyển, vì hồ sơ đoàn phả bị đứt đoạn.

## Cái gì
PO chọn (12/12/2026): **cùng một hồ sơ, đổi loại**, không tạo hồ sơ mới.

### 1. Chuyển lên Huynh trưởng
- **Người quản lý** (Thường vụ, Quản trị viên) thấy nút "Chuyển lên Huynh trưởng" trên trang chi tiết Đoàn sinh **đang sinh hoạt** của đơn vị đang mở. Người khác không thấy nút và gọi trực tiếp thì bị từ chối.
- Trước khi chuyển, hộp xác nhận nêu rõ: người này sẽ thành Huynh trưởng; **mất** Đoàn, Đội/Chúng/Đàn, vai trò trưởng/phó, thông tin phụ huynh (tên, SĐT, tên cha mẹ); **giữ** phần còn lại. Có nhập tùy chọn email (mục 2).
- Sau khi chuyển, hồ sơ nằm trong danh sách Huynh trưởng (spec 002), không còn trong danh sách Đoàn sinh.

### 2. Giữ gì, bỏ gì
| Giữ nguyên | Bỏ |
|---|---|
| Mã hồ sơ, họ tên, giới tính, pháp danh, ngày sinh | Đoàn |
| Số danh bộ Gia đình (không đổi, spec 009) và số danh bộ BHD | Đội/Chúng/Đàn, vai trò trưởng/phó |
| Nơi sinh, địa chỉ, Bổn sư truyền giới | Tên, SĐT phụ huynh; tên cha, tên mẹ |
| Ngày vào đơn vị, ngày phát nguyện, ngày Quy y | Bậc đang học (của ngành Đoàn sinh) |
| Mọi bậc và trại lúc còn là Đoàn sinh (ngày, số quyết định) | |
| Điểm danh cũ (spec 007) | |

- Quá trình tu học lúc còn là Đoàn sinh hiện ở nhóm "Đoàn sinh" của hồ sơ Huynh trưởng (spec 009); bậc, trại của Huynh trưởng (Kiên, Trì, Định, Lực; Lộc Uyển, …) để trống, nhập sau.
- Chức vụ và phụ trách Đoàn **không** gán khi chuyển; người quản lý gán sau như thường (spec 002).
- Điểm danh cũ giữ nguyên, vẫn ghi người này là Đoàn sinh ở các buổi đã qua; sĩ số đã lưu không đổi.

### 3. Đăng nhập: mời và duyệt như thường
Hồ sơ vừa chuyển **chưa có tài khoản** nên chưa đăng nhập được (ADR 0011).
- Nếu người quản lý nhập email lúc chuyển, email đó vào **danh sách email** của đơn vị và gắn với hồ sơ này (spec 002). Khi người đó đăng nhập Google bằng email ấy qua link đơn vị, họ vào thẳng **chính hồ sơ này** (không tạo hồ sơ thứ hai).
- Nếu không nhập email lúc chuyển, người quản lý thêm sau; hoặc khi người đó gửi yêu cầu tham gia qua link, người duyệt chọn **nối với hồ sơ Huynh trưởng chưa có tài khoản** (thay vì tạo mới).
- Chưa có tài khoản thì vẫn là Huynh trưởng trong danh sách, xuất hồ sơ được (spec 009).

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
- [ ] KHI chuyển Đoàn sinh có số danh bộ THÌ Huynh trưởng giữ đúng số đó; số không bị cấp lại cho người khác.
- [ ] KHI chuyển Đoàn sinh chưa có số mà đã phát nguyện THÌ không tự điền ngoài quy tắc spec 009 (như khi lưu bình thường).

Đăng nhập
- [ ] KHI nhập email lúc chuyển THÌ email vào danh sách email, gắn với hồ sơ; người đó đăng nhập bằng email ấy qua link đơn vị thì vào thẳng chính hồ sơ này, không sinh hồ sơ mới.
- [ ] KHI email đã có trong đơn vị (Huynh trưởng, danh sách email, hoặc yêu cầu chờ) THÌ từ chối, báo rõ.
- [ ] KHI không nhập email THÌ chuyển được; hồ sơ chưa đăng nhập được.
- [ ] KHI người chưa có tài khoản gửi yêu cầu qua link THÌ người duyệt chọn được nối với hồ sơ chưa có tài khoản; nối xong thì không còn hồ sơ trùng.

Dữ liệu cũ, cách ly
- [ ] KHI chuyển THÌ điểm danh cũ của người đó vẫn xem được, đúng như trước.
- [ ] KHI xuất hồ sơ sau khi chuyển THÌ dùng mẫu Huynh trưởng, nhóm "Đoàn sinh" còn đủ bậc, trại cũ (spec 009).
- [ ] KHI người quản lý đơn vị A gọi chuyển hồ sơ thuộc đơn vị B THÌ bị từ chối như không tồn tại (ADR 0006).

## Ngoài phạm vi
- Chuyển ngược Huynh trưởng về Đoàn sinh (xem câu hỏi mở 1).
- Chuyển hàng loạt nhiều người một lần.
- Nhập bậc, trại Huynh trưởng (Kiên, Trì, …): có sẵn ở spec 009, nhập tay.
- Chuyển đơn vị khác (chỉ đổi loại trong một đơn vị).
- Cấp sách tịch Huynh trưởng (Tập, Tín, Tấn, Dũng).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. **Chuyển ngược** được không? Đề xuất: không có nút; nhầm thì người quản lý sửa tay (mất dữ liệu phụ huynh đã bỏ).
2. **Thông tin phụ huynh** bị xóa hẳn khi chuyển (đề xuất: xóa hẳn, vì dữ liệu cá nhân không còn mục đích), hay giữ ẩn phòng chuyển ngược?
3. **Điều kiện chuyển**: chỉ Đoàn sinh đang sinh hoạt (đề xuất), hay có độ tuổi tối thiểu? (NQ không bắt buộc nên đề xuất không giới hạn.)
4. **Bậc đang học**: bỏ khi chuyển (đề xuất), hay đổi thành bậc đã đạt cao nhất?
5. **Gắn email vào hồ sơ có sẵn**: đề xuất làm trong spec này (mục 3), gồm cả lựa chọn "nối hồ sơ" khi duyệt yêu cầu. Chấp nhận, hay chỉ làm nhập email lúc chuyển?
6. **Huynh trưởng Tập sự**: có tự gán chức vụ "Huynh trưởng Tập sự" khi chuyển không? Đề xuất: không, người quản lý gán.
