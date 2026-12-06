# Spec 002: Units, accounts, login, roles (Tạo đơn vị, tài khoản, đăng nhập, chức vụ)

Trạng thái: Draft
Phê duyệt: <chưa>
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/4; ADR 0006 (cách ly dữ liệu
giữa các đơn vị); spec 001 (phần Quyền); quy trình `docs/domain/processes/leaders-and-positions.md`;
`NQ III.15.4.b–c`, `NQ III.16.4`, `NQ VI.30.2`.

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
  nào (đề xuất, để đơn vị giả không tự hiện ra trước Huynh trưởng thật).
- **Người quản lý** = Thường vụ và Quản trị viên (PO). Họ duyệt yêu cầu, gán chức vụ, phụ trách
  Đoàn, quyền Quản trị viên, đổi trạng thái hoặc xóa Huynh trưởng (Câu hỏi mở 5).
- Mọi Huynh trưởng đang sinh hoạt của đơn vị (kể cả không chức vụ, Tập sự) đăng nhập được; Đoàn
  sinh, phụ huynh thì không.
- Không ai thấy hoặc vào được đơn vị khác (ADR 0006).

### Đơn vị
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Tỉnh / thành phố | Có | Phân biệt các đơn vị trùng tên (PO); chọn từ danh sách (đề xuất, Câu hỏi mở 4) |
| Phường / xã | Có | Như trên (PO); nhập tay (đề xuất, Câu hỏi mở 4) |
| Tên đơn vị (vd. "GĐPT Chánh Pháp") | Có | Hiện trong ứng dụng; tên Chùa / Niệm Phật đường / đơn vị (`NQ III.15`) |

Hai đơn vị trùng cả ba thông tin vẫn tạo được (đề xuất, Câu hỏi mở 4).

### Huynh trưởng
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Họ và tên | Có | Nhận diện trong đơn vị |
| Pháp danh | Không | Nhận diện |
| Email (tài khoản Google) | Có | Đăng nhập; chỉ chính người đó và người quản lý thấy |
| Trạng thái: Đang sinh hoạt / Đã nghỉ | Có (mặc định Đang sinh hoạt) | Chỉ Đang sinh hoạt mới đăng nhập được; giữ hồ sơ khi nghỉ để đưa lại được (đề xuất, Câu hỏi mở 5) |

Không lưu thêm gì (sách tịch, cấp, bậc học thuộc spec sau; `docs/constitution.md` VI).

Mỗi email xuất hiện tối đa một lần trong một đơn vị (Huynh trưởng, danh sách email, hoặc yêu cầu
tham gia). Một tài khoản Google, tại một thời điểm, chỉ ở một trong các trường hợp: đang sinh hoạt
ở đúng một đơn vị, **hoặc** có đúng một yêu cầu tham gia đang chờ, **hoặc** không cả hai (ADR 0006).
Hồ sơ Đã nghỉ ở đơn vị khác không ngăn họ vào đơn vị mới. Người đã đăng nhập mà chưa thuộc đơn vị
nào và chưa gửi yêu cầu nào thì ứng dụng không lưu gì về họ (đề xuất).

### Quản trị viên, chức vụ, phụ trách Đoàn
**Quản trị viên** là quyền quản lý ứng dụng của đơn vị, không phải chức vụ trong Nội quy (PO). Một
đơn vị có thể có nhiều Quản trị viên; Quản trị viên có hoặc không giữ chức vụ. Quản trị viên có
quyền như Thường vụ trong spec 001 (đề xuất, Câu hỏi mở 1).

| Chức vụ | Theo | Mỗi đơn vị có (PO) |
|---|---|---|
| Gia trưởng | `NQ III.16.4.a` | Tối đa 1 người |
| Liên Đoàn trưởng | `NQ III.16.4.b` | Tối đa 1 người |
| Liên Đoàn phó | `NQ III.16.4.c` | Không giới hạn |
| Thư ký | `NQ III.16.4.d` | Tối đa 1 người |
| Thủ quỹ | `NQ III.16.4.e` | Tối đa 1 người |
| Đoàn trưởng của một Đoàn | `NQ III.15.4.a`, `NQ III.16.4.g` | Tối đa 1 người mỗi Đoàn |
| Đoàn phó của một Đoàn | `NQ III.15.4.a`, `NQ III.16.4.g` | Tối đa 2 người mỗi Đoàn |

