# Spec 018: Donate by QR code (Ủng hộ bằng mã QR)

Trạng thái: Implemented
Phê duyệt: 16/12/2026, PO yêu cầu lập plan sau khi trả lời hết câu hỏi mở; PR https://github.com/ducchetrongminh/aolam/pull/124
Liên quan: spec 004 (trang chủ), spec 010 (hướng dẫn); `docs/constitution.md` IV, V, VI, IX; ADR 0010.

## Tại sao
Ứng dụng miễn phí, do tình nguyện viên vận hành (spec 004). Người dùng muốn góp tiền ủng hộ phải hỏi riêng. Cần một chỗ rõ ràng, đơn giản để
quét mã QR chuyển khoản ủng hộ chính ứng dụng.

## Cái gì
Một mã QR ủng hộ cố định của chủ ứng dụng (một ảnh QR do PO cung cấp, là tệp của chính ứng dụng).
Ủng hộ hoàn toàn tự nguyện, không ràng buộc mục đích sử dụng tiền (PO, 16/12/2026), qua app ngân hàng của người ủng hộ; ứng dụng không xử lý tiền, không
lưu thông tin người ủng hộ, không đòi hỏi gì để dùng tính năng khác.

Nơi hiện (PO, 16/12/2026: trang chủ và một mục khác ở header):
1. **Trang chủ `/`**: khối "Ủng hộ Áo Lam" gần cuối trang, trước "Về dự án": một câu ngắn, ảnh QR, tên
   chủ tài khoản và ngân hàng bằng chữ (để chuyển tay nếu không quét được).
2. **Header, người đã đăng nhập**: mục "Ủng hộ" trong menu "Khác ▾" (điện thoại không đủ chỗ trên
   thanh chính) mở trang `/ung-ho`.
3. **Trang `/ung-ho`** (ai cũng mở được, không cần đăng nhập): cùng nội dung khối ở trang chủ, QR lớn,
   có link chia sẻ qua Zalo.
4. **Chân trang** (mọi trang có chân trang): liên kết "Ủng hộ" tới `/ung-ho`.

Không đặt ở trang Hướng dẫn (PO, 16/12/2026) và không đặt trong màn hình làm việc của đơn vị.

## User stories
- Là Huynh trưởng thấy ứng dụng hữu ích, tôi muốn quét mã QR để ủng hộ duy trì ứng dụng.
- Là người nhận link từ Zalo, tôi muốn mở trang ủng hộ mà không cần đăng nhập.
- Là người dùng không muốn ủng hộ, tôi muốn không bị làm phiền hay bị chặn tính năng nào.

## Tiêu chí chấp nhận
- [ ] KHI mở `/` (đã hoặc chưa đăng nhập) THÌ thấy khối ủng hộ với ảnh QR, chữ thay thế (alt) tiếng
  Việt, tên chủ tài khoản (có trong ảnh).
- [ ] KHI người đã đăng nhập mở menu "Khác ▾" THÌ có mục "Ủng hộ" dẫn tới `/ung-ho`.
- [ ] KHI người chưa đăng nhập mở `/ung-ho` THÌ thấy trang với QR, không bị chuyển sang đăng nhập.
- [ ] KHI trang có chân trang THÌ có liên kết "Ủng hộ" tới `/ung-ho`.
- [ ] KHI xem trên điện thoại 360 px và laptop 1280 px THÌ QR đủ lớn để quét, không cuộn ngang.
- [ ] KHI trang tải THÌ ảnh QR là tệp của chính ứng dụng, không tải từ bên ngoài, không cookie mới,
  không thu thập dữ liệu người ủng hộ.
- [ ] KHI dùng bất kỳ tính năng nào THÌ không bị chặn, nhắc nhở hay hiện cửa sổ bật lên về ủng hộ.
- [ ] KHI đọc trang THÌ nói rõ ủng hộ là tự nguyện, và ứng dụng không phải sản phẩm chính thức của
  Gia Đình Phật Tử (constitution IV).

## Ngoài phạm vi
- Xử lý thanh toán, theo dõi ai đã ủng hộ, biên nhận, báo cáo thu chi.
- QR theo đơn vị hoặc quyên góp theo đợt (PO chọn QR ủng hộ chính ứng dụng).
- Sinh QR theo số tiền hay nội dung chuyển khoản.

## Câu hỏi mở
Đã trả lời (PO, 16/12/2026): ảnh QR đã gửi; không thêm liên kết ở Hướng dẫn; câu kêu gọi không nêu mục
đích dùng tiền. Câu kêu gọi đề xuất: "Áo Lam miễn phí, do tình nguyện viên vận hành. Nếu thấy hữu ích,
bạn có thể ủng hộ tác giả bằng cách quét mã QR bên dưới. Hoàn toàn tự nguyện."
