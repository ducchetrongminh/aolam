# Spec 002: Units, accounts, login, roles (Tạo đơn vị, tài khoản, đăng nhập, chức vụ)

Trạng thái: Draft
Phê duyệt: <chưa>
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/4; ADR 0006 (cách ly dữ liệu
giữa các đơn vị); spec 001 (phần Quyền); quy trình `docs/domain/processes/leaders-and-positions.md`;
`NQ III.15.4.b–c`, `NQ III.16.4`, `NQ VI.30.2`.

## Tại sao
Spec 001 (Danh sách Đoàn sinh) đã Approved nhưng chưa dùng được: ứng dụng chưa có đơn vị, chưa
có ai đăng nhập, và chưa biết ai giữ chức vụ gì, ai phụ trách Đoàn nào để áp quyền. Ứng dụng
dùng chung cho mọi đơn vị, do dự án cộng đồng vận hành; Ban Huynh trưởng tự tạo đơn vị của
mình, không chờ người vận hành (ADR 0006, PO 06/12/2026). Huynh trưởng nhiều độ tuổi, ít rành
kỹ thuật, dùng điện thoại, nên vào ứng dụng phải đơn giản.

## Cái gì
- Một Huynh trưởng tạo đơn vị của mình và trở thành tài khoản Thường vụ đầu tiên.
- Thường vụ mời các Huynh trưởng khác bằng link mời, gửi qua Zalo (hoặc cách khác tùy ý). Người
  nhận mở link, đăng nhập, ghi họ tên và vào đơn vị.
- Mọi Huynh trưởng của đơn vị (kể cả không chức vụ, Tập sự) đăng nhập được; Đoàn sinh, phụ
  huynh thì không. Đăng nhập một lần trên điện thoại thì dùng được lâu, không phải đăng nhập
  lại mỗi lần mở.
- Thường vụ ghi ai giữ chức vụ gì, ai phụ trách Đoàn nào (kể cả giao tạm), và gỡ Huynh trưởng
  khỏi đơn vị. Các quyền của spec 001 dựa vào đây.
- Mọi Huynh trưởng xem được danh sách Huynh trưởng của đơn vị, chức vụ và Đoàn họ phụ trách.
- Không ai thấy hoặc vào được đơn vị khác (ADR 0006).

Cách đăng nhập (Google, số điện thoại, email…) chưa chốt — xem Câu hỏi mở. Các tiêu chí dưới
đây viết sao cho đúng với mọi cách.

### Đơn vị
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Tên đơn vị (vd. "GĐPT Chánh Pháp") | Có | Hiện trong ứng dụng; tên Chùa / Niệm Phật đường / đơn vị (`NQ III.15`) |
| Tỉnh / thành | Có | Phân biệt các đơn vị trùng tên khi người vận hành cần hỗ trợ (đề xuất) |

Hai đơn vị trùng tên được phép: chúng không thấy nhau.

### Huynh trưởng (tài khoản)
| Thông tin | Bắt buộc | Dùng để |
|---|---|---|
| Họ và tên | Có | Nhận diện trong đơn vị |
| Pháp danh | Không | Nhận diện |
| Thông tin đăng nhập (tùy cách đăng nhập được chọn) | Có | Đăng nhập; chỉ Huynh trưởng đó và người vận hành (khi hỗ trợ) thấy |

Không lưu thêm gì (sách tịch, cấp, bậc học thuộc spec sau; `docs/constitution.md` VI).

Tài khoản là một Huynh trưởng trong một đơn vị, nên thuộc đúng một đơn vị (ADR 0006): tài khoản
được tạo khi người đó tạo đơn vị hoặc nhận link mời, và bị xóa hẳn khi họ bị gỡ khỏi đơn vị.
Người đã đăng nhập mà chưa vào đơn vị nào thì chưa có tài khoản, và ứng dụng không lưu gì về
họ (đề xuất, Câu hỏi mở 12).