- Năm chức vụ đầu là **Thường vụ** (`NQ III.15.4.c`). Một Huynh trưởng giữ được nhiều chức vụ (PO).
- Huynh trưởng **phụ trách** Đoàn X nếu là Đoàn trưởng, Đoàn phó của Đoàn X, hoặc được người quản
  lý **giao tạm** Đoàn X dù không giữ chức vụ ở Đoàn đó (spec 001). Giao tạm không có ngày kết
  thúc; người quản lý gỡ khi xong (đề xuất, Câu hỏi mở 2). Một người phụ trách được nhiều Đoàn.
- Đoàn do Thường vụ tạo ở spec 001; spec này chỉ gán người vào Đoàn đã có.

### Quyền
| Ai | Được làm |
|---|---|
| Người quản lý: Thường vụ, Quản trị viên (PO) | Xem, sao chép, đổi link đơn vị; thêm, xóa email trong danh sách email; duyệt, từ chối yêu cầu tham gia; gán, gỡ chức vụ, quyền Quản trị viên, giao tạm Đoàn; sửa họ tên, pháp danh của mọi Huynh trưởng; đổi trạng thái, xóa Huynh trưởng; sửa thông tin đơn vị |
| Mọi Huynh trưởng đang sinh hoạt | Xem danh sách Huynh trưởng, chức vụ, Đoàn phụ trách; sửa họ tên, pháp danh của chính mình; đăng xuất |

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
  1. đang sinh hoạt ở một đơn vị → vào thẳng đơn vị đó;
  2. có yêu cầu tham gia đang chờ → thấy "Đang chờ duyệt ở <tên đơn vị>" và nút hủy yêu cầu;
  3. còn lại (kể cả người có hồ sơ Đã nghỉ ở đơn vị nào đó, kể cả email đã có trong danh sách
     email của đơn vị nào đó) → thấy hướng dẫn "Mở link đơn vị do Huynh trưởng của đơn vị bạn gửi"
     và nút "Tạo đơn vị mới"; không thấy tên đơn vị nào.
- [ ] KHI Huynh trưởng đã đăng nhập trên một điện thoại và mở lại ứng dụng trong vòng 30 ngày kể từ
  lần dùng gần nhất THÌ vào thẳng (PO). KHI quá 30 ngày không dùng THÌ phải đăng nhập lại.
- [ ] KHI bấm "Đăng xuất" THÌ trên máy đó phải đăng nhập lại mới xem được dữ liệu.

Tạo đơn vị
- [ ] KHI người đã đăng nhập, không đang sinh hoạt ở đơn vị nào và không có yêu cầu đang chờ, chọn "Tạo đơn vị mới", chọn tỉnh/
  thành, phường/xã, nhập tên đơn vị, họ tên, pháp danh (không bắt buộc), và chọn chức vụ của mình
  (không bắt buộc) THÌ đơn vị được tạo; họ là Huynh trưởng đầu tiên, là Quản trị viên, giữ các
  chức vụ đã chọn, và vào thẳng đơn vị.
- [ ] KHI tạo đơn vị thiếu thông tin bắt buộc THÌ không tạo được và thấy rõ ô nào thiếu.
- [ ] KHI người đang sinh hoạt ở một đơn vị hoặc có yêu cầu đang chờ thử tạo đơn vị mới THÌ không
  được và được báo lý do (hủy yêu cầu trước thì tạo được).
- [ ] KHI tạo đơn vị trùng tỉnh/thành, phường/xã và tên với một đơn vị khác THÌ vẫn tạo được, và
  không thấy gì của đơn vị kia (đề xuất, Câu hỏi mở 4).
- [ ] KHI đơn vị mới được tạo THÌ chưa có Đoàn, Đoàn sinh, Huynh trưởng nào khác; link đơn vị đã
  có sẵn.

Link đơn vị, danh sách email, yêu cầu tham gia
- [ ] KHI người quản lý mở trang "Mời Huynh trưởng" THÌ thấy link đơn vị, nút chia sẻ (qua Zalo hoặc
  ứng dụng khác trên điện thoại) và nút sao chép.
