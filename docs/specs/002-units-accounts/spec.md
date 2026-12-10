# Spec 002: Units, accounts, login, roles (Tạo đơn vị, tài khoản, đăng nhập, chức vụ)

Trạng thái: Implemented
Phê duyệt: 06/12/2026, https://github.com/ducchetrongminh/aolam/pull/6
Sửa đổi: trang tạo đơn vị hỏi luôn các Đoàn, mỗi Đoàn có giới tính (điền sẵn 6 Đoàn) và cho người
tạo chọn mình làm Đoàn trưởng hoặc Đoàn phó của một Đoàn (PO, 06/12/2026, trả lời câu hỏi của
spec 003).
Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/7.
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/4; ADR 0006 (cách ly dữ liệu
giữa các đơn vị); spec 001 (phần Quyền); quy trình `docs/domain/processes/leaders-and-positions.md`;
`NQ III.15.4.b–c`, `NQ III.16.4`, `NQ VI.30.2`.
Sửa đổi: 07/12/2026 — khi xóa hẳn Huynh trưởng đã đồng ý điều khoản dữ liệu lúc tạo đơn vị,
email của họ vẫn giữ trong bản ghi đồng ý điều khoản, làm bằng chứng đồng ý (PO, trả lời câu hỏi
ở https://github.com/ducchetrongminh/aolam/pull/9).
Sửa đổi: 07/12/2026 — giao diện dùng được cả trên máy tính (laptop, màn hình rộng), không chỉ điện
thoại (PO). Phê duyệt sửa đổi: khi PO merge https://github.com/ducchetrongminh/aolam/pull/17.
Sửa đổi: 07/12/2026 — Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên được tự gán chức vụ cho mình (vì
vốn đã có quyền then chốt); chỉ người khác nhóm đó bị cấm tự gán (PO). Phê duyệt sửa đổi: khi PO merge
https://github.com/ducchetrongminh/aolam/pull/23.
Sửa đổi: 08/12/2026 — Huynh trưởng lưu như một thành viên (cùng bảng với Đoàn sinh, spec 001) kèm tài khoản
đăng nhập (ADR 0011); hành vi với người dùng không đổi. Hồ sơ Huynh trưởng không có tài khoản, và nối
email vào hồ sơ Huynh trưởng có sẵn, để spec sau (PO). Phê duyệt sửa đổi: khi PO merge
https://github.com/ducchetrongminh/aolam/pull/43.
Phụ thuộc: spec trang giới thiệu (dòng "không chính thức", nội dung điều khoản) phải xong trước
khi đơn vị thật dùng ứng dụng (PO, 06/12/2026). Spec 001 được sửa kèm theo (Quản trị viên, người
quản lý giao tạm) ở một PR riêng.

## Tại sao
Spec 001 (Danh sách Đoàn sinh) đã Approved nhưng chưa dùng được: ứng dụng chưa có đơn vị, chưa
có ai đăng nhập, và chưa biết ai giữ chức vụ gì, ai phụ trách Đoàn nào để áp quyền. Ứng dụng
dùng chung cho mọi đơn vị, do dự án cộng đồng vận hành; Huynh trưởng tự tạo đơn vị của mình,
không chờ người vận hành (ADR 0006, PO 06/12/2026). Huynh trưởng nhiều độ tuổi, ít rành kỹ
thuật, dùng điện thoại, nên vào ứng dụng phải đơn giản.

## Cái gì
Cách vào ứng dụng giống Slack (PO, 06/12/2026): mỗi đơn vị là một "không gian" riêng, có một link
chung.
- Đăng nhập bằng tài khoản Google (PO, 06/12/2026). Đăng nhập một lần trên điện thoại thì dùng
  được lâu.
- Bất kỳ Huynh trưởng nào cũng tạo được đơn vị, kể cả không thuộc Thường vụ (vd. Huynh trưởng trẻ
  dùng thử, hoặc được giao quản lý ứng dụng). Người tạo là **Quản trị viên** đầu tiên (PO).
- Mỗi đơn vị có **một link chung** để gửi qua Zalo. Người mở link đăng nhập Google: nếu email đã
  có trong **danh sách email** do người quản lý nhập sẵn thì vào ngay; nếu không thì gửi **yêu cầu
  tham gia** và chờ duyệt (PO). Chỉ vào đơn vị có sẵn được qua link; trang đầu không gợi ý đơn vị
  nào, để đơn vị giả không tự hiện ra trước Huynh trưởng thật (PO, 06/12/2026).
- **Người quản lý** = Thường vụ và Quản trị viên (PO). Họ duyệt yêu cầu, gán chức vụ, phụ trách
  Đoàn, quyền Quản trị viên, đổi trạng thái hoặc xóa Huynh trưởng.
- Mọi Huynh trưởng đang sinh hoạt của đơn vị (kể cả không chức vụ, Tập sự) đăng nhập được; Đoàn
  sinh, phụ huynh thì không.
- Một Huynh trưởng có thể thuộc nhiều đơn vị, chuyển qua lại như các workspace của Slack; mỗi lúc chỉ
  làm việc trong một đơn vị. Không ai thấy hoặc vào được đơn vị mình không thuộc (ADR 0006).

### Đơn vị
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Tỉnh / thành phố | Có | Phân biệt các đơn vị trùng tên; chọn từ danh sách hành chính 2 cấp mới nhất (PO) |
| Phường / xã | Có | Như trên, chọn trong tỉnh/thành đã chọn (PO) |
| Tên đơn vị (vd. "GĐPT Chánh Pháp") | Có | Hiện trong ứng dụng; tên Chùa / Niệm Phật đường / đơn vị (`NQ III.15`) |
| Tên tự viện (vd. "Chùa Quán Sứ") | Có (PO, 07/12/2026) | Tên tự viện quan trọng để nhận ra đơn vị; hiện ở danh sách trang tạo đơn vị |
| Địa chỉ tự viện (số nhà, tên đường) | Có | Phân biệt hai đơn vị trùng tên trong cùng phường/xã (PO, 06/12/2026) |

Các thông tin này chỉ để phân biệt, không chặn trùng: hai đơn vị trùng hết vẫn tạo được (PO).

Khi tạo đơn vị, ứng dụng ghi lại ai đã đồng ý điều khoản dữ liệu, phiên bản điều khoản nào, lúc nào
— làm bằng cho việc đơn vị là bên kiểm soát dữ liệu (PO, 06/12/2026).

### Huynh trưởng
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Họ và tên | Có | Nhận diện trong đơn vị |
| Pháp danh | Không; riêng người tạo đơn vị phải nhập khi tạo (PO, 07/12/2026) | Nhận diện |
| Email (tài khoản Google) | Có | Đăng nhập; mọi Huynh trưởng đang sinh hoạt của đơn vị thấy — đã được nhận vào đơn vị là được tin cậy (PO, 06/12/2026) |
| Trạng thái: Đang sinh hoạt / Đã nghỉ | Có (mặc định Đang sinh hoạt) | Chỉ Đang sinh hoạt mới đăng nhập được; giữ hồ sơ khi nghỉ để đưa lại được (PO) |

Không lưu thêm gì (sách tịch, cấp, bậc học thuộc spec sau; `docs/constitution.md` VI).

Mỗi email xuất hiện tối đa một lần trong một đơn vị (Huynh trưởng, danh sách email, hoặc yêu cầu
tham gia). Một tài khoản Google thì không giới hạn số đơn vị: có thể là Huynh trưởng ở nhiều đơn vị
(vd. đang sinh hoạt ở đơn vị A, thực tập ở đơn vị B), tạo nhiều đơn vị (kể cả đơn vị dùng thử), có
yêu cầu chờ ở nhiều đơn vị (PO, 06/12/2026). Mỗi đơn vị giữ hồ sơ riêng của họ (họ tên, pháp danh,
chức vụ, trạng thái); đơn vị này không biết họ còn ở đơn vị nào khác. Người đã đăng nhập mà chưa
thuộc đơn vị nào và chưa gửi yêu cầu nào thì ứng dụng không lưu gì về họ.

### Quản trị viên, chức vụ, phụ trách Đoàn
**Quản trị viên** là quyền quản lý ứng dụng của đơn vị, không phải chức vụ trong Nội quy (PO). Một
đơn vị có thể có nhiều Quản trị viên; Quản trị viên có hoặc không giữ chức vụ. Quản trị viên có
mọi quyền của Thường vụ trong spec 001, kể cả chuyển Đoàn (PO, 06/12/2026).
Vì vậy Gia trưởng, Liên Đoàn trưởng, Thư ký đã có đủ quyền như Quản trị viên ngay khi được gán
chức vụ, không cần gán thêm quyền Quản trị viên.

| Chức vụ | Theo | Mỗi đơn vị có (PO) |
|---|---|---|
| Gia trưởng | `NQ III.16.4.a` | Tối đa 1 người |
| Liên Đoàn trưởng | `NQ III.16.4.b` | Tối đa 1 người |
| Liên Đoàn phó | `NQ III.16.4.c` | Không giới hạn |
| Thư ký | `NQ III.16.4.d` | Tối đa 1 người |
| Thủ quỹ | `NQ III.16.4.e` | Tối đa 1 người |
| Đoàn trưởng của một Đoàn | `NQ III.15.4.a`, `NQ III.16.4.g` | Tối đa 1 người mỗi Đoàn |
| Đoàn phó của một Đoàn | `NQ III.15.4.a`, `NQ III.16.4.g` | Tối đa 2 người mỗi Đoàn |
| Huynh trưởng Tập sự | `NQ VI.30.2` | Không giới hạn; không phụ trách Đoàn, không có quyền quản lý (PO, 07/12/2026) |

- Năm chức vụ đầu là **Thường vụ** (`NQ III.15.4.c`). Một Huynh trưởng giữ được nhiều chức vụ (PO).
- Huynh trưởng **phụ trách** Đoàn X nếu là Đoàn trưởng, Đoàn phó của Đoàn X, hoặc được người quản
  lý **giao tạm** Đoàn X dù không giữ chức vụ ở Đoàn đó (spec 001). Giao tạm không có ngày kết
  thúc; người quản lý gỡ khi xong (PO, 06/12/2026). Một người phụ trách được nhiều Đoàn.
- Các Đoàn đầu tiên được nhập ngay khi tạo đơn vị (PO, 06/12/2026). Trang tạo đơn vị điền sẵn 6
  Đoàn, người tạo sửa tên, ngành, giới tính, bỏ hoặc thêm được, miễn còn ít nhất một (PO):

  | Đoàn điền sẵn | Ngành | Giới tính (spec 001) |
  |---|---|---|
  | Oanh Vũ Nam, Oanh Vũ Nữ | Đồng | Nam, Nữ |
  | Thiếu Nam, Thiếu Nữ | Thiếu | Nam, Nữ |
  | Thanh Nam, Thanh Nữ | Thanh | Nam, Nữ |

  Tên theo cách gọi Đoàn của PO (06/12/2026); "Nam/Nữ Oanh Vũ" là cách gọi người.

  Mục đích: đơn vị dùng được ngay, vd. nhập danh sách Đoàn sinh (spec 003). Sau đó Thường vụ, Quản trị viên tạo thêm, đổi tên, xóa
  Đoàn ở spec 001 (sửa đổi tại https://github.com/ducchetrongminh/aolam/pull/8). Spec này gán
  người vào Đoàn đã có.

### Quyền
| Ai | Được làm |
|---|---|
| Người quản lý: Thường vụ, Quản trị viên (PO) | Xem, sao chép, đổi link đơn vị; thêm, xóa email trong danh sách email; duyệt, từ chối yêu cầu tham gia; gán, gỡ chức vụ, quyền Quản trị viên, giao tạm Đoàn (trừ các việc ở dòng dưới); sửa họ tên, pháp danh của mọi Huynh trưởng; đổi trạng thái, xóa Huynh trưởng; sửa thông tin đơn vị; xóa đơn vị chưa có Đoàn sinh nào |
| Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên (PO, 06/12/2026) | Thêm nữa: gán, gỡ chức vụ Gia trưởng, Liên Đoàn trưởng, Thư ký và quyền Quản trị viên. Người không thuộc nhóm này không tự gán chức vụ hay quyền Quản trị viên cho chính mình (trừ lúc tạo đơn vị); người thuộc nhóm này tự gán được |
| Mọi Huynh trưởng đang sinh hoạt | Xem danh sách Huynh trưởng kèm pháp danh, email, chức vụ, Quản trị viên hay không, Đoàn phụ trách; sửa họ tên, pháp danh của chính mình; tự rời đơn vị; đăng xuất |

Đơn vị luôn phải còn ít nhất một người quản lý đang sinh hoạt, để đơn vị không tự khóa mình.

## User stories
- Là Huynh trưởng (Thường vụ hoặc không), tôi muốn tự tạo đơn vị trên điện thoại, để bắt đầu dùng
  thử hoặc nhập danh sách Đoàn sinh mà không phải chờ ai.
- Là người quản lý, tôi muốn gửi một link chung vào nhóm Zalo của Ban Huynh trưởng, để mọi người tự
  vào mà tôi không phải gửi riêng từng người.
- Là người quản lý, tôi muốn nhập sẵn email của các Huynh trưởng tôi biết, để họ vào ngay không phải
  chờ duyệt.
- Là Huynh trưởng, tôi muốn bấm link, đăng nhập Google và vào đơn vị của mình.
- Là Huynh trưởng lớn tuổi, tôi muốn mở ứng dụng là vào được, không phải đăng nhập lại mỗi tuần.
- Là người quản lý, tôi muốn ghi ai giữ chức vụ gì, ai phụ trách Đoàn nào, để họ có đúng quyền ở
  spec 001.
- Là Gia trưởng, tôi muốn giao cho một Huynh trưởng trẻ quyền Quản trị viên, để họ lo phần ứng dụng.
- Là người quản lý, tôi muốn đánh dấu Huynh trưởng đã nghỉ, để họ không xem được dữ
  liệu Đoàn sinh nữa mà hồ sơ vẫn còn.
- Là Huynh trưởng, tôi muốn xem trong đơn vị ai giữ chức vụ gì, ai phụ trách Đoàn nào.

## Tiêu chí chấp nhận
Đăng nhập, vào đơn vị
- [ ] KHI người chưa đăng nhập mở bất kỳ trang nào (trừ trang đầu và trang link đơn vị) THÌ không
  thấy dữ liệu nào của đơn vị nào và được đưa tới đăng nhập; đăng nhập xong thì về đúng trang đã
  mở.
- [ ] KHI đăng nhập Google từ trang đầu (không qua link đơn vị) THÌ, xét theo thứ tự:
  1. trên máy này đã từng mở một đơn vị mà họ vẫn đang sinh hoạt (kể cả đơn vị vừa được duyệt yêu
     cầu gửi từ máy này) → vào thẳng đơn vị mở gần nhất trên máy này;
  2. còn lại, nếu đang sinh hoạt ở đúng một đơn vị → vào thẳng đơn vị đó;
  3. còn lại → trang "Đơn vị của tôi".
- [ ] KHI mở trang "Đơn vị của tôi" (có ở menu của mọi trang) THÌ thấy tên các đơn vị mình đang sinh
  hoạt, các yêu cầu đang chờ (mỗi cái có nút hủy), và nút "Tạo đơn vị mới". KHI không có đơn vị và
  yêu cầu nào (kể cả người có hồ sơ Đã nghỉ ở đơn vị nào đó, hoặc có email trong danh sách email
  của đơn vị nào đó) THÌ thấy hướng dẫn "Mở link đơn vị do Huynh trưởng của đơn vị bạn gửi" và nút
  "Tạo đơn vị mới"; không thấy tên đơn vị nào khác.
- [ ] KHI chọn một đơn vị THÌ trang mở ra chỉ hiện dữ liệu và quyền của đơn vị đó; tên đơn vị đang mở
  luôn hiện ở đầu trang. Đơn vị đang mở là đơn vị ghi trên chính trang đó, không phụ thuộc trang
  khác: KHI một trang của đơn vị A đang mở (vd. ở tab khác) mà người dùng chuyển sang đơn vị B ở
  nơi khác, rồi quay lại lưu trên trang của A THÌ dữ liệu vào A (nếu họ vẫn đang sinh hoạt ở A),
  không bao giờ vào B.
- [ ] KHI Huynh trưởng đang làm việc trong đơn vị A mà bị đổi sang "Đã nghỉ" hoặc bị xóa ở A THÌ từ
  yêu cầu kế tiếp không xem, không lưu được gì của A và được đưa về "Đơn vị của tôi"; các đơn vị
  khác của họ không bị ảnh hưởng.
- [ ] KHI Huynh trưởng đã đăng nhập trên một điện thoại và mở lại ứng dụng trong vòng 30 ngày kể từ
  lần dùng gần nhất THÌ vào thẳng (PO). KHI quá 30 ngày không dùng THÌ phải đăng nhập lại.
- [ ] KHI bấm "Đăng xuất" THÌ trên máy đó phải đăng nhập lại mới xem được dữ liệu.

Tạo đơn vị
- [ ] KHI người đã đăng nhập chọn "Tạo đơn vị mới" THÌ đi qua từng màn hình, mỗi màn hình một việc
  (PO, 07/12/2026), có nút "Quay lại" ở mọi màn hình và không mất những gì đã nhập: (1) chọn
  tỉnh/thành rồi phường/xã; (2) tên đơn vị, tên tự viện, địa chỉ tự viện (cả hai bắt buộc; kèm danh sách đơn vị đã có, xem dưới);
  (3) các Đoàn của đơn vị (mỗi Đoàn: tên, ngành Đồng / Thiếu / Thanh, giới tính Nam / Nữ / Chung;
  ít nhất một Đoàn); (4) về mình: họ tên, pháp danh (cả hai bắt buộc), chức vụ; (5) xem lại và đánh
  dấu đồng ý điều khoản dữ liệu. Chỉ khi xong màn hình cuối đơn vị mới được tạo, cùng các Đoàn đó;
  họ là Huynh trưởng đầu tiên, là Quản trị viên, giữ các chức vụ đã chọn (Đoàn trưởng, Đoàn phó thì
  phụ trách Đoàn đó), và vào thẳng đơn vị mới. Người đang thuộc đơn vị khác cũng tạo được (PO,
  06/12/2026).
- [ ] KHI chọn chức vụ cho mình (màn hình 4) THÌ chọn được: các chức vụ Thường vụ (nhiều chức vụ
  được); và một trong Đoàn trưởng, Đoàn phó, Huynh trưởng Tập sự. Chọn Đoàn trưởng hoặc Đoàn phó
  THÌ phải chọn tiếp Đoàn nào trong các Đoàn vừa nhập (PO, 07/12/2026). Không chọn chức vụ nào
  cũng được; không kiểm tra chồng chéo giữa các chức vụ (vd. Tập sự cùng chức vụ Thường vụ): người
  dùng tự chịu trách nhiệm (PO, 07/12/2026); chức vụ khác do người quản lý khác gán sau. KHI Đoàn đã chọn bị bỏ ở màn hình 3 THÌ
  phải chọn lại Đoàn.
- [ ] KHI mở màn hình các Đoàn THÌ có sẵn 6 Đoàn như bảng ở "Quản trị viên, chức vụ, phụ trách
  Đoàn"; sửa tên, ngành, giới tính, bỏ, thêm Đoàn được; tạo đơn vị mà không sửa gì THÌ đơn vị có
  đúng 6 Đoàn đó.
- [ ] KHI tạo đơn vị thiếu thông tin bắt buộc (kể cả pháp danh), chưa có Đoàn nào, có Đoàn chưa có
  tên, chưa chọn ngành hoặc giới tính, hai Đoàn trùng tên (không phân biệt hoa thường và khoảng
  trắng thừa, vd. "Đoàn 1" và "đoàn  1"), hoặc chưa đồng ý điều khoản THÌ không qua được màn hình
  đó và thấy rõ ô nào sai. Điều khoản mở xem được ngay từ màn hình cuối. Trang điều khoản xem được cả khi chưa đăng nhập
  (PO, 07/12/2026).
- [ ] KHI chọn xong tỉnh/thành và phường/xã ở trang tạo đơn vị THÌ thấy danh sách tên các đơn vị đã
  có ở phường/xã đó, kèm tên tự viện và địa chỉ tự viện (không hiện ngày tạo; PO, 07/12/2026), và lời nhắc "Đơn vị của bạn đã có? Xin link từ Huynh trưởng
  của đơn vị thay vì tạo mới" (PO, 06/12/2026; để hai Huynh trưởng cùng đơn vị không cùng tạo thử).
  Danh sách không có nút vào hay gửi yêu cầu, không hiện gì khác của các đơn vị đó.
- [ ] KHI tạo đơn vị trùng tỉnh/thành, phường/xã, tên, địa chỉ với một đơn vị khác THÌ vẫn tạo được,
  và không thấy gì của đơn vị kia ngoài tên đơn vị, tên tự viện, địa chỉ ở danh sách trên.
- [ ] KHI đơn vị mới được tạo THÌ có đúng các Đoàn đã nhập, chưa có Đội/Chúng/Đàn, Đoàn sinh,
  Huynh trưởng nào khác; link đơn vị đã có sẵn. Thường vụ, Quản trị viên tạo thêm, đổi tên, xóa
  Đoàn được ngay ở spec 001.

Link đơn vị, danh sách email, yêu cầu tham gia
- [ ] KHI người quản lý mở trang "Mời Huynh trưởng" THÌ thấy link đơn vị, nút chia sẻ (qua Zalo hoặc
  ứng dụng khác trên điện thoại) và nút sao chép.
  KHI danh sách email còn trống THÌ có dòng "Chưa có email nào."; KHI email thêm vào sai THÌ lỗi hiện
  ngay cạnh ô nhập và con trỏ ở ô đó.
- [ ] KHI người chưa đăng nhập mở link đơn vị còn hiệu lực THÌ thấy tên đơn vị, tỉnh/thành,
  phường/xã và nút đăng nhập Google; không thấy dữ liệu nào khác. KHI link đã bị đổi THÌ chỉ thấy
  báo link không dùng được, không thấy tên đơn vị.
- [ ] KHI người chưa đăng nhập mở link đơn vị trong trình duyệt của Zalo hoặc Facebook THÌ không có
  nút đăng nhập Google; thấy hướng dẫn mở bằng Chrome (Android: nút "Mở bằng Chrome") hoặc Safari
  (iPhone) và nút "Sao chép link"; vẫn thấy tên đơn vị. Trang link chưa đăng nhập có dòng "Ứng dụng
  cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử".
- [ ] KHI người đã đăng nhập thấy mẫu họ tên ở link đơn vị THÌ thấy email đang dùng và "Đổi tài
  khoản": đăng xuất rồi quay lại đúng link đó, không chuyển sang trang nào khác.
- [ ] KHI mở link đơn vị và đăng nhập bằng email có trong danh sách email của đơn vị đó THÌ điền họ
  tên, pháp danh (không bắt buộc) rồi vào ngay với tư cách Huynh trưởng không chức vụ; email đó
  rời khỏi danh sách email.
- [ ] KHI mở link đơn vị và đăng nhập bằng email không có trong danh sách, không phải Huynh trưởng
  của đơn vị đó THÌ điền họ tên, pháp danh (không bắt buộc) để gửi yêu cầu tham gia, rồi thấy "Đang
  chờ duyệt" (nhãn trạng thái màu xanh); chưa xem được gì của đơn vị.
- [ ] KHI người có yêu cầu đang chờ ở đơn vị A mở link đơn vị A THÌ thấy "Đang chờ duyệt", không
  gửi thêm yêu cầu.
- [ ] KHI người có hồ sơ Đã nghỉ ở đơn vị A mở link đơn vị A THÌ không gửi yêu cầu mới, được báo nhờ
  người quản lý đưa họ về "Đang sinh hoạt".
- [ ] KHI người đang sinh hoạt ở đơn vị A mở link đơn vị A THÌ vào đơn vị A. KHI người đang sinh
  hoạt ở đơn vị A mở link đơn vị B THÌ vào B hoặc gửi yêu cầu vào B như mọi người khác; đơn vị A
  không bị ảnh hưởng.
- [ ] KHI người quản lý mở danh sách yêu cầu THÌ thấy họ tên, pháp danh, email, lúc gửi của mỗi yêu
  cầu. Duyệt THÌ người đó vào đơn vị với tư cách Huynh trưởng không chức vụ; đơn vị hiện trong "Đơn
  vị của tôi" của họ. Từ chối THÌ yêu cầu bị xóa hẳn; người đó gửi lại được (người quản lý đổi link nếu
  bị làm phiền). Sau khi duyệt hoặc từ chối, danh sách báo "Đã duyệt <họ tên>" hoặc "Đã từ chối yêu cầu".
- [ ] KHI người gửi hủy yêu cầu, hoặc yêu cầu đã chờ quá 30 ngày THÌ yêu cầu bị xóa hẳn.
- [ ] KHI hai người quản lý cùng duyệt hoặc từ chối một yêu cầu THÌ chỉ lần đầu có hiệu lực, đơn vị
  chỉ có một hồ sơ của người đó; lần sau báo "Yêu cầu này đã được xử lý".
- [ ] KHI trang chính của người quản lý được mở mà đơn vị có yêu cầu chờ duyệt THÌ thấy số yêu cầu
  đang chờ.
- [ ] KHI người quản lý thêm email vào danh sách email THÌ email phải đúng dạng, và chưa có trong đơn
  vị (là Huynh trưởng, kể cả Đã nghỉ, trong danh sách email, hoặc có yêu cầu đang chờ — khi đó được
  báo nên đưa về "Đang sinh hoạt" hoặc duyệt yêu cầu); so khớp không phân biệt hoa thường. Xóa email
  khỏi danh sách thì được, nếu người đó chưa vào.
- [ ] KHI người quản lý bấm "Đổi link" (vd. khi link bị lộ) và xác nhận THÌ link cũ không dùng được
  nữa; yêu cầu đang chờ và danh sách email giữ nguyên.
  Sau khi đổi, trang "Mời Huynh trưởng" báo "Đã đổi link".

Thông tin đơn vị
- [ ] KHI người quản lý sửa tên đơn vị, tên tự viện, tỉnh/thành, phường/xã hoặc địa chỉ tự viện THÌ phải đủ các
  ô bắt buộc như khi tạo; lưu xong thì tên mới hiện trong ứng dụng, ở trang link đơn vị, và đơn vị
  hiện ở danh sách trang tạo đơn vị theo phường/xã mới.
- [ ] KHI lưu thông tin đơn vị thành công THÌ vẫn ở trang đó và thấy "Đã lưu."; KHI thiếu ô bắt buộc THÌ ô
  đó được tô đỏ kèm lý do, các ô còn lại giữ nguyên những gì đã nhập.

Chức vụ, Quản trị viên, phụ trách Đoàn
- [ ] KHI người quản lý gán một chức vụ Thường vụ cho Huynh trưởng THÌ từ yêu cầu kế tiếp người đó
  có quyền Thường vụ của spec 001 (Gia trưởng, Liên Đoàn trưởng, Thư ký có thêm quyền chuyển Đoàn)
  và là người quản lý.
- [ ] KHI người quản lý gán quyền Quản trị viên cho Huynh trưởng THÌ từ yêu cầu kế tiếp người đó là
  người quản lý và có mọi quyền Thường vụ ở spec 001, kể cả chuyển Đoàn.
- [ ] KHI Liên Đoàn phó hoặc Thủ quỹ (không là Quản trị viên) thử gán, gỡ chức vụ Gia trưởng, Liên
  Đoàn trưởng, Thư ký hoặc quyền Quản trị viên THÌ bị từ chối. KHI người không thuộc nhóm đó (vd. Liên Đoàn
  phó, Thủ quỹ, Tập sự) thử tự gán chức vụ hoặc quyền Quản trị viên cho chính mình THÌ bị từ chối;
  Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên tự gán được (PO, 06/12/2026; sửa 07/12/2026).
- [ ] KHI gán chức vụ đã có người giữ mà chức vụ đó chỉ có tối đa 1 người (hoặc Đoàn đã đủ 2 Đoàn
  phó) THÌ không gán được và được báo ai đang giữ; gỡ người cũ trước rồi gán lại.
- [ ] KHI gán một người vừa làm Đoàn trưởng vừa làm Đoàn phó của cùng một Đoàn THÌ không được.
- [ ] KHI gán Huynh trưởng làm Đoàn trưởng, Đoàn phó của Đoàn X, hoặc giao tạm Đoàn X, THÌ
  người đó phụ trách Đoàn X theo spec 001. KHI giao tạm Đoàn X cho người đã phụ trách Đoàn X
  THÌ không được và được báo lý do.
- [ ] KHI người quản lý gỡ chức vụ, quyền Quản trị viên hoặc phụ trách của một Huynh trưởng THÌ từ
  yêu cầu kế tiếp của người đó, kể cả trên máy đang đăng nhập sẵn, họ không còn quyền tương ứng.
- [ ] KHI việc gỡ chức vụ, gỡ quyền Quản trị viên (kể cả của chính mình), đổi trạng thái hoặc xóa
  Huynh trưởng sẽ làm đơn vị không còn người quản lý đang sinh hoạt nào THÌ không làm được và được
  báo lý do.
- [ ] KHI đơn vị chỉ có một người quản lý đang sinh hoạt THÌ trang chính của người đó nhắc: "Đơn vị
  chỉ có một người quản lý. Nếu bạn mất tài khoản Google, đơn vị sẽ không ai quản lý được. Hãy gán
  thêm một người." (PO, 06/12/2026).
- [ ] KHI xóa một Đoàn (spec 001) THÌ các chức vụ Đoàn trưởng, Đoàn phó và giao tạm của Đoàn
  đó bị gỡ theo.
- [ ] KHI người không phải người quản lý thử làm bất kỳ việc nào của người quản lý ở bảng Quyền THÌ
  bị từ chối, kể cả khi gửi yêu cầu trực tiếp không qua giao diện; giao diện không hiện các nút
  đó cho họ.

Danh sách Huynh trưởng, trạng thái, xóa
- [ ] KHI Huynh trưởng mở danh sách Huynh trưởng THÌ thấy mọi Huynh trưởng đang sinh hoạt của đơn
  vị, xếp theo tên rồi họ (như spec 001), mỗi người kèm pháp danh, chức vụ, Quản trị viên hay
  không, các Đoàn đang phụ trách, và email.
- [ ] KHI người quản lý mở danh sách "Đã nghỉ" THÌ thấy các Huynh trưởng đó và đưa lại
  về "Đang sinh hoạt" được; khi đưa lại, họ là Huynh trưởng không chức vụ.
  Sau khi đưa lại, trang báo đã đưa ai lại và gợi ý gán chức vụ. Nút vào "Đã nghỉ" (kèm số người) chỉ hiện
  khi có người nghỉ.
- [ ] KHI Huynh trưởng sửa họ tên, pháp danh của chính mình THÌ được; người quản lý sửa được của mọi
  Huynh trưởng trong đơn vị; người khác sửa của người khác THÌ bị từ chối.
  Sửa ngay trên trang của người đó; Huynh trưởng thường mở được trang của chính mình (chỉ xem
  chức vụ, sửa tên, rời đơn vị), không mở được trang của người khác.
- [ ] KHI người quản lý chọn "Cho nghỉ" THÌ phải xác nhận một lần, trang xác nhận nêu các chức vụ họ sẽ
  mất; KHI đó là người quản lý đang sinh hoạt cuối cùng THÌ được báo ngay ở trang này (không cần bấm
  mới biết). Sau khi nghỉ, trang danh sách báo đã cho ai nghỉ, kèm "Đưa lại".
- [ ] KHI người quản lý đổi trạng thái một Huynh trưởng sang "Đã nghỉ" THÌ từ yêu
  cầu kế tiếp người đó, kể cả trên máy đang đăng nhập sẵn, không xem được gì của đơn vị; họ mất mọi
  chức vụ, quyền Quản trị viên, phụ trách Đoàn; hồ sơ (họ tên, pháp danh, email, trạng thái) vẫn
  còn. Các đơn vị khác của họ không bị ảnh hưởng.
- [ ] KHI người quản lý xóa hẳn một Huynh trưởng (dùng cho nhập nhầm; phải xác nhận một lần nữa) THÌ
  như đổi trạng thái ở trên, và sau đó không còn dữ liệu nào của người đó trong đơn vị. Dữ liệu
  Đoàn sinh không bị ảnh hưởng.

Rời đơn vị, xóa đơn vị thử (PO, 06/12/2026)
- [ ] KHI Huynh trưởng bấm "Rời đơn vị" và xác nhận THÌ họ thành Đã nghỉ ở đơn vị đó, như khi người
  quản lý đổi trạng thái; đơn vị biến khỏi "Đơn vị của tôi" của họ; các đơn vị khác không bị ảnh
  hưởng. KHI họ là người quản lý đang sinh hoạt cuối cùng THÌ không rời được và được báo gán người
  quản lý khác trước, hoặc xóa đơn vị nếu đơn vị chưa có Đoàn sinh.
  Trang xác nhận báo điều đó ngay (không có nút Rời đơn vị), kèm nút tới bước cần làm (mời Huynh
  trưởng nếu chỉ có một mình, hoặc chọn người quản lý khác); xác nhận xong thì quay về "Đơn vị của
  tôi" kèm dòng "Bạn đã rời đơn vị."; nếu họ có chức vụ hay Đoàn phụ trách, trang xác nhận nói sẽ gỡ.
- [ ] KHI người quản lý bấm "Xóa đơn vị" ở đơn vị chưa có Đoàn sinh nào (kể cả Đã nghỉ) THÌ phải xác
  nhận hai lần (lần hai gõ lại tên đơn vị); sau đó không còn dữ liệu nào của đơn vị: Huynh trưởng,
  chức vụ, Đoàn, Đội/Chúng/Đàn, danh sách email, yêu cầu, link; đơn vị biến khỏi "Đơn vị của tôi"
  của mọi người và khỏi danh sách ở trang tạo đơn vị; link cũ báo không dùng được.
- [ ] KHI đơn vị đã có Đoàn sinh THÌ không có nút "Xóa đơn vị" và yêu cầu xóa gửi thẳng bị từ chối
  (xóa đơn vị có dữ liệu thuộc spec riêng).

Cách ly (ADR 0006)
- [ ] KHI người dùng đang mở đơn vị A dùng bất kỳ trang hoặc thao tác nào của spec này (kể cả sửa
  đường dẫn hoặc gửi mã Huynh trưởng, yêu cầu tham gia, email, Đoàn của đơn vị B) THÌ không xem,
  gán, gỡ, sửa được gì của đơn vị B qua trang của A; phản hồi với mã thuộc đơn vị B giống hệt phản
  hồi với mã không tồn tại — kể cả khi chính họ cũng là Huynh trưởng của B.
- [ ] KHI người dùng sửa đường dẫn để mở đơn vị B mà họ không đang sinh hoạt ở B THÌ phản hồi giống
  hệt như với đơn vị không tồn tại.
- [ ] KHI một người là Huynh trưởng ở cả đơn vị A và B THÌ trang nào cũng chỉ hiện dữ liệu của đơn
  vị đang chọn; Huynh trưởng khác của A không thấy người đó còn ở B. Chỉ chính người đó thấy danh
  sách các đơn vị của mình.
- [ ] Ngoài danh sách ở trang tạo đơn vị (chỉ tên đơn vị, tên tự viện, địa chỉ tự viện, theo một phường/xã đã chọn), không
  trang nào liệt kê, tìm kiếm hay gợi ý các đơn vị khác. Tên một đơn vị chỉ hiện ở danh sách đó,
  cho người mở link còn hiệu lực của đơn vị đó, cho người có yêu cầu đang chờ ở đơn vị đó, và cho
  Huynh trưởng đang sinh hoạt của đơn vị đó (kể cả trong "Đơn vị của tôi").

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên điện thoại (màn hình rộng 360px) và
  trên máy tính (laptop, màn hình rộng tới 1920px), không phải cuộn ngang ở cả hai; mọi nút,
  liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Duyệt đơn vị mới trước khi dùng (PO: chưa cần; sau này có thể duyệt bằng hình ảnh sinh hoạt hoặc
  giấy tờ). Người vận hành khóa đơn vị giả mạo bằng tay khi có báo cáo.
- Trang giới thiệu ứng dụng, kể cả dòng "ứng dụng cộng đồng, không chính thức" (`docs/constitution.md`
  IV), và nội dung điều khoản dữ liệu — spec riêng, phải xong trước khi dùng thật (PO, 06/12/2026).
  Claude soạn điều khoản theo mẫu có sẵn hoặc mẫu của Nhà nước; PO duyệt.
- Đăng nhập bằng cách khác ngoài Google.
- Sách tịch, cấp, bậc học, trại huấn luyện, thâm niên của Huynh trưởng.
- Nhiệm kỳ Ban Huynh trưởng (5 năm, `NQ III.15.4.b`), lịch sử ai từng giữ chức vụ gì, quyết định
  công nhận của Phân ban cấp Tỉnh.
- Nhật ký ai đã gán, gỡ, duyệt gì.
- Giới hạn số đơn vị một người tạo (PO: không quản được việc tạo đơn vị thử).
- Xóa đơn vị đã có Đoàn sinh, cùng toàn bộ dữ liệu (spec riêng).
- Chuyển Huynh trưởng sang đơn vị khác kèm hồ sơ (`NQ IV.20.4`); ở đây đơn vị cũ đổi trạng thái,
  đơn vị mới nhận qua link.
- Màn hình, công cụ cho người vận hành; người vận hành không có tài khoản trong đơn vị nào. Khôi
  phục người quản lý cho đơn vị mất hết người quản lý: người vận hành làm tay sau khi xác minh (PO,
  06/12/2026); quy trình xác minh viết cùng điều khoản dữ liệu.
- Đoàn sinh, phụ huynh, Phân ban cấp Tỉnh/Huyện đăng nhập.
- Tạo thêm, đổi tên, xóa Đoàn sau khi tạo đơn vị (spec 001).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã trả lời (PO, 06/12/2026):
- Đăng nhập Google; luồng giống Slack: đăng nhập trước, vào đơn vị có sẵn chỉ qua link chung của
  đơn vị (email nhập sẵn thì vào ngay, không thì chờ duyệt), hoặc tạo đơn vị mới; trang đầu không
  gợi ý đơn vị.
- Huynh trưởng ngoài Thường vụ tạo được đơn vị và là Quản trị viên; người quản lý là Thường vụ và
  Quản trị viên; Quản trị viên có mọi quyền của Thường vụ ở spec 001, kể cả chuyển Đoàn.
- Giữ "giao tạm", không có ngày hết hạn. Số người mỗi chức vụ như bảng trên.
- Chưa cần duyệt đơn vị. Tỉnh/thành, phường/xã chọn từ danh sách 2 cấp mới nhất, chỉ để phân biệt;
  trang tạo đơn vị hiện danh sách đơn vị đã có ở phường/xã đã chọn.
- Huynh trưởng có trạng thái Đang sinh hoạt / Đã nghỉ; xóa hẳn chỉ cho nhập nhầm.
- Giữ đăng nhập 30 ngày; nhắc gán thêm người quản lý; người vận hành khôi phục bằng tay.
- Người quản lý sửa tên Huynh trưởng và thông tin đơn vị.
- Dữ liệu cá nhân: mỗi đơn vị là bên kiểm soát, dự án là bên xử lý (Luật 91/2025/QH15, Nghị định
  356/2025/NĐ-CP); người tạo đơn vị đồng ý điều khoản; Claude soạn điều khoản theo mẫu, PO duyệt.
  Xóa toàn bộ dữ liệu một đơn vị: spec riêng. Nên nhờ người hiểu luật đọc lại trước khi dùng thật.
- Trang giới thiệu (dòng "không chính thức", điều khoản): spec riêng, xong trước khi dùng thật.
- Hai đơn vị trùng tên cùng phường/xã: phân biệt bằng địa chỉ tự viện (số nhà, tên đường), bắt
  buộc khi tạo đơn vị và hiện ở danh sách trang tạo đơn vị.
- Mọi Huynh trưởng đang sinh hoạt của đơn vị thấy email của nhau.

- Một Huynh trưởng thuộc được nhiều đơn vị và tạo được nhiều đơn vị (vd. sinh hoạt ở đơn vị A,
  thực tập ở đơn vị B); chuyển đơn vị như Slack.
- Chỉ Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên gán, gỡ chức vụ Gia trưởng, Liên Đoàn
  trưởng, Thư ký và quyền Quản trị viên; người khác nhóm đó không tự gán cho chính mình (trừ lúc tạo đơn vị).

- Huynh trưởng tự rời được đơn vị (trừ người quản lý cuối cùng); người quản lý xóa hẳn được đơn vị
  chưa có Đoàn sinh nào (đơn vị thử).

- Các Đoàn được nhập ngay khi tạo đơn vị, điền sẵn 6 Đoàn (Oanh Vũ, Thiếu, Thanh × Nam, Nữ, có giới tính), ít
  nhất một; người tạo chọn được Đoàn trưởng, Đoàn phó của mình lúc tạo (PO, 06/12/2026, trả lời
  câu hỏi của spec 003).

Còn lại: không.
