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
   nhập từ file Excel hoặc CSV, phân quyền theo chức vụ. Không nhắc việc chưa làm.
3. **Ai dùng**: Huynh trưởng của đơn vị. Đoàn sinh và phụ huynh không đăng nhập.
4. **Dữ liệu của đơn vị**: mỗi đơn vị có dữ liệu riêng, đơn vị khác không thấy; chỉ Huynh trưởng
   của đơn vị xem được. Link tới trang điều khoản (`/dieu-khoan`).
5. **Cách bắt đầu**: (a) có link của đơn vị từ Huynh trưởng khác thì mở link đó; (b) chưa có đơn vị
   thì đăng nhập rồi tạo đơn vị. Không liệt kê hay gợi ý đơn vị nào (spec 002).
6. **Dòng "không chính thức"**: ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình
   Phật Tử; nằm ở đầu hoặc ngay dưới phần mô tả, không chỉ ở chân trang.
7. **Về dự án**: ai vận hành (dự án cộng đồng), miễn phí, và cách liên hệ góp ý hoặc báo lỗi (xem
   câu hỏi mở).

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
- [ ] KHI trang tải THÌ không dùng ảnh hay phông tải từ bên ngoài, không có dữ liệu cá nhân nào, không
  có cookie mới.
- [ ] Mọi chữ trên trang bằng tiếng Việt; Đội/Chúng/Đàn không gọi là "nhóm".

## Ngoài phạm vi
- Nội dung điều khoản dữ liệu (`/dieu-khoan`): spec riêng, cần xong trước khi dùng thật (spec 002).
- Trang hướng dẫn sử dụng chi tiết, câu hỏi thường gặp, blog, đa ngôn ngữ.
- Số liệu thống kê (số đơn vị, số người dùng), lời chứng thực, tên đơn vị đang dùng.
- Đăng ký nhận tin, form liên hệ trong ứng dụng.
- Tên miền, SEO, mạng xã hội chia sẻ (ảnh xem trước link): để sau nếu PO muốn.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Các giả định tôi đã đặt, cần PO xác nhận:
1. **Tên dự án**: trang đang dùng tên làm việc "aolam". Tên hiển thị cho Huynh trưởng là gì (và có
   logo hay biểu tượng không)?
2. **Cách liên hệ**: góp ý, báo lỗi qua đâu: GitHub Issues (Huynh trưởng ít dùng), email, nhóm Zalo,
   hay Facebook? Tôi chưa có địa chỉ nào để ghi nên sẽ không ghi gì cho tới khi PO cho.
3. **Ai vận hành**: ghi "dự án cộng đồng, do tình nguyện viên vận hành" là đủ, hay muốn ghi tên
   người/nhóm? Có ghi dự án miễn phí và không có cam kết hoạt động liên tục không?
4. **Mã nguồn**: có đặt link tới kho mã nguồn công khai không (nếu kho công khai)?
5. **Nội dung dữ liệu**: mục 4 chỉ nói chung (dữ liệu riêng từng đơn vị, chỉ Huynh trưởng xem). Có
   nhắc máy chủ ở nước ngoài ngay trên trang không, hay để trong điều khoản (ADR 0010)?
6. **Ảnh minh họa**: dùng ảnh chụp màn hình giao diện với dữ liệu giả, hay chỉ chữ và biểu tượng
   đơn giản? Đề xuất: chỉ chữ và biểu tượng cho nhẹ, nhanh trên điện thoại cũ.
7. **Quan hệ với tổ chức**: có cần nói rõ ứng dụng chưa được Ban Hướng dẫn nào chấp thuận, hay dòng
   "không chính thức" như hiện nay là đủ?
