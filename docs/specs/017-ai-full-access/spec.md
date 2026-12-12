# Spec 017: AI full access (AI làm được mọi việc web làm được)

Trạng thái: Approved
Phê duyệt: PO, 12/12/2026, trong phiên làm việc với Claude (trả lời mọi câu hỏi mở; duyệt spec và cho lập kế hoạch cùng PR)
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/104; spec 016 (nền kết nối AI, giai đoạn 1:
nhập và sửa Đoàn sinh); ADR 0030 (giao thức), 0031 (dữ liệu và token), 0032 (danh sách trường được phép,
xem trước rồi xác nhận, nhật ký); ADR 0006 (cách ly đơn vị); các spec 001, 002, 007, 011, 012, 013, 014, 009, 006.
Ghi chú: tên tính năng trong mã (English) là `ai-full-access`. Spec này **mở rộng spec 016**, không đổi
cách kết nối, đăng nhập, thu hồi, nhật ký, giới hạn gọi. Kết nối, quyền và an toàn của spec 016 giữ nguyên;
spec này chỉ thêm *việc* AI làm được. Cách làm (tên công cụ, cấu trúc) chọn ở kế hoạch.

## Tại sao
Spec 016 chỉ cho AI nhập và sửa Đoàn sinh (giai đoạn 1) và hẹn "web làm được gì thì AI quản lý được cái đó".
Ứng dụng nay có thêm nhiều chức năng: Đội/Chúng/Đàn, Huynh trưởng, sĩ số và điểm danh, hoạt động, khí mãnh,
lịch âm, tệp Drive, xuất dữ liệu. Huynh trưởng muốn ra lệnh một chỗ ("ghi sĩ số tuần này", "tạo hoạt động
cắm trại, điểm danh 12 em này", "liệt kê khí mãnh hỏng") thay vì bấm từng trang.

## Cái gì
Mọi chức năng người dùng đã có trên web được mở cho AI, **trừ danh sách "AI không bao giờ làm" bên dưới**.
Nguyên tắc chung (từ spec 016, áp dụng cho mọi chức năng mới):
- AI có đúng quyền của người cấp, trong đúng một đơn vị: việc người đó không làm được trên web thì AI cũng
  không (cùng lý do báo lỗi).
- **Đọc** trực tiếp, không cần xác nhận. **Mọi việc ghi** qua xem trước rồi xác nhận (hai bước riêng, mã xác
  nhận gắn đúng bản xem trước), như spec 003 và 016.
- Trường nào AI được đọc, được ghi: do danh sách trường được phép của từng chức năng (mặc định cấm, ADR 0032).
- Mọi thay đổi vào nhật ký (không chứa nội dung cá nhân), có đánh dấu "do AI" trên giao diện.

### Nhóm việc AI làm được
| Nhóm | Đọc | Ghi (qua xem trước + xác nhận) | Quyền theo |
|---|---|---|---|
| Đoàn sinh (spec 001, 003, 016) | danh sách, chi tiết (trường được phép) | nhập, sửa (đã có từ 016); đổi tình trạng; chuyển Đoàn; bậc đang học, tự học | spec 001 |
| Đoàn, Đội/Chúng/Đàn (spec 001) | danh sách, thành viên | tạo, đổi tên Đội/Chúng/Đàn; xếp Đoàn sinh vào Đội | spec 001 |
| Huynh trưởng (spec 002) | danh sách, Huynh trưởng đã nghỉ, chi tiết (trường không phải PII) | sửa thông tin (PO, 12/12/2026); đánh dấu nghỉ, đưa lại | spec 002 |
| Sĩ số và điểm danh tuần (spec 007) | ngày sinh hoạt, sĩ số, điểm danh, lịch sử | ghi sĩ số gia đình, điểm danh Đoàn | spec 007 |
| Hoạt động (spec 012) | danh sách, chi tiết, điểm danh | tạo, sửa hoạt động; điểm danh hoạt động | spec 012 |
| Khí mãnh (spec 011) | danh sách, chi tiết, số lượng | thêm, sửa, đổi số lượng | spec 011 |
| Lịch âm (spec 014) | đổi ngày dương ↔ âm, ngày lễ, rằm, mùng một | không | ai cũng được |
| Thông tin đơn vị (spec 002) | tên, địa chỉ, giới thiệu, sổ danh bộ | sửa thông tin | người quản lý |
| Tệp Drive (spec 013) | cây thư mục, tên, loại, ngày của tệp (không đọc nội dung) | tạo thư mục, đổi tên, tải tệp lên (PO, 12/12/2026) | spec 013 |
| Hướng dẫn (spec 010) | bài hướng dẫn | không | ai cũng được |

AI cũng nhận biết ứng dụng có những chức năng và trường nào, định dạng ra sao (mở rộng "mô tả dữ liệu" của
spec 016 cho mọi nhóm trên).

### AI không bao giờ làm (không có công cụ)
- Xóa đơn vị, xóa Đoàn sinh, Huynh trưởng, Đoàn, Đội, hoạt động, khí mãnh, tệp; xóa hàng loạt.
- Đổi quyền hoặc chức vụ; gán người phụ trách Đoàn; duyệt hoặc mời Huynh trưởng vào; đổi link mời.
- Quản lý kết nối AI; kết nối hoặc ngắt Google Drive; rời đơn vị; gửi góp ý thay người.
- Tải xuống hoặc đọc nội dung tệp: AI chỉ tải lên, không đọc lại (tệp có thể là giấy tờ của trẻ).
- Xuất dữ liệu đơn vị, xuất hồ sơ một người (PO, 12/12/2026: không). Ngoại lệ về sau: khi có tính năng xuất
  đoàn phả ra Google Drive (chưa có, issue riêng), AI được gọi lệnh xuất nhưng **không đọc được file** xuất ra.

### Tải tệp lên qua AI
- AI tải tệp vào đúng thư mục của chủ thể (Đoàn sinh, Huynh trưởng, hoạt động…) như trên web, qua xem trước
  (tên, thư mục đích, dung lượng, loại) rồi xác nhận. Cùng luật spec 013: không giới hạn loại file, không trần
  dung lượng của ứng dụng, không đụng thư mục hệ thống, cần Drive đã kết nối.
- Nén ảnh và PDF scan chạy ở máy người dùng (spec 013), nên tệp AI tải lên **không được nén**; xem trước nói rõ.
- Giới hạn kỹ thuật của đường truyền AI (dung lượng một lần gọi) do kế hoạch chọn; vượt thì báo lỗi bằng
  tiếng Việt, hướng dẫn tải lên trên web.
- Nhật ký ghi tên thư mục, số tệp, dung lượng; không ghi tên tệp nếu tên chứa tên người.

### Dữ liệu cá nhân (PO, 12/12/2026)
- **Đọc toàn bộ** dữ liệu người cấp xem được trên web, **trừ PII**. Danh sách trường được phép của ADR 0032
  mở rộng cho mọi trường không phải PII (quy y, thọ giới, số quyết định, số sổ… nếu không thuộc PII dưới đây).
- **PII là chỉ ghi** (như SĐT, địa chỉ ở spec 016): AI không bao giờ đọc giá trị đang lưu, được nhập mới hoặc
  cập nhật; xem trước chỉ ghi "đã có giá trị, sẽ thay" hoặc "chưa có". PII gồm: SĐT, địa chỉ, email, nơi sinh,
  họ tên cha mẹ và người giám hộ. Số quyết định cấp bậc, trại và số sổ gia đình, số sổ BHD **không** phải PII
  (không phải số CCCD; ứng dụng không lưu CCCD): AI đọc và ghi được (PO, 12/12/2026).
- **Họ tên và ngày sinh của Đoàn sinh, Huynh trưởng: đọc được** (đề xuất, câu hỏi mở 1): AI cần tên để lập
  danh sách, điểm danh, phát hiện trùng; không có tên thì không làm được việc nào. Tên không vào nhật ký.
- Điều khoản dữ liệu và mẫu đồng ý phụ huynh (spec 016 T7) nêu: AI thấy tên, điểm danh, hoạt động của trẻ.

### Chọn phạm vi lúc cấp kết nối
- Màn hình đồng ý liệt kê các nhóm việc ở trên; người cấp bật hoặc tắt từng nhóm, và chọn "chỉ đọc" hoặc
  "đọc và ghi" cho từng nhóm. AI chỉ có các nhóm đã bật (câu hỏi mở 3: mặc định thế nào).
- Đổi phạm vi sau khi cấp: phải cấp lại. Kết nối cũ của spec 016 giữ phạm vi cũ (chỉ Đoàn sinh).

## User stories
- Là Huynh trưởng, tôi muốn nhờ AI ghi sĩ số và điểm danh từ danh sách tôi dán vào, để khỏi bấm từng em.
- Là Đoàn trưởng, tôi muốn nhờ AI tạo hoạt động và điểm danh từ ảnh chụp tờ giấy, để ghi nhanh sau buổi sinh hoạt.
- Là Thủ quỹ hoặc người giữ khí mãnh, tôi muốn nhờ AI nhập danh sách khí mãnh từ file lộn xộn.
- Là Thư ký, tôi muốn hỏi AI "Đoàn nào vắng nhiều nhất tháng này"; AI tự tính từ dữ liệu đọc được.
- Là người quản lý, tôi muốn chọn AI được làm nhóm việc nào, để giới hạn rủi ro.
- Là người quản lý, tôi muốn thấy AI đã đổi gì ở mọi chức năng trong nhật ký.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được. Tiêu chí của spec 016 vẫn đúng và áp dụng cho mọi công cụ mới.

Phạm vi và quyền
- [ ] KHI người cấp chỉ bật nhóm A THÌ gọi công cụ nhóm B bị từ chối, nhóm A dùng được.
- [ ] KHI nhóm ở mức "chỉ đọc" THÌ công cụ ghi của nhóm đó bị từ chối, công cụ đọc dùng được.
- [ ] KHI người cấp không có quyền V trên web (vd. Huynh trưởng thường sửa Đoàn sinh Đoàn khác, hay Đoàn
  trưởng điểm danh Đoàn khác) THÌ AI bị từ chối V với cùng lý do.
- [ ] KHI AI của đơn vị X gọi bất kỳ công cụ nào với mã bản ghi của đơn vị Y THÌ không đọc hay ghi được gì.
- [ ] KHI `tools/list` được gọi THÌ không có công cụ xóa, đổi chức vụ, duyệt người vào, quản lý kết nối,
  xuất dữ liệu, đọc nội dung tệp (kiểm thử: tên công cụ cố định, thêm công cụ phải sửa kiểm thử).
- [ ] KHI AI gọi công cụ đọc THÌ không phản hồi nào chứa PII; kiểm thử gài sẵn giá trị PII (SĐT, địa chỉ,
  email, nơi sinh, cha mẹ) ở mọi nhóm rồi quét mọi phản hồi: không có.
- [ ] KHI AI gửi PII hợp lệ THÌ xem trước hiện giá trị mới, xác nhận thì ghi; không hiện giá trị cũ; nhật ký
  chỉ ghi tên trường đã đổi.

Đọc
- [ ] KHI AI đọc danh sách (Huynh trưởng, hoạt động, khí mãnh, sĩ số, tệp) THÌ kết quả khớp với trang web
  tương ứng, có phân trang và giới hạn số dòng mỗi lần.
- [ ] KHI AI đổi ngày dương ↔ âm THÌ kết quả khớp trang lịch âm (spec 014) với cùng ngày.

Ghi qua xem trước + xác nhận (mọi nhóm)
- [ ] KHI AI gửi thay đổi ở bất kỳ nhóm nào THÌ chỉ nhận kết quả xem trước (cũ → mới từng trường, số bản
  ghi, dòng lỗi và lý do), cơ sở dữ liệu chưa đổi.
- [ ] KHI xác nhận mà bản xem trước hết hạn (1 giờ), hoặc dữ liệu đã đổi từ lúc xem trước THÌ bị từ chối,
  yêu cầu xem trước lại; gọi xác nhận hai lần cùng mã không ghi thêm.
- [ ] KHI xác nhận thành công THÌ ghi đúng những gì đã xem trước, qua đúng các kiểm tra như trên web
  (cùng hàm kiểm tra, cùng thông báo lỗi).
- [ ] Mỗi lần ghi có một dòng nhật ký: người cấp, AI nào, lúc nào, nhóm và việc gì, bao nhiêu bản ghi;
  không chứa tên, ngày sinh, SĐT, ghi chú.
- [ ] Bản ghi do AI tạo hoặc sửa gần đây có đánh dấu "do AI" trên trang chi tiết.

Điểm danh và hoạt động
- [ ] KHI AI ghi sĩ số hoặc điểm danh THÌ áp dụng đúng luật spec 007 (ngày sinh hoạt, ai được ghi, ghi lại
  thì thay giá trị cũ và lưu lịch sử) và xem trước cho biết ghi mới hay ghi đè.
- [ ] KHI AI điểm danh người không thuộc Đoàn hoặc hoạt động đó THÌ dòng đó báo lỗi, không ghi.
- [ ] KHI AI tạo hoặc sửa hoạt động, điểm danh hoạt động THÌ áp dụng đúng luật spec 012.

Khí mãnh, Đoàn, Huynh trưởng, thông tin đơn vị, tệp
- [ ] KHI AI thêm, sửa khí mãnh THÌ áp dụng đúng luật spec 011 (loại cố định, số lượng không âm).
- [ ] KHI AI chuyển Đoàn cho Đoàn sinh THÌ chỉ người được phép trên web mới thành công; xem trước nêu rõ Đoàn
  cũ → mới và việc thư mục Drive (spec 013) sẽ chuyển theo.
- [ ] KHI AI sửa thông tin Huynh trưởng hoặc đơn vị THÌ chỉ người quản lý (hoặc đúng quyền spec 002) thành công.
- [ ] KHI AI tải tệp lên THÌ xem trước nêu thư mục đích, dung lượng, loại, "không nén"; xác nhận mới tải; tệp
  vào đúng thư mục chủ thể và AI không có cách đọc lại nội dung.
- [ ] KHI AI tải lên khi Drive chưa kết nối, hoặc vào thư mục của đơn vị khác THÌ bị từ chối.
- [ ] KHI AI tạo thư mục hoặc đổi tên trong Tệp THÌ chỉ làm trong cây thư mục của đơn vị, không đụng thư mục
  hệ thống (spec 013), và báo lỗi nếu Drive chưa kết nối.

Giới hạn và vận hành
- [ ] KHI quá giới hạn gọi THÌ bị từ chối, báo thử lại sau; công cụ ghi đếm nặng hơn công cụ đọc.
- [ ] Phản hồi mỗi công cụ không quá 100 dòng; bản xem trước ghi nhiều dòng không quá 200 dòng mỗi lần.
- [ ] KHI thu hồi hoặc hết hạn kết nối THÌ mọi công cụ mới đều bị từ chối ngay.

Giao diện
- [ ] Màn hình đồng ý và trang "Kết nối AI" hiện đúng nhóm việc đã bật, bằng tiếng Việt, dùng được trên
  điện thoại (360px) và máy tính (tới 1920px), không cuộn ngang; nút, liên kết bấm được có vùng bấm ≥ 44×44px.

## Ngoài phạm vi
- Mọi mục "AI không bao giờ làm" ở trên.
- Xuất đoàn phả ra Google Drive qua AI: chờ tính năng xuất ra Drive trên web có đã.
- Chức năng chưa có trên web (AI không có việc web không có).
- Xóa bản ghi, dù từng cái một (PO, 12/12/2026: không cho).
- Đọc ảnh, tệp trên Drive để AI phân tích.
- Việc tự chạy theo lịch, không người giám sát.
- Quyền riêng cho AI vượt quyền người dùng.
- Chức năng spec 015-drive-in-features (ảnh trong hoạt động) cho tới khi spec đó ra mắt.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã trả lời (PO, 12/12/2026), đã đưa vào các mục trên: không xóa từng bản ghi; mọi Huynh trưởng cấp được kết
nối; được sửa Huynh trưởng; không xuất dữ liệu (trừ xuất ra Drive về sau, AI không đọc file); Tệp Drive cho
đọc, tạo thư mục, đổi tên; đọc mọi dữ liệu trừ PII, PII chỉ ghi; bỏ nhóm "báo cáo" (AI tự tính từ dữ liệu đọc).

Chốt thêm (PO, 12/12/2026): cho tải lên; họ tên, ngày sinh không phải PII; mặc định phạm vi lúc cấp: tắt hết,
người cấp tự bật.

Còn lại: không.
