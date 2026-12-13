# Spec 004: Intro home page (Trang chủ giới thiệu dự án)

Trạng thái: Implemented
Phê duyệt: 09/12/2026, https://github.com/ducchetrongminh/aolam/pull/65
Sửa đổi: 09/12/2026 — người đã đăng nhập cũng thấy trang giới thiệu ở `/`; nút đăng nhập đổi thành nút
"Đơn vị của tôi" (PO). Phê duyệt sửa đổi: khi PO merge PR chứa sửa đổi này.
Sửa đổi: 13/12/2026 — làm mới trang: tính năng cập nhật đến spec 017, thiết kế hiện đại và tươi
(PO), ảnh xem trước khi chia sẻ link (PO), giữ tĩnh, không hoạt ảnh (PO). Phê duyệt sửa đổi: khi PO
merge PR chứa sửa đổi này.
Liên quan: spec 002 (mục "Ngoài phạm vi" và dòng "Phụ thuộc": trang giới thiệu phải xong trước khi
đơn vị thật dùng ứng dụng); `docs/constitution.md` IV, V, VI, IX; ADR 0006, 0010; NQ không áp dụng.

## Tại sao
Ứng dụng hiện chỉ có một trang đầu rất ngắn cho người chưa đăng nhập: một câu mô tả và nút đăng
nhập. Huynh trưởng nhận link từ người quen, hoặc một Huynh trưởng tìm tới tự tạo đơn vị, chưa biết
ứng dụng làm gì, ai làm ra, có phải của Ban Hướng dẫn hay không, dữ liệu Đoàn sinh nằm ở đâu. Hiến
chương dự án (IV) bắt buộc nói rõ đây là ứng dụng cộng đồng, không chính thức. Người dùng nhiều tuổi,
ít rành kỹ thuật, nên trang phải giải thích đơn giản và đưa họ tới đúng bước tiếp theo.

## Cái gì
Trang chủ (`/`) giới thiệu dự án bằng tiếng Việt, đọc được trên điện thoại và máy tính
(constitution IX). **Ai mở `/` cũng thấy trang này**, đã đăng nhập hay chưa (PO, 09/12/2026); chỉ nút
hành động chính khác nhau: người chưa đăng nhập thấy "Đăng nhập bằng Google", người đã đăng nhập thấy
"Đơn vị của tôi". Nút "Đơn vị của tôi" đưa vào đơn vị theo quy tắc điểm đến của spec 002 (đơn vị mở
gần nhất trên máy này, hoặc đơn vị duy nhất, hoặc danh sách Đơn vị của tôi). Spec 002 đổi theo: `/`
không còn tự chuyển người đã đăng nhập vào đơn vị.

Nội dung, theo thứ tự (đề xuất, PO sửa):
1. **Tiêu đề và một câu mô tả**: ứng dụng giúp đơn vị Gia Đình Phật Tử quản lý danh sách Huynh
   trưởng và Đoàn sinh. Nút "Đăng nhập bằng Google", hoặc "Đơn vị của tôi" nếu đã đăng nhập.
2. **Ứng dụng làm được gì**, chỉ những việc đã có, mỗi việc một thẻ ngắn có biểu tượng: danh sách
   Đoàn sinh và Huynh trưởng theo Đội/Chúng/Đàn và Đoàn; nhập từ file Excel hoặc CSV; điểm danh
   hằng tuần và hoạt động; Khí mãnh (tài sản); lưu tệp trên Google Drive của đơn vị; xuất hồ sơ và
   dữ liệu; nhờ trợ lý AI (ChatGPT, Claude, Gemini) làm việc thay mình, luôn xem trước rồi mới xác
   nhận; phân quyền theo chức vụ. Không nhắc việc chưa làm. Kèm **ảnh chụp màn hình** giao diện,
   chỉ dùng dữ liệu giả (PO, 09/12/2026).
3. **Ai dùng**: Huynh trưởng của đơn vị. Đoàn sinh và phụ huynh không đăng nhập.
4. **Dữ liệu của đơn vị**: mỗi đơn vị có dữ liệu riêng, đơn vị khác không thấy; chỉ Huynh trưởng
   của đơn vị xem được. Link tới trang điều khoản (`/dieu-khoan`).
5. **Cách bắt đầu**: (a) có link của đơn vị từ Huynh trưởng khác thì mở link đó; (b) chưa có đơn vị
   thì đăng nhập rồi tạo đơn vị. Không liệt kê hay gợi ý đơn vị nào (spec 002).
6. **Dòng "không chính thức"**: ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình
   Phật Tử; nằm ở đầu hoặc ngay dưới phần mô tả, không chỉ ở chân trang.
7. **Về dự án**, cuối trang, ngắn gọn: dự án cộng đồng do tình nguyện viên vận hành, miễn phí, tên
   "Áo Lam"; một dòng ngắn nhắc mã nguồn mở kèm liên kết tới kho mã nguồn công khai, không đặt ở đầu
   trang. Không ghi gì về máy chủ đặt ở đâu (để trong điều khoản) và không ghi địa chỉ liên hệ.

## User stories
- Là Huynh trưởng nhận link ứng dụng qua Zalo, tôi muốn biết ứng dụng làm gì và có đáng tin không
  trước khi đăng nhập bằng Google.