- [ ] KHI người chưa đăng nhập mở link đơn vị còn hiệu lực THÌ thấy tên đơn vị, tỉnh/thành,
  phường/xã và nút đăng nhập Google; không thấy dữ liệu nào khác. KHI link đã bị đổi THÌ chỉ thấy
  báo link không dùng được, không thấy tên đơn vị.
- [ ] KHI mở link đơn vị và đăng nhập bằng email có trong danh sách email của đơn vị đó THÌ điền họ
  tên, pháp danh (không bắt buộc) rồi vào ngay với tư cách Huynh trưởng không chức vụ; email đó
  rời khỏi danh sách email.
- [ ] KHI mở link đơn vị và đăng nhập bằng email không có trong danh sách, không phải Huynh trưởng
  của đơn vị đó THÌ điền họ tên, pháp danh (không bắt buộc) để gửi yêu cầu tham gia, rồi thấy "Đang
  chờ duyệt"; chưa xem được gì của đơn vị.
- [ ] KHI người có hồ sơ Đã nghỉ ở đơn vị A mở link đơn vị A THÌ không gửi yêu cầu mới, được báo nhờ
  người quản lý đưa họ về "Đang sinh hoạt".
- [ ] KHI người đang sinh hoạt ở đơn vị A mở link đơn vị A THÌ vào đơn vị A như thường. KHI người
  đang sinh hoạt ở đơn vị A, hoặc có yêu cầu đang chờ ở đơn vị khác, mở link đơn vị B THÌ không vào
  và không gửi yêu cầu vào B được, được báo lý do (cần người quản lý đơn vị A đổi trạng thái họ,
  hoặc tự hủy yêu cầu đang chờ).
- [ ] KHI người quản lý mở danh sách yêu cầu THÌ thấy họ tên, pháp danh, email, lúc gửi của mỗi yêu
  cầu. Duyệt THÌ người đó vào đơn vị với tư cách Huynh trưởng không chức vụ, và lần mở ứng dụng kế
  tiếp vào thẳng. Từ chối THÌ yêu cầu bị xóa hẳn; người đó gửi lại được (người quản lý đổi link nếu
  bị làm phiền).
- [ ] KHI người gửi hủy yêu cầu, hoặc yêu cầu đã chờ quá 30 ngày THÌ yêu cầu bị xóa hẳn.
- [ ] KHI hai người quản lý cùng duyệt một yêu cầu, hoặc duyệt khi người gửi vừa vào đơn vị khác
  THÌ người đó vẫn chỉ đang sinh hoạt ở một đơn vị; lần duyệt không hợp lệ báo lỗi rõ ràng.
- [ ] KHI trang chính của người quản lý được mở mà đơn vị có yêu cầu chờ duyệt THÌ thấy số yêu cầu
  đang chờ.
- [ ] KHI người quản lý thêm email vào danh sách email THÌ email phải đúng dạng, và chưa có trong đơn
  vị (là Huynh trưởng, kể cả Đã nghỉ, trong danh sách email, hoặc có yêu cầu đang chờ — khi đó được
  báo nên đưa về "Đang sinh hoạt" hoặc duyệt yêu cầu); so khớp không phân biệt hoa thường. Xóa email
  khỏi danh sách thì được, nếu người đó chưa vào.
- [ ] KHI người quản lý bấm "Đổi link" (vd. khi link bị lộ) và xác nhận THÌ link cũ không dùng được
  nữa; yêu cầu đang chờ và danh sách email giữ nguyên.

Chức vụ, Quản trị viên, phụ trách Đoàn
- [ ] KHI người quản lý gán một chức vụ Thường vụ cho Huynh trưởng THÌ từ yêu cầu kế tiếp người đó
  có quyền Thường vụ của spec 001 (Gia trưởng, Liên Đoàn trưởng, Thư ký có thêm quyền chuyển Đoàn)
  và là người quản lý.
- [ ] KHI người quản lý gán quyền Quản trị viên cho Huynh trưởng THÌ từ yêu cầu kế tiếp người đó là
  người quản lý (và có quyền ở spec 001 theo Câu hỏi mở 1).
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
  thêm một người." (PO: đồng ý đề xuất, 06/12/2026).
