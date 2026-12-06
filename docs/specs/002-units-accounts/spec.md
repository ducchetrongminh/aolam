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
  tham gia** và chờ duyệt (PO).
- **Người quản lý** = Thường vụ và Quản trị viên (PO). Họ duyệt yêu cầu, gán chức vụ, phụ trách
  Đoàn, quyền Quản trị viên, đổi trạng thái hoặc xóa Huynh trưởng.
- Mọi Huynh trưởng đang sinh hoạt của đơn vị (kể cả không chức vụ, Tập sự) đăng nhập được; Đoàn
  sinh, phụ huynh thì không.
- Không ai thấy hoặc vào được đơn vị khác (ADR 0006).

### Đơn vị
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Tỉnh / thành phố | Có | Phân biệt các đơn vị trùng tên (PO); chọn từ danh sách đơn vị hành chính hiện hành |
| Phường / xã | Có | Như trên (PO) |
| Tên đơn vị (vd. "GĐPT Chánh Pháp") | Có | Hiện trong ứng dụng; tên Chùa / Niệm Phật đường / đơn vị (`NQ III.15`) |

Hai đơn vị trùng cả ba thông tin vẫn tạo được (đề xuất, Câu hỏi mở 4).

### Huynh trưởng
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Họ và tên | Có | Nhận diện trong đơn vị |
| Pháp danh | Không | Nhận diện |
| Email (tài khoản Google) | Có | Đăng nhập; chỉ chính người đó và người quản lý thấy |
| Trạng thái: Đang sinh hoạt / Đã nghỉ / Đã chuyển đi | Có (mặc định Đang sinh hoạt) | Chỉ Đang sinh hoạt mới đăng nhập được; giữ hồ sơ khi nghỉ (PO) |

Không lưu thêm gì (sách tịch, cấp, bậc học thuộc spec sau; `docs/constitution.md` VI).

Một tài khoản Google là Huynh trưởng **đang sinh hoạt** ở tối đa một đơn vị (ADR 0006). Hồ sơ đã
nghỉ, đã chuyển đi ở đơn vị khác không ngăn họ vào đơn vị mới. Người đã đăng nhập mà chưa thuộc
đơn vị nào và chưa gửi yêu cầu nào thì ứng dụng không lưu gì về họ (PO).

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
  lý **giao phụ trách** Đoàn X dù không giữ chức vụ ở Đoàn đó (spec 001 gọi là "giao tạm"; xem
  Câu hỏi mở 2). Giao phụ trách không có ngày kết thúc; người quản lý gỡ khi xong. Một người phụ
  trách được nhiều Đoàn.
- Đoàn do Thường vụ tạo ở spec 001; spec này chỉ gán người vào Đoàn đã có.

### Quyền
| Ai | Được làm |
|---|---|
| Người quản lý: Thường vụ, Quản trị viên (PO) | Xem, sao chép, đổi link đơn vị; thêm, xóa email trong danh sách email; duyệt, từ chối yêu cầu tham gia; gán, gỡ chức vụ, quyền Quản trị viên, giao phụ trách Đoàn; sửa họ tên, pháp danh của mọi Huynh trưởng; đổi trạng thái, xóa Huynh trưởng; sửa thông tin đơn vị |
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
- Là người quản lý, tôi muốn đánh dấu Huynh trưởng đã nghỉ hoặc chuyển đi, để họ không xem được dữ
  liệu Đoàn sinh nữa mà hồ sơ vẫn còn.
- Là Huynh trưởng, tôi muốn xem trong đơn vị ai giữ chức vụ gì, ai phụ trách Đoàn nào.

## Tiêu chí chấp nhận
Đăng nhập, vào đơn vị
- [ ] KHI người chưa đăng nhập mở bất kỳ trang nào (trừ trang đầu và trang link đơn vị) THÌ không
  thấy dữ liệu nào của đơn vị nào và được đưa tới đăng nhập; đăng nhập xong thì về đúng trang đã
  mở.
- [ ] KHI đăng nhập Google từ trang đầu (không qua link đơn vị) THÌ:
  - là Huynh trưởng đang sinh hoạt của một đơn vị → vào thẳng đơn vị đó;
  - email có trong danh sách email của một hoặc nhiều đơn vị → thấy tên (các) đơn vị đó và nút
    "Vào đơn vị"; bấm thì vào đơn vị được chọn với tư cách Huynh trưởng không chức vụ, sau khi
    điền họ tên, pháp danh (không bắt buộc);
  - đang có yêu cầu tham gia chờ duyệt → thấy "Đang chờ duyệt ở <tên đơn vị>";
  - còn lại → thấy hướng dẫn "Xin link đơn vị từ Huynh trưởng của đơn vị bạn" và nút "Tạo đơn vị
    mới"; không thấy tên đơn vị nào.
- [ ] KHI người có hồ sơ Đã nghỉ hoặc Đã chuyển đi (và không đang sinh hoạt ở đơn vị nào) đăng nhập
  THÌ không xem được gì của đơn vị đó, được báo liên hệ người quản lý của đơn vị.
