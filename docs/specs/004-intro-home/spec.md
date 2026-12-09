# Spec 004: Intro home page (Trang chủ giới thiệu dự án)

Trạng thái: Draft
Phê duyệt: chưa
Liên quan: spec 002 (mục "Ngoài phạm vi" và dòng "Phụ thuộc": trang giới thiệu phải xong trước khi
đơn vị thật dùng ứng dụng); `docs/constitution.md` IV, V, VI, IX; ADR 0006, 0010; NQ không áp dụng.

## Tại sao
Ứng dụng hiện chỉ có một trang đầu rất ngắn cho người chưa đăng nhập: một câu mô tả và nút đăng
nhập. Huynh trưởng nhận link từ người quen, hoặc một Huynh trưởng tìm tới tự tạo đơn vị, chưa biết
ứng dụng làm gì, ai làm ra, có phải của Ban Hướng dẫn hay không, dữ liệu Đoàn sinh nằm ở đâu. Hiến
chương dự án (IV) bắt buộc nói rõ đây là ứng dụng cộng đồng, không chính thức. Người dùng nhiều tuổi,
ít rành kỹ thuật, nên trang phải giải thích đơn giản và đưa họ tới đúng bước tiếp theo.

## Cái gì
Trang chủ (`/`) cho người **chưa đăng nhập** giới thiệu dự án bằng tiếng Việt, đọc được trên điện
thoại và máy tính (constitution IX). Người đã đăng nhập vẫn được đưa vào đơn vị theo spec 002, không
thấy trang này.

Nội dung, theo thứ tự (đề xuất, PO sửa):
1. **Tiêu đề và một câu mô tả**: ứng dụng giúp đơn vị Gia Đình Phật Tử quản lý danh sách Huynh
   trưởng và Đoàn sinh. Nút "Đăng nhập bằng Google".
2. **Ứng dụng làm được gì**, chỉ những việc đã có: danh sách Đoàn sinh theo Đội/Chúng/Đàn và Đoàn,
   nhập từ file Excel hoặc CSV, phân quyền theo chức vụ. Không nhắc việc chưa làm. Kèm **ảnh chụp
   màn hình** giao diện, chỉ dùng dữ liệu giả (PO, 09/12/2026).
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
  "Đăng nhập bằng Google" dẫn tới `/dang-nhap/google`.
- [ ] KHI người đã đăng nhập mở `/` THÌ hành vi như spec 002 (vào đơn vị theo quy tắc điểm đến), không
  thấy trang giới thiệu.
- [ ] KHI mở trang THÌ dòng "không chính thức" nhìn thấy mà không phải cuộn (điện thoại 360×640 và
  laptop), và có trên mọi trang có chân trang.
- [ ] KHI mở trang THÌ không có tên, số liệu hay gợi ý của bất kỳ đơn vị nào, và trang không đọc
  dữ liệu của đơn vị (kiểm bằng test: trang giống nhau cho mọi người chưa đăng nhập).
- [ ] KHI bấm liên kết điều khoản THÌ mở `/dieu-khoan`.
- [ ] KHI xem trên điện thoại 360 px và laptop 1280 px THÌ không cuộn ngang, nút bấm đủ lớn, chữ
  thân bài không nhỏ hơn 16 px; bố cục màn rộng dùng chỗ trống thay vì kéo giãn trang điện thoại.
- [ ] KHI mở trang THÌ ảnh chụp màn hình là dữ liệu giả, có chữ thay thế (alt) bằng tiếng Việt, tải
  lười (lazy) và có kích thước cố định để trang không nhảy; có cả ảnh điện thoại và ảnh máy tính nếu
  cần để đọc được.
- [ ] KHI trang tải THÌ không dùng ảnh hay phông tải từ bên ngoài (ảnh là tệp của chính ứng dụng), không có dữ liệu cá nhân nào, không
  có cookie mới.
- [ ] Mọi chữ trên trang bằng tiếng Việt; Đội/Chúng/Đàn không gọi là "nhóm".

## Ngoài phạm vi
- Nội dung điều khoản dữ liệu (`/dieu-khoan`): spec riêng, cần xong trước khi dùng thật (spec 002).
- Trang hướng dẫn sử dụng chi tiết, câu hỏi thường gặp, blog, đa ngôn ngữ.
- Số liệu thống kê (số đơn vị, số người dùng), lời chứng thực, tên đơn vị đang dùng.
- Kênh góp ý, báo lỗi: PO sẽ làm trên web của ứng dụng (09/12/2026), thuộc spec riêng; trang này chưa
  ghi địa chỉ liên hệ nào. Đăng ký nhận tin.
- Tên miền, SEO, mạng xã hội chia sẻ (ảnh xem trước link): để sau nếu PO muốn.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã trả lời (PO, 09/12/2026):
1. Tên dự án: **Áo Lam**.
2. Kênh góp ý, báo lỗi: sẽ làm trên web (spec riêng); trang này chưa ghi gì.
3. Dự án cộng đồng, tình nguyện viên, miễn phí.
4. Nhắc ngắn gọn (mã nguồn mở), không đặt ở đầu trang.
5. Không nhắc máy chủ ở nước ngoài trên trang.
6. Dùng ảnh chụp màn hình.
7. Dòng "không chính thức" như hiện nay là đủ.

Còn lại, tôi hiểu như sau, PO xác nhận hoặc sửa:
- Câu 4 tôi hiểu là liên kết tới mã nguồn công khai, nhắc ngắn ở cuối trang. Nếu ý PO là dòng "không
  chính thức" cũng không để ở đầu, xin nói rõ: hiến chương IV đòi dòng đó phải hiện rõ.
- Câu 2: "sẽ làm trên web" tôi hiểu là kênh góp ý nằm trong ứng dụng, làm sau; xin PO xác nhận.
- Logo: chưa có; trang chỉ dùng tên "Áo Lam" bằng chữ.
- Ảnh chụp màn hình phải nằm trong kho mã (là tài nguyên của trang), trong khi `CLAUDE.md` cấm commit
  ảnh chụp. Tôi hiểu luật đó chỉ áp dụng cho ảnh kiểm thử trong PR, không áp dụng cho ảnh của trang
  này, và chỉ dùng dữ liệu giả. PO xác nhận?