### Chức vụ và phụ trách Đoàn
| Chức vụ | Theo | Mỗi đơn vị có (đề xuất) |
|---|---|---|
| Gia trưởng | `NQ III.16.4.a` | Tối đa 1 người |
| Liên Đoàn trưởng | `NQ III.16.4.b` | Tối đa 1 người |
| Liên Đoàn phó | `NQ III.16.4.c` | Không giới hạn |
| Thư ký | `NQ III.16.4.d` | Tối đa 1 người |
| Thủ quỹ | `NQ III.16.4.e` | Tối đa 1 người |
| Đoàn trưởng của một Đoàn | `NQ III.15.4.a`, `NQ III.16.4.g` | Tối đa 1 người mỗi Đoàn |
| Đoàn phó của một Đoàn | `NQ III.15.4.a`, `NQ III.16.4.g` | Tối đa 2 người mỗi Đoàn |

- Năm chức vụ đầu là **Thường vụ** (`NQ III.15.4.c`).
- Một Huynh trưởng giữ được nhiều chức vụ cùng lúc (vd. Thư ký kiêm Thủ quỹ; đề xuất).
- Huynh trưởng **phụ trách** Đoàn X nếu là Đoàn trưởng hoặc Đoàn phó của Đoàn X, hoặc được
  Thường vụ **giao tạm** Đoàn X (PO, 06/12/2026). Giao tạm có thể có ngày kết thúc; qua ngày đó
  họ thôi phụ trách. Một người phụ trách được nhiều Đoàn.
- Ngày giờ trong spec này tính theo giờ Việt Nam.
- Đoàn do Thường vụ tạo ở spec 001; spec này chỉ gán người vào Đoàn đã có.

### Quyền
| Ai | Được làm |
|---|---|
| Thường vụ (đề xuất, Câu hỏi mở 5) | Mời Huynh trưởng, hủy link mời; gán, gỡ chức vụ; giao tạm, sửa ngày kết thúc, gỡ phụ trách Đoàn; sửa họ tên, pháp danh của mọi Huynh trưởng; gỡ Huynh trưởng khỏi đơn vị; sửa tên, tỉnh/thành của đơn vị |
| Mọi Huynh trưởng của đơn vị | Xem danh sách Huynh trưởng, chức vụ, Đoàn phụ trách; sửa họ tên, pháp danh của chính mình; đăng xuất |

Đơn vị luôn phải còn ít nhất một Thường vụ, để không ai bị khóa ngoài đơn vị của mình.

## User stories
- Là Gia trưởng (hoặc Thường vụ khác) của một đơn vị chưa dùng ứng dụng, tôi muốn tự tạo đơn vị
  trên điện thoại, để bắt đầu nhập danh sách Đoàn sinh mà không phải chờ ai.
- Là Thư ký, tôi muốn gửi link mời cho một Huynh trưởng qua Zalo, để họ vào đơn vị mà không cần
  biết gì về kỹ thuật.
- Là Huynh trưởng được mời, tôi muốn bấm link, đăng nhập và vào ngay đơn vị của mình.
- Là Huynh trưởng lớn tuổi, tôi muốn mở ứng dụng là vào được, không phải đăng nhập lại mỗi tuần.
- Là Thường vụ, tôi muốn ghi ai là Đoàn trưởng, Đoàn phó của Đoàn nào, để họ sửa được Đoàn sinh
  của Đoàn mình (spec 001).
- Là Thường vụ, tôi muốn giao tạm một Đoàn cho một Huynh trưởng khi Đoàn trưởng vắng, có ngày
  kết thúc, để không phải nhớ gỡ lại.
- Là Thường vụ, tôi muốn gỡ một Huynh trưởng đã nghỉ hoặc chuyển đi khỏi đơn vị, để họ không
  còn xem được dữ liệu Đoàn sinh.
- Là Huynh trưởng, tôi muốn xem trong đơn vị ai giữ chức vụ gì, ai phụ trách Đoàn nào.

## Tiêu chí chấp nhận
Tạo đơn vị
- [ ] KHI người chưa có tài khoản (kể cả người vừa bị gỡ khỏi một đơn vị) chọn "Tạo đơn vị
  mới", đăng nhập, điền tên đơn vị, tỉnh/thành,
  họ tên, pháp danh (không bắt buộc) và chọn ít nhất một chức vụ Thường vụ của mình THÌ đơn vị
  được tạo, họ là Huynh trưởng đầu tiên với các chức vụ đó và vào thẳng đơn vị.
- [ ] KHI tạo đơn vị thiếu thông tin bắt buộc hoặc không chọn chức vụ Thường vụ nào THÌ không
  tạo được và thấy rõ ô nào thiếu.