- Là Huynh trưởng chưa có đơn vị trên ứng dụng, tôi muốn biết phải làm gì để bắt đầu.
- Là Huynh trưởng lớn tuổi, tôi muốn trang ngắn, chữ lớn, đọc trên điện thoại không phải phóng to.
- Là người của Ban Hướng dẫn hoặc Huynh trưởng khác, tôi muốn thấy rõ ứng dụng không phải sản phẩm
  chính thức của tổ chức.

## Tiêu chí chấp nhận
- [ ] KHI người chưa đăng nhập mở `/` THÌ thấy trang giới thiệu với các mục 1–7 ở trên, có nút
  "Đăng nhập bằng Google" dẫn tới `/dang-nhap/google`, và không có nút "Đơn vị của tôi".
- [ ] KHI người đã đăng nhập mở `/` THÌ thấy đúng trang giới thiệu đó, có nút "Đơn vị của tôi" thay
  cho nút đăng nhập, và không bị chuyển trang.
- [ ] KHI người đã đăng nhập bấm "Đơn vị của tôi" THÌ vào đơn vị theo quy tắc điểm đến của spec 002.
- [ ] KHI đăng nhập Google xong từ nút ở trang này THÌ vào đơn vị theo quy tắc điểm đến (spec 002),
  như trước.
- [ ] KHI mở trang THÌ dòng "không chính thức" nhìn thấy mà không phải cuộn (điện thoại 360×640 và
  laptop), và có trên mọi trang có chân trang.
- [ ] KHI mở trang THÌ không có tên, số liệu hay gợi ý của bất kỳ đơn vị nào, và trang không đọc
  dữ liệu của đơn vị (kiểm bằng test: nội dung trang giống nhau với mọi người, chỉ nút chính khác).
- [ ] KHI bấm liên kết điều khoản THÌ mở `/dieu-khoan`.
- [ ] KHI xem trên điện thoại 360 px và laptop 1280 px THÌ không cuộn ngang, nút bấm đủ lớn, chữ
  thân bài không nhỏ hơn 16 px; bố cục màn rộng dùng chỗ trống thay vì kéo giãn trang điện thoại.
- [ ] KHI mở trang THÌ ảnh chụp màn hình là dữ liệu giả, có chữ thay thế (alt) bằng tiếng Việt, tải
  lười (lazy) và có kích thước cố định để trang không nhảy; có cả ảnh điện thoại và ảnh máy tính nếu
  cần để đọc được.
- [ ] KHI trang tải THÌ không dùng ảnh hay phông tải từ bên ngoài (ảnh là tệp của chính ứng dụng), không có dữ liệu cá nhân nào, không
  có cookie mới.
- [ ] KHI mở trang THÌ phần đầu trang (hero) có nền màu thương hiệu, tiêu đề lớn, nút hành động chính
  và dòng "không chính thức" nhìn thấy ngay, không phải cuộn (điện thoại 360×640 và laptop).
- [ ] KHI mở trang THÌ có đủ thẻ cho mọi tính năng ở mục 2; trang không có hoạt ảnh tự chạy; chữ và
  nút đạt tương phản AA trên mọi nền.
- [ ] KHI link trang được chia sẻ (Zalo, Facebook) THÌ có ảnh xem trước (`og:image`) là tệp của chính
  ứng dụng, 1200×630, không có dữ liệu thật; tiêu đề và mô tả xem trước bằng tiếng Việt.
- [ ] Mọi chữ trên trang bằng tiếng Việt; Đội/Chúng/Đàn không gọi là "nhóm".

## Ngoài phạm vi
- Nội dung điều khoản dữ liệu (`/dieu-khoan`): đã viết (PO, 09/12/2026), phiên bản trong `src/terms-wording.ts`.
- Trang hướng dẫn sử dụng chi tiết, câu hỏi thường gặp, blog, đa ngôn ngữ.
- Số liệu thống kê (số đơn vị, số người dùng), lời chứng thực, tên đơn vị đang dùng.
- Kênh góp ý, báo lỗi: PO sẽ làm trên web của ứng dụng (09/12/2026), thuộc spec riêng; trang này chưa
  ghi địa chỉ liên hệ nào. Đăng ký nhận tin.
- Tên miền, SEO nâng cao: để sau nếu PO muốn. (Ảnh xem trước link đã vào phạm vi, 13/12/2026.)
- Hoạt ảnh, video, lời chứng thực, số liệu (PO giữ trang tĩnh, 13/12/2026).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã trả lời (PO, 09/12/2026):
1. Tên dự án: **Áo Lam**.
2. Kênh góp ý, báo lỗi: sẽ làm trên web (spec riêng); trang này chưa ghi gì.
3. Dự án cộng đồng, tình nguyện viên, miễn phí.
4. Nhắc ngắn gọn (mã nguồn mở), không đặt ở đầu trang.
5. Không nhắc máy chủ ở nước ngoài trên trang.
6. Dùng ảnh chụp màn hình.
7. Dòng "không chính thức" như hiện nay là đủ.

Đã xác nhận (PO, 09/12/2026): cả 4 điểm tôi diễn giải được đồng ý.
- Câu 4: một dòng ngắn nhắc mã nguồn mở kèm liên kết, đặt cuối trang; dòng "không chính thức" vẫn
  hiện rõ như hiến chương IV.
- Câu 2: kênh góp ý làm trong ứng dụng, spec riêng; trang này chưa ghi địa chỉ liên hệ.
- Logo: chưa có, chỉ chữ "Áo Lam".
- Ảnh chụp màn hình dữ liệu giả của trang được đặt trong kho mã; luật cấm commit ảnh chụp chỉ áp
  dụng cho ảnh kiểm thử trong PR.