- [ ] KHI Huynh trưởng đã đăng nhập trên một điện thoại và mở lại ứng dụng trong vòng 30 ngày kể từ
  lần dùng gần nhất THÌ vào thẳng (PO). KHI quá 30 ngày không dùng THÌ phải đăng nhập lại.
- [ ] KHI bấm "Đăng xuất" THÌ trên máy đó phải đăng nhập lại mới xem được dữ liệu.

Tạo đơn vị
- [ ] KHI người đã đăng nhập, chưa đang sinh hoạt ở đơn vị nào, chọn "Tạo đơn vị mới", chọn tỉnh/
  thành, phường/xã, nhập tên đơn vị, họ tên, pháp danh (không bắt buộc), và chọn chức vụ của mình
  (không bắt buộc) THÌ đơn vị được tạo; họ là Huynh trưởng đầu tiên, là Quản trị viên, giữ các
  chức vụ đã chọn, và vào thẳng đơn vị.
- [ ] KHI tạo đơn vị thiếu thông tin bắt buộc THÌ không tạo được và thấy rõ ô nào thiếu.
- [ ] KHI người đang sinh hoạt ở một đơn vị thử tạo đơn vị mới THÌ không được và được báo họ đang
  thuộc đơn vị nào.
- [ ] KHI tạo đơn vị trùng tỉnh/thành, phường/xã và tên với một đơn vị khác THÌ vẫn tạo được, và
  không thấy gì của đơn vị kia.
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
- [ ] KHI mở link đơn vị và đăng nhập bằng email không có trong danh sách THÌ điền họ tên, pháp danh
  (không bắt buộc) để gửi yêu cầu tham gia, rồi thấy "Đang chờ duyệt"; chưa xem được gì của đơn vị.
- [ ] KHI người quản lý mở danh sách yêu cầu THÌ thấy họ tên, pháp danh, email, lúc gửi của mỗi yêu
  cầu. Duyệt THÌ người đó vào đơn vị với tư cách Huynh trưởng không chức vụ, và lần mở ứng dụng kế
  tiếp vào thẳng. Từ chối THÌ yêu cầu bị xóa hẳn; người đó gửi lại được.
- [ ] KHI trang chính của người quản lý được mở mà đơn vị có yêu cầu chờ duyệt THÌ thấy số yêu cầu
  đang chờ.
- [ ] KHI người quản lý thêm email vào danh sách email THÌ email phải đúng dạng, không trùng email
  của Huynh trưởng trong đơn vị hoặc email đã có trong danh sách; so khớp không phân biệt hoa
  thường. Xóa email khỏi danh sách thì được, nếu người đó chưa vào.
- [ ] KHI người đang sinh hoạt ở đơn vị A mở link đơn vị B THÌ không vào và không gửi yêu cầu vào B
  được, được báo họ đang thuộc đơn vị A và cần người quản lý đơn vị A đổi trạng thái hoặc xóa họ
  trước. KHI họ mở link của chính đơn vị A THÌ vào đơn vị A như thường.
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
- [ ] KHI gán Huynh trưởng làm Đoàn trưởng, Đoàn phó của Đoàn X, hoặc giao phụ trách Đoàn X, THÌ
  người đó phụ trách Đoàn X theo spec 001. KHI giao phụ trách Đoàn X cho người đã phụ trách Đoàn X
  THÌ không được và được báo lý do.
- [ ] KHI người quản lý gỡ chức vụ, quyền Quản trị viên hoặc phụ trách của một Huynh trưởng THÌ từ
  yêu cầu kế tiếp của người đó, kể cả trên máy đang đăng nhập sẵn, họ không còn quyền tương ứng.
- [ ] KHI việc gỡ chức vụ, gỡ quyền Quản trị viên (kể cả của chính mình), đổi trạng thái hoặc xóa
  Huynh trưởng sẽ làm đơn vị không còn người quản lý đang sinh hoạt nào THÌ không làm được và được
  báo lý do.
- [ ] KHI đơn vị chỉ có một người quản lý đang sinh hoạt THÌ trang chính của người đó nhắc: "Đơn vị
  chỉ có một người quản lý. Nếu bạn mất tài khoản Google, đơn vị sẽ không ai quản lý được. Hãy gán
  thêm một người." (PO: đồng ý đề xuất, 06/12/2026).
- [ ] KHI xóa một Đoàn (spec 001) THÌ các chức vụ Đoàn trưởng, Đoàn phó và giao phụ trách của Đoàn
  đó bị gỡ theo.
- [ ] KHI người không phải người quản lý thử làm bất kỳ việc nào của người quản lý ở bảng Quyền THÌ
  bị từ chối, kể cả khi gửi yêu cầu trực tiếp không qua giao diện; giao diện không hiện các nút
  đó cho họ.

Danh sách Huynh trưởng, trạng thái, xóa
- [ ] KHI Huynh trưởng mở danh sách Huynh trưởng THÌ thấy mọi Huynh trưởng đang sinh hoạt của đơn
  vị, xếp theo tên rồi họ (như spec 001), mỗi người kèm pháp danh, chức vụ, Quản trị viên hay
  không, các Đoàn đang phụ trách. Chỉ người quản lý thấy email.