- [ ] KHI xóa một Đoàn (spec 001) THÌ các chức vụ Đoàn trưởng, Đoàn phó và giao tạm của Đoàn
  đó bị gỡ theo.
- [ ] KHI người không phải người quản lý thử làm bất kỳ việc nào của người quản lý ở bảng Quyền THÌ
  bị từ chối, kể cả khi gửi yêu cầu trực tiếp không qua giao diện; giao diện không hiện các nút
  đó cho họ.

Danh sách Huynh trưởng, trạng thái, xóa
- [ ] KHI Huynh trưởng mở danh sách Huynh trưởng THÌ thấy mọi Huynh trưởng đang sinh hoạt của đơn
  vị, xếp theo tên rồi họ (như spec 001), mỗi người kèm pháp danh, chức vụ, Quản trị viên hay
  không, các Đoàn đang phụ trách. Chỉ người quản lý thấy email.
- [ ] KHI người quản lý mở danh sách "Đã nghỉ" THÌ thấy các Huynh trưởng đó và đưa lại
  về "Đang sinh hoạt" được (nếu người đó không đang sinh hoạt và không có yêu cầu đang chờ ở đơn vị khác); khi đưa lại, họ là
  Huynh trưởng không chức vụ.
- [ ] KHI Huynh trưởng sửa họ tên, pháp danh của chính mình THÌ được; người quản lý sửa được của mọi
  Huynh trưởng trong đơn vị; người khác sửa của người khác THÌ bị từ chối.
- [ ] KHI người quản lý đổi trạng thái một Huynh trưởng sang "Đã nghỉ" THÌ từ yêu
  cầu kế tiếp người đó, kể cả trên máy đang đăng nhập sẵn, không xem được gì của đơn vị; họ mất mọi
  chức vụ, quyền Quản trị viên, phụ trách Đoàn; hồ sơ (họ tên, pháp danh, email, trạng thái) vẫn
  còn. Sau đó họ vào được đơn vị khác bằng link đơn vị.
- [ ] KHI người quản lý xóa hẳn một Huynh trưởng (dùng cho nhập nhầm; phải xác nhận một lần nữa) THÌ
  như đổi trạng thái ở trên, và sau đó không còn dữ liệu nào của người đó trong đơn vị. Dữ liệu
  Đoàn sinh không bị ảnh hưởng.

Cách ly (ADR 0006)
- [ ] KHI người dùng của đơn vị A dùng bất kỳ trang hoặc thao tác nào của spec này (kể cả sửa đường
  dẫn hoặc gửi mã Huynh trưởng, yêu cầu tham gia, email, Đoàn, đơn vị của đơn vị B) THÌ không xem,
  gán, gỡ, sửa được gì của đơn vị B; phản hồi với mã thuộc đơn vị B giống hệt phản hồi với mã không
  tồn tại.
- [ ] Không trang nào liệt kê, tìm kiếm hay gợi ý các đơn vị khác. Tên một đơn vị chỉ hiện cho người
  mở link còn hiệu lực của đơn vị đó, cho người có yêu cầu đang chờ ở đơn vị đó, và cho Huynh
  trưởng đang sinh hoạt của đơn vị đó.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên màn hình rộng 360px; mọi nút,
  liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Duyệt đơn vị mới trước khi dùng (PO: chưa cần; sau này có thể duyệt bằng hình ảnh sinh hoạt hoặc
  giấy tờ). Người vận hành khóa đơn vị giả mạo bằng tay khi có báo cáo.
- Trang giới thiệu ứng dụng, kể cả dòng "ứng dụng cộng đồng, không chính thức" (`docs/constitution.md`
  IV) — đề xuất spec riêng, Câu hỏi mở 6.
- Đăng nhập bằng cách khác ngoài Google.
- Sách tịch, cấp, bậc học, trại huấn luyện, thâm niên của Huynh trưởng.
- Nhiệm kỳ Ban Huynh trưởng (5 năm, `NQ III.15.4.b`), lịch sử ai từng giữ chức vụ gì, quyết định
  công nhận của Phân ban cấp Tỉnh.