- [ ] KHI người đã thuộc một đơn vị thử tạo đơn vị mới THÌ không được và được báo họ đã thuộc
  đơn vị nào.
- [ ] KHI tạo đơn vị trùng tên và tỉnh/thành với một đơn vị khác THÌ vẫn tạo được, và không
  thấy gì của đơn vị kia.
- [ ] KHI đơn vị mới được tạo THÌ chưa có Đoàn, Đoàn sinh, Huynh trưởng nào khác.

Mời Huynh trưởng
- [ ] KHI Thường vụ tạo link mời THÌ phải nhập tên gợi nhớ của người được mời (vd. "anh Minh"),
  rồi có nút chia sẻ (qua Zalo hoặc ứng dụng khác trên điện thoại) và nút sao chép link.
- [ ] KHI người chưa đăng nhập mở link mời còn hiệu lực THÌ thấy "Bạn được mời vào <tên đơn vị>"
  và nút đăng nhập; không thấy dữ liệu nào khác của đơn vị. KHI link không còn hiệu lực THÌ chỉ
  thấy báo link không dùng được, không thấy tên đơn vị.
- [ ] KHI người chưa có tài khoản (kể cả người vừa bị gỡ khỏi một đơn vị) mở link mời còn hiệu
  lực, đăng nhập, điền họ tên, pháp danh
  (không bắt buộc) THÌ họ vào đơn vị đó với tư cách Huynh trưởng không chức vụ.
- [ ] Mỗi link mời dùng được cho đúng một người: KHI link đã được dùng, đã quá 7 ngày kể từ lúc
  tạo, hoặc đã bị Thường vụ hủy THÌ mở ra không vào được đơn vị và được báo nhờ Thường vụ gửi
  link mới.
- [ ] KHI người đã thuộc đơn vị A mở link mời của đơn vị B THÌ không vào được B, được báo họ
  đang thuộc đơn vị A và cần Thường vụ đơn vị A gỡ trước; link vẫn còn dùng được cho người khác.
- [ ] KHI người đã thuộc đơn vị A mở link mời của chính đơn vị A THÌ vào đơn vị A như thường;
  link vẫn còn dùng được.
- [ ] KHI Thường vụ mở danh sách link mời THÌ thấy các link chưa dùng, chưa hết hạn, kèm tên gợi
  nhớ và ngày hết hạn, và hủy được từng link; và thấy các link đã dùng trong 30 ngày gần đây,
  kèm tên gợi nhớ, họ tên người đã vào và lúc vào, để phát hiện link bị chuyển nhầm người.
- [ ] KHI Thường vụ đã tạo link bị gỡ chức vụ hoặc gỡ khỏi đơn vị THÌ các link mời họ tạo vẫn
  dùng được (link thuộc đơn vị, không thuộc người tạo); Thường vụ khác hủy được.

Đăng nhập, đăng xuất
- [ ] KHI người chưa đăng nhập mở bất kỳ trang nào của ứng dụng (trừ trang đăng nhập, trang mở
  link mời, trang tạo đơn vị) THÌ không thấy dữ liệu nào của đơn vị nào và được đưa tới trang
  đăng nhập; đăng nhập xong thì về đúng trang đã mở.
- [ ] KHI người đăng nhập thành công mà chưa thuộc đơn vị nào THÌ không thấy dữ liệu của đơn vị
  nào, được báo cần link mời từ Thường vụ, hoặc chọn tạo đơn vị mới.
- [ ] KHI Huynh trưởng đã đăng nhập trên một điện thoại và mở lại ứng dụng trong vòng 30 ngày kể
  từ lần dùng gần nhất THÌ vào thẳng, không phải đăng nhập lại. KHI quá 30 ngày không dùng THÌ
  phải đăng nhập lại.
- [ ] KHI bấm "Đăng xuất" THÌ trên máy đó phải đăng nhập lại mới xem được dữ liệu.
- [ ] Không có tính năng tự đăng ký vào một đơn vị có sẵn: chỉ vào được bằng link mời hoặc bằng
  cách tạo đơn vị mới.

Chức vụ, phụ trách Đoàn
- [ ] KHI Thường vụ gán một chức vụ Thường vụ cho Huynh trưởng THÌ từ lần thao tác kế tiếp người
  đó có quyền Thường vụ của spec 001 (Gia trưởng, Liên Đoàn trưởng, Thư ký có thêm quyền chuyển
  Đoàn).