- [ ] KHI người quản lý mở danh sách "Đã nghỉ / chuyển đi" THÌ thấy các Huynh trưởng đó và đưa lại
  về "Đang sinh hoạt" được (nếu người đó không đang sinh hoạt ở đơn vị khác); khi đưa lại, họ là
  Huynh trưởng không chức vụ.
- [ ] KHI Huynh trưởng sửa họ tên, pháp danh của chính mình THÌ được; người quản lý sửa được của mọi
  Huynh trưởng trong đơn vị; người khác sửa của người khác THÌ bị từ chối.
- [ ] KHI người quản lý đổi trạng thái một Huynh trưởng sang "Đã nghỉ" hoặc "Đã chuyển đi" THÌ từ yêu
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
  có link đơn vị đó, người có email trong danh sách email của đơn vị đó, hoặc người đã gửi yêu cầu
  vào đơn vị đó.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên màn hình rộng 360px; mọi nút,
  liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Duyệt đơn vị mới trước khi dùng (PO: chưa cần; sau này có thể duyệt bằng hình ảnh sinh hoạt hoặc
  giấy tờ). Người vận hành khóa đơn vị giả mạo bằng tay khi có báo cáo.
- Trang giới thiệu ứng dụng, kể cả dòng "ứng dụng cộng đồng, không chính thức" (`docs/constitution.md`
  IV) — spec riêng (PO, 06/12/2026).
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
ngay, không có thì chờ duyệt; chưa cần duyệt đơn vị; người quản lý là Thường vụ và Quản trị viên;
số người mỗi chức vụ; thông tin đơn vị là tỉnh/thành, phường/xã, tên; giữ đăng nhập 30 ngày; dòng
"không chính thức" để ở trang giới thiệu; nhắc gán thêm người quản lý và người vận hành khôi phục
bằng tay; tách đổi trạng thái với xóa hẳn; luồng vào giống Slack; người quản lý sửa tên Huynh
trưởng và thông tin đơn vị.

1. **Quản trị viên có quyền với dữ liệu Đoàn sinh không?** Người tạo đơn vị dùng thử một mình cần
   tạo Đoàn và nhập Đoàn sinh, mà spec 001 chỉ cho Thường vụ làm việc đó. Đề xuất: Quản trị viên có
   mọi quyền của Thường vụ ở spec 001, kể cả chuyển Đoàn. Phương án khác: Quản trị viên chỉ quản lý
   Huynh trưởng; muốn nhập Đoàn sinh thì phải tự gán chức vụ Thường vụ (dễ dẫn tới gán sai chức vụ
   chỉ để có quyền).
2. **"Giao tạm" là gì?** Là cho một Huynh trưởng không phải Đoàn trưởng, Đoàn phó của Đoàn X được sửa
   Đoàn sinh của Đoàn X (spec 001), vd. khi Đoàn trưởng bận lâu ngày hoặc Đoàn thiếu người. Spec 001
   (đã duyệt) và issue 4 dùng chữ "giao tạm". Đề xuất, spec đang viết theo: gọi là **"giao phụ
   trách"**, không có ngày tự hết hạn, người quản lý gỡ khi xong — đơn giản hơn. Hay bỏ hẳn, chỉ
   Đoàn trưởng, Đoàn phó mới phụ trách Đoàn?
3. **Dữ liệu cá nhân — giải thích thêm.** Nghị định 13/2023/NĐ-CP mà issue 4 và ADR 0006 nhắc đã
   được thay bằng **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** và **Nghị định 356/2025/NĐ-CP**,
   hiệu lực từ 01/01/2026. Ứng dụng giữ dữ liệu trẻ em (Oanh Vũ 6–12 tuổi, ngành Thiếu dưới 18), nên
   cần chốt trước khi có dữ liệu thật:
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
4. **Đơn vị trùng tỉnh/thành, phường/xã, tên:** chặn hay cho tạo? Nếu chặn, người tạo sẽ biết đơn
   vị kia tồn tại (lộ thông tin, trái ADR 0006), và kẻ giả mạo tạo trước sẽ chặn đơn vị thật. Đề xuất:
   cho tạo; ba thông tin này giúp người vận hành phân biệt khi hỗ trợ.
5. **Kiểm tra cách tôi hiểu câu trả lời:**
   - "Tách xóa và đổi trạng thái": Huynh trưởng có trạng thái Đang sinh hoạt / Đã nghỉ / Đã chuyển
     đi (giống Đoàn sinh ở spec 001); nghỉ thì mất quyền vào nhưng còn hồ sơ; xóa hẳn chỉ cho nhập
     nhầm. Đúng ý không?
   - Luồng "giống Slack": đăng nhập Google trước, rồi vào đơn vị qua link, qua email nhập sẵn, hoặc
     tạo đơn vị mới; người có email nhập sẵn đăng nhập từ trang đầu cũng vào được, không cần link.
     Đúng ý không?
   - Chỉ người quản lý thấy email của Huynh trưởng; Huynh trưởng khác chỉ thấy họ tên, pháp danh,
     chức vụ. Được không?