- Nhật ký ai đã gán, gỡ, duyệt gì.
- Một người đang sinh hoạt ở nhiều đơn vị cùng lúc (ADR 0006).
- Chuyển Huynh trưởng sang đơn vị khác kèm hồ sơ (`NQ IV.20.4`); ở đây đơn vị cũ đổi trạng thái,
  đơn vị mới nhận qua link.
- Huynh trưởng tự rời đơn vị (người quản lý làm giúp).
- Màn hình, công cụ cho người vận hành; người vận hành không có tài khoản trong đơn vị nào. Khôi
  phục người quản lý cho đơn vị mất hết người quản lý: người vận hành làm tay sau khi xác minh (PO:
  đồng ý đề xuất); quy trình xác minh viết cùng Câu hỏi mở 3.
- Đoàn sinh, phụ huynh, Phân ban cấp Tỉnh/Huyện đăng nhập.
- Tạo, đổi tên, xóa Đoàn (spec 001).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã trả lời (PO, 06/12/2026): đăng nhập Google; một link chung cho đơn vị, email nhập sẵn thì vào
ngay, không có thì chờ duyệt; Huynh trưởng ngoài Thường vụ tạo được đơn vị và là Quản trị viên;
chưa cần duyệt đơn vị; người quản lý là Thường vụ và Quản trị viên; số người mỗi chức vụ; thông tin
đơn vị là tỉnh/thành, phường/xã, tên; giữ đăng nhập 30 ngày; nhắc gán thêm người quản lý và người
vận hành khôi phục bằng tay; người quản lý sửa tên Huynh trưởng và thông tin đơn vị.

1. **Quản trị viên có quyền với dữ liệu Đoàn sinh không?** Người tạo đơn vị dùng thử một mình cần
   tạo Đoàn và nhập Đoàn sinh, mà spec 001 chỉ cho Thường vụ làm việc đó. Đề xuất: Quản trị viên có
   mọi quyền của Thường vụ ở spec 001, kể cả chuyển Đoàn. **Việc này sửa spec 001 (đã duyệt)**:
   spec 001 cố ý chỉ cho Gia trưởng, Liên Đoàn trưởng, Thư ký chuyển Đoàn, "kể cả Liên Đoàn phó, Thủ
   quỹ" không được; và chỉ Thường vụ giao tạm. Nếu PO đồng ý, tôi sẽ mở PR sửa spec 001 riêng để PO
   duyệt. Phương án khác: Quản trị viên chỉ quản lý Huynh trưởng; muốn nhập Đoàn sinh thì phải tự
   gán chức vụ Thường vụ (dễ dẫn tới gán sai chức vụ chỉ để có quyền).