- [ ] KHI Thường vụ gán chức vụ đã có người giữ mà chức vụ đó chỉ có tối đa 1 người (hoặc Đoàn
  đã đủ 2 Đoàn phó) THÌ không gán được và được báo ai đang giữ; gỡ người cũ trước rồi gán lại.
- [ ] KHI gán một người vừa làm Đoàn trưởng vừa làm Đoàn phó của cùng một Đoàn THÌ không được.
- [ ] KHI Thường vụ gán Huynh trưởng làm Đoàn trưởng hoặc Đoàn phó của Đoàn X THÌ người đó phụ
  trách Đoàn X theo spec 001.
- [ ] KHI Thường vụ giao tạm Đoàn X cho một Huynh trưởng, có hoặc không có ngày kết thúc, THÌ người
  đó phụ trách Đoàn X; ngày kết thúc không được trước hôm nay. KHI người đó đã phụ trách Đoàn X
  (là Đoàn trưởng, Đoàn phó hoặc đang được giao tạm Đoàn X) THÌ không giao tạm thêm được và được
  báo lý do.
- [ ] KHI Thường vụ sửa, thêm hoặc bỏ ngày kết thúc của một lần giao tạm còn hiệu lực THÌ được,
  với cùng điều kiện ngày kết thúc như trên.
- [ ] KHI qua hết ngày kết thúc của một lần giao tạm THÌ người đó thôi phụ trách Đoàn X (trừ khi
  họ vẫn là Đoàn trưởng, Đoàn phó của Đoàn X), không ai phải gỡ tay.
- [ ] KHI Thường vụ gỡ chức vụ hoặc phụ trách của một Huynh trưởng THÌ từ yêu cầu kế tiếp của
  người đó, kể cả trên máy đang đăng nhập sẵn, họ không còn quyền tương ứng.
- [ ] KHI việc gỡ chức vụ (kể cả tự gỡ của chính mình) hoặc gỡ Huynh trưởng sẽ làm đơn vị không
  còn Thường vụ nào THÌ không làm được và được báo lý do.
- [ ] KHI xóa một Đoàn (spec 001) THÌ các chức vụ Đoàn trưởng, Đoàn phó và giao tạm của Đoàn đó
  bị gỡ theo.
- [ ] KHI người không thuộc Thường vụ thử mời, hủy link mời, gán hoặc gỡ chức vụ, giao tạm, gỡ
  Huynh trưởng, hoặc sửa thông tin đơn vị THÌ bị từ chối, kể cả khi gửi yêu cầu trực tiếp không
  qua giao diện; giao diện không hiện các nút đó cho họ.

Danh sách Huynh trưởng, gỡ khỏi đơn vị
- [ ] KHI Huynh trưởng mở danh sách Huynh trưởng THÌ thấy mọi Huynh trưởng của đơn vị, xếp theo
  tên rồi họ (như spec 001), mỗi người kèm pháp danh, chức vụ, các Đoàn đang phụ trách (giao
  tạm thì kèm ngày kết thúc nếu có). Không ai thấy thông tin đăng nhập của người khác.
- [ ] KHI Huynh trưởng sửa họ tên, pháp danh của chính mình THÌ được; Thường vụ sửa được của mọi
  Huynh trưởng trong đơn vị; người khác sửa của người khác THÌ bị từ chối.
- [ ] KHI Thường vụ gỡ một Huynh trưởng khỏi đơn vị (phải xác nhận một lần nữa) THÌ từ yêu cầu
  kế tiếp người đó, kể cả trên máy đang đăng nhập sẵn, không xem được gì của đơn vị; tài khoản
  của họ bị xóa hẳn, cùng chức vụ và phụ trách Đoàn; dữ liệu Đoàn sinh không bị ảnh hưởng. Sau
  đó họ là người chưa có tài khoản: vào được đơn vị khác hoặc vào lại đơn vị cũ bằng link mời
  mới, hoặc tạo đơn vị mới.

Cách ly (ADR 0006)
- [ ] KHI người dùng của đơn vị A dùng bất kỳ trang hoặc thao tác nào của spec này (kể cả sửa
  đường dẫn hoặc gửi mã Huynh trưởng, link mời, Đoàn, đơn vị của đơn vị B) THÌ không xem, gán,
  gỡ, sửa được gì của đơn vị B; phản hồi với mã thuộc đơn vị B giống hệt phản hồi với mã không
  tồn tại.
