# Spec 018: Email-password accounts and 2026 administrative units (Đăng ký tài khoản mật khẩu và địa giới hành chính mới)

Trạng thái: Draft
Phê duyệt: Chờ PO / Engineering Owner duyệt PR (đã cài đặt và kiểm thử trên local)
Liên quan: spec 002 (đơn vị, tài khoản, đăng nhập); ADR 0008 (đăng nhập và phiên); ADR 0006 (cô lập theo đơn vị); `docs/constitution.md` IV, VI, IX.

## Tại sao
1. Khi triển khai thực tế tại nhiều đơn vị GĐPT, không phải Huynh trưởng nào cũng muốn hoặc thuận tiện dùng đăng nhập Google OAuth trên mọi thiết bị. Cho phép đăng ký và đăng nhập bằng email + mật khẩu song song với Google giúp Huynh trưởng tiếp cận dễ hơn mà vẫn giữ nguyên cơ chế phiên (session) và cô lập theo đơn vị.
2. Danh mục đơn vị hành chính (tỉnh/thành, phường/xã) dùng khi tạo đơn vị và ghi địa chỉ cần phản ánh đúng mẫu địa giới hành chính Việt Nam cập nhật mới nhất thay vì danh sách cũ.

## Cái gì
### 1. Đăng ký và đăng nhập bằng email + mật khẩu
- Trên thanh điều hướng khi chưa đăng nhập có nút **Đăng nhập** (`/dang-nhap`) và **Đăng ký** (`/dang-ky`).
- Trang `/dang-ky` cho phép người dùng tạo tài khoản mới bằng họ tên, email và mật khẩu (tối thiểu 8 ký tự, xác nhận lại mật khẩu).
- Trang `/dang-nhap` hỗ trợ đăng nhập bằng email + mật khẩu song song với nút **Đăng nhập bằng Google** (khi cấu hình Google OAuth sẵn sàng).
- Mật khẩu được băm an toàn bằng PBKDF2-SHA256 kèm salt ngẫu nhiên, không bao giờ lưu dạng văn bản thuần.
- Sau khi đăng ký hoặc đăng nhập thành công, luồng chọn đơn vị (`/don-vi-cua-toi`) hoặc tạo đơn vị mới giữ nguyên theo spec 002.

### 2. Cập nhật địa giới hành chính mới
- Dữ liệu đơn vị hành chính dùng trong biểu mẫu tạo đơn vị và hồ sơ thành viên được cập nhật theo cấu trúc mới (migration `0040_admin_units_update.sql`), áp dụng chung cho toàn hệ thống, không gắn cứng bất kỳ đơn vị cụ thể nào.

## User stories
- Là một Huynh trưởng mới, tôi muốn đăng ký tài khoản bằng email và mật khẩu để đăng nhập nhanh trên điện thoại hoặc máy tính mà không bắt buộc dùng Google.
- Là người lập đơn vị mới trên Áo Lam, tôi muốn chọn đúng tên xã/phường/tỉnh theo mẫu địa giới hành chính mới nhất để hồ sơ đơn vị chính xác.

## Tiêu chí chấp nhận
- [x] KHI người dùng mở `/dang-ky` VÀ nhập email hợp lệ, mật khẩu ≥ 8 ký tự khớp xác nhận THÌ hệ thống tạo thông tin đăng nhập đã băm muối và tạo phiên đăng nhập.
- [x] KHI người dùng đăng ký trùng email đã tồn tại hoặc mật khẩu ngắn hơn 8 ký tự / không khớp THÌ hệ thống từ chối (HTTP 400), giữ lại dữ liệu hợp lệ đã nhập và báo lỗi rõ ràng bằng tiếng Việt.
- [x] KHI người dùng mở `/dang-nhap` VÀ nhập đúng email + mật khẩu đã đăng ký THÌ đăng nhập thành công và chuyển về `/don-vi-cua-toi`.
- [x] KHI người dùng nhập sai email hoặc sai mật khẩu THÌ hệ thống trả về lỗi chung (không lộ email có tồn tại hay không) và không tạo phiên.
- [x] KHI đơn vị mới được tạo hoặc hồ sơ hiển thị địa giới hành chính THÌ danh sách địa phương lấy theo bảng đã cập nhật của migration `0040_admin_units_update.sql`.

## Ngoài phạm vi
- Quên mật khẩu / gửi email đặt lại mật khẩu qua SMTP (sẽ tách thành spec riêng khi có dịch vụ gửi email production).
- Đăng nhập bằng số điện thoại / OTP SMS.

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- PO có muốn giữ đăng nhập email + mật khẩu song song với Google OAuth trên production (cần bổ sung ADR cập nhật ADR 0008), hay chỉ dùng cho staging/demo trước khi có tính năng đặt lại mật khẩu qua email?
- Danh mục xã/phường sau sáp nhập 2026 có cần giữ mã tra cứu địa danh cũ để tương thích hồ sơ lịch sử hay không?