2. **"Giao tạm" là gì?** Là cho một Huynh trưởng không phải Đoàn trưởng, Đoàn phó của Đoàn X được sửa
   Đoàn sinh của Đoàn X (spec 001), vd. khi Đoàn trưởng bận lâu ngày hoặc Đoàn thiếu người. Chữ này
   có trong issue 4 và spec 001 (đã duyệt). Spec này đang viết: giao tạm **không có ngày tự hết
   hạn**, người quản lý gỡ khi xong — đơn giản hơn. Có thể đổi tên cho dễ hiểu (vd. "giao phụ
   trách"). Phương án khác: bỏ hẳn, chỉ Đoàn trưởng, Đoàn phó phụ trách Đoàn — cũng là sửa spec 001.
3. **Dữ liệu cá nhân — giải thích thêm.** Nghị định 13/2023/NĐ-CP mà issue 4 nhắc đã được thay bằng
   **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** và **Nghị định 356/2025/NĐ-CP**, hiệu lực từ
   01/01/2026. Ứng dụng giữ dữ liệu trẻ em (Oanh Vũ 6–12 tuổi, ngành Thiếu dưới 18), nên cần chốt
   trước khi có dữ liệu thật:
   - **Ai là "bên kiểm soát" dữ liệu** (quyết định thu gì, để làm gì, chịu trách nhiệm chính), ai
     là "bên xử lý" (chỉ lưu, xử lý theo yêu cầu). Đề xuất: **mỗi đơn vị là bên kiểm soát** dữ liệu
     của mình; **dự án cộng đồng là bên xử lý** — khớp ADR 0006 (người vận hành không đọc dữ liệu
     đơn vị).
   - **Sự đồng ý:** Đoàn sinh dưới 18 tuổi có đơn gia nhập do cha mẹ ký (`NQ IV.20.1`). Đơn vị cần
     sự đồng ý của phụ huynh (và có thể của chính em từ một độ tuổi nhất định) cho việc lưu dữ liệu
     trên ứng dụng. Đề xuất: khi tạo đơn vị, người tạo đánh dấu đồng ý một đoạn điều khoản ngắn
     (đơn vị cam kết đã có sự đồng ý đó; dự án chỉ lưu, không dùng vào việc khác).
   - **Quyền xóa:** phụ huynh có thể yêu cầu xóa dữ liệu của con (spec 001 đã có xóa hẳn Đoàn
     sinh); đơn vị cần xóa được toàn bộ dữ liệu của mình — đề xuất spec riêng.
   - Luật có thể có nghĩa vụ khác (đánh giá tác động, thông báo khi lộ dữ liệu). Tôi không phải
     luật sư; đề xuất PO nhờ người hiểu luật đọc lại trước khi có dữ liệu thật. Cần PO quyết: đồng
     ý hướng "đơn vị kiểm soát, dự án xử lý"? Ai viết đoạn điều khoản?
4. **Tỉnh/thành, phường/xã, tên "để tránh trùng lặp"** — nghĩa là chặn đơn vị trùng, hay chỉ để phân
   biệt? Nếu chặn: người tạo biết đơn vị kia tồn tại (trái ADR 0006), và kẻ giả mạo tạo trước sẽ
   chặn được đơn vị thật. Đề xuất: không chặn, chỉ để phân biệt khi người vận hành hỗ trợ. Cách nhập:
   đề xuất tỉnh/thành chọn từ danh sách (34 tỉnh/thành), phường/xã nhập tay — danh sách khoảng 3.300
   phường/xã phải cập nhật mỗi khi sáp nhập.
5. **"A ok. Tách bạch giữa việc xoá và đổi trạng thái"** — hai cách hiểu trái nhau:
   - a) Đồng ý xóa hẳn Huynh trưởng khi gỡ (như bản trước), chỉ lưu ý xóa khác đổi trạng thái;
   - b) Ngoài xóa hẳn (cho nhập nhầm), cần thêm trạng thái "Đã nghỉ": mất quyền vào nhưng còn hồ sơ
     (họ tên, pháp danh, email) để đưa lại được, giống Đoàn sinh ở spec 001.
   Spec đang viết theo b). b) giữ dữ liệu người đã nghỉ khi chưa có tính năng nào dùng
   (`docs/constitution.md` VI), nhưng tiện khi họ quay lại. Có cần thêm "Đã chuyển đi" như Đoàn sinh
   không? Đề xuất: không.
6. **Trang giới thiệu, dòng "không chính thức":** đúng là nên làm spec riêng. Vì nguyên tắc IV đòi
   ghi rõ trên giao diện, đề xuất: spec trang giới thiệu phải xong trước khi đơn vị thật dùng ứng
   dụng (cùng điều kiện với câu 3).
7. **Kiểm tra cách tôi hiểu luồng "giống Slack":** đăng nhập Google trước; vào đơn vị có sẵn chỉ qua
   link đơn vị (email nhập sẵn thì vào ngay, không thì chờ duyệt); hoặc tạo đơn vị mới. Tôi bỏ việc
   trang đầu tự gợi ý đơn vị theo email: đơn vị giả (ai cũng tạo được, câu 4) có thể nhập email của
   Huynh trưởng thật để hiện ra trước mặt họ. Rủi ro còn lại: đơn vị giả gửi link của nó cho Huynh
   trưởng thật — giảm bằng cách hướng dẫn chỉ mở link từ người mình biết. Đúng ý không?
8. **Chỉ người quản lý thấy email** của Huynh trưởng; Huynh trưởng khác chỉ thấy họ tên, pháp danh,
   chức vụ. Được không?