- [ ] Không trang nào liệt kê, tìm kiếm hay gợi ý các đơn vị khác.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên màn hình rộng 360px; mọi nút,
  liên kết bấm được có vùng bấm ít nhất 44×44px.

## Ngoài phạm vi
- Sách tịch, cấp, bậc học, trại huấn luyện, thâm niên của Huynh trưởng.
- Nhiệm kỳ Ban Huynh trưởng (5 năm, `NQ III.15.4.b`), lịch sử ai từng giữ chức vụ gì, quyết định
  công nhận của Phân ban cấp Tỉnh.
- Nhật ký ai đã gán, gỡ gì.
- Một người thuộc nhiều đơn vị cùng lúc (ADR 0006: một tài khoản, một đơn vị).
- Chuyển Huynh trưởng sang đơn vị khác kèm hồ sơ (`NQ IV.20.4`); ở đây chỉ gỡ rồi mời lại.
- Huynh trưởng tự rời đơn vị (Thường vụ gỡ giúp).
- Màn hình, công cụ cho người vận hành; người vận hành không có tài khoản trong đơn vị nào.
- Đoàn sinh, phụ huynh, Phân ban cấp Tỉnh/Huyện đăng nhập.
- Tạo, đổi tên, xóa Đoàn (spec 001).
- Xóa cả đơn vị và toàn bộ dữ liệu của đơn vị — xem Câu hỏi mở 7.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. **Đăng nhập bằng gì?** Ảnh hưởng tới chi phí và ADR công nghệ.
   - a) Tài khoản Google: miễn phí, không phải nhớ mật khẩu, điện thoại Android hầu như đều có
     sẵn (iPhone cũng dùng được qua trình duyệt); người không có hoặc quên tài khoản Google sẽ
     khó.
   - b) Số điện thoại + mã OTP qua SMS: quen nhất với người lớn tuổi; dự án tốn tiền SMS mỗi lần
     đăng nhập và phải chống người lạ spam gửi mã.
   - c) Zalo: ai cũng có; phải đăng ký ứng dụng với Zalo, phụ thuộc một công ty.
   - d) Email + mật khẩu: không tốn tiền; người lớn tuổi hay quên mật khẩu, phải làm thêm "quên
     mật khẩu".
   - **Đề xuất: a) Google**, vì miễn phí và không có mật khẩu để quên; cho phép thêm b) sau nếu
     có đơn vị không dùng được. Huynh trưởng mất tài khoản đăng nhập thì Thường vụ gỡ và mời lại
     (trừ khi người đó là Thường vụ duy nhất — xem câu 11).
2. **Mời bằng link** (đề xuất trong issue) — spec viết theo hướng này: mỗi link cho một người,
   hết hạn sau 7 ngày, hủy được. Không có tự đăng ký rồi chờ duyệt. Rủi ro còn lại: link gửi qua
   Zalo dễ bị chuyển tiếp, ai mở trước thì vào và thấy cả số điện thoại phụ huynh; spec chỉ cho
   Thường vụ thấy ai đã vào bằng link nào để gỡ kịp. Đồng ý? Có muốn thêm bước Thường vụ duyệt
   người vừa vào (an toàn hơn, chậm hơn), hoặc thay bằng một link chung cho cả đơn vị (tiện hơn,
   nhưng ai có link cũng vào được) không?
3. **Đơn vị mới có cần ai duyệt không?** Đề xuất: không, đúng ý "không cần người vận hành"; khi có
   báo cáo đơn vị giả mạo hoặc lạm dụng, người vận hành khóa đơn vị đó (làm tay, ngoài ứng dụng).
   Rủi ro: ai cũng tạo được một đơn vị mang tên đơn vị thật. Kẻ đó không thấy dữ liệu của đơn vị
   thật, nhưng có thể gửi link mời giả cho Huynh trưởng thật, dụ họ nhập dữ liệu trẻ em vào đơn
   vị giả; đơn vị thật không phát hiện được vì các đơn vị không thấy nhau. Giảm rủi ro bằng cách
   hướng dẫn Huynh trưởng chỉ nhận link từ Thường vụ mình biết; duyệt từng đơn vị thì chặn được
   hơn nhưng cần người vận hành và cách xác minh đơn vị thật.
4. **Giao tạm phụ trách Đoàn có ngày tự hết hạn không?** Spec viết: ngày kết thúc không bắt
   buộc; có thì tự hết hạn sau ngày đó.
5. **Ai quản lý tài khoản, chức vụ?** Spec viết: mọi Thường vụ (cả Thủ quỹ, Liên Đoàn phó) đều
   mời, gán/gỡ chức vụ, gỡ Huynh trưởng; đơn vị luôn còn ít nhất một Thường vụ. Rủi ro: một Thường
   vụ gỡ được các Thường vụ khác. Phương án khác: chỉ Gia trưởng, Liên Đoàn trưởng, Thư ký (giống
   quyền chuyển Đoàn ở spec 001), hoặc chỉ Gia trưởng (`NQ III.16.4.a`: Gia trưởng thu nhận Huynh
   trưởng).
6. **Số người mỗi chức vụ:** spec viết Gia trưởng, Liên Đoàn trưởng, Thư ký, Thủ quỹ, Đoàn trưởng
   mỗi Đoàn tối đa 1 người; Liên Đoàn phó không giới hạn; Đoàn phó tối đa 2 mỗi Đoàn (`NQ
   III.15.4.a`: "một hoặc hai Đoàn phó"); một người giữ được nhiều chức vụ. Đúng với thực tế các
   đơn vị không?
7. **Dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP):** ai là bên chịu trách nhiệm dữ liệu (dự án cộng
   đồng hay từng đơn vị), đơn vị đồng ý điều khoản gì khi tạo đơn vị, và đơn vị có được tự xóa
   toàn bộ dữ liệu của mình không? Đây là điều kiện trước khi có dữ liệu thật (ADR 0006); có thể
   cần người hiểu luật. Đề xuất: khi tạo đơn vị, người tạo phải đánh dấu đồng ý một đoạn điều
   khoản ngắn (PO cung cấp nội dung); xóa đơn vị làm spec riêng.
8. **Thông tin đơn vị:** chỉ tên và tỉnh/thành là đủ? Có cần quận/huyện, Chùa / Niệm Phật đường
   riêng không?
9. **Thời gian giữ đăng nhập:** spec viết 30 ngày kể từ lần dùng gần nhất. Dài hơn tiện cho người
   lớn tuổi nhưng rủi ro hơn nếu mất điện thoại (Thường vụ gỡ người đó là chặn được ngay).
10. **Dòng "ứng dụng cộng đồng, không chính thức"** (`docs/constitution.md` IV, chưa chốt): spec
    001 để việc này cho toàn ứng dụng. Đề xuất làm phần chung đó trong spec này, vì trang đăng
    nhập, tạo đơn vị, mở link mời là các trang đầu tiên ai cũng thấy, nếu PO chốt nguyên tắc IV.
11. **Đơn vị bị khóa ngoài:** đơn vị mới chỉ có một Thường vụ. Nếu người đó mất tài khoản đăng
    nhập (mất điện thoại, quên tài khoản — chuyện thường gặp với người lớn tuổi), không ai trong
    đơn vị gán lại được chức vụ, và người vận hành không có tài khoản trong đơn vị. Phương án:
    a) nhắc rõ trên màn hình chính khi đơn vị chỉ có một Thường vụ, đề nghị gán thêm người;
    b) người vận hành khôi phục bằng tay sau khi xác minh (rủi ro bị lừa giả danh; cần quy trình
    xác minh); c) cả hai. Đề xuất c), quy trình xác minh làm cùng câu 7.
12. **Giả định khác cần PO xác nhận:**
    - Người đăng nhập mà chưa vào đơn vị nào thì ứng dụng không lưu gì về họ.
    - Huynh trưởng bị gỡ thì xóa hẳn, không giữ trạng thái "đã nghỉ" như Đoàn sinh (spec 001),
      vì chưa có tính năng nào cần hồ sơ Huynh trưởng cũ (`docs/constitution.md` VI).
    - Thường vụ sửa được họ tên, pháp danh của mọi Huynh trưởng (giúp người gõ nhầm).
    - Thường vụ sửa được tên, tỉnh/thành của đơn vị.
