# Spec 019: Unit role hierarchy and role-based navigation (Phân cấp 7 chức vụ đơn vị và thanh điều hướng theo chức vụ)

Trạng thái: Draft
Phê duyệt: Chờ PO / Engineering Owner duyệt PR (đã cài đặt, kiểm thử tự động và kiểm tra UX/UI trên local)
Liên quan: spec 002 (chức vụ và quyền); spec 007 (sĩ số, điểm danh); spec 011 (khí mãnh); spec 012 (hoạt động); spec 013 (tệp); spec 015 (trang chủ đơn vị); spec 020, 021, 022; ADR 0006; `docs/domain/processes/leaders-and-positions.md`.

## Tại sao
Trong cơ cấu thực tế của một đơn vị GĐPT, Ban Thường vụ và Huynh trưởng quản lý Đoàn có ranh giới trách nhiệm rất rõ:
- **Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó** phụ trách điều hành chung và theo dõi toàn bộ đơn vị, không trực tiếp sửa số liệu chi tiết của Thư ký, Thủ quỹ hay từng Đoàn.
- **Thư ký** chuyên trách sổ danh bộ, văn thư đơn vị, hoạt động chung (và tạm thời kiêm quản trị viên hệ thống cho đến khi tách vai trò quản trị riêng).
- **Thủ quỹ** chuyên trách sổ thu chi và khí mãnh tổng hợp của cả đơn vị.
- **Đoàn trưởng, Đoàn phó** (và người được giao tạm) trực tiếp vận hành 5 đầu việc hằng tuần của đúng Đoàn mình phụ trách.

Ngoài ra, kiểu nút chuyển đổi chế độ ("Vào trang Đoàn" / "Về Ban Thường vụ") gây thao tác thừa. Dùng một **thanh điều hướng theo chức vụ luôn bắt đầu bằng nút `Trang chủ`** giúp mọi Huynh trưởng vừa bấm thẳng vào việc mình phụ trách, vừa quay về xem tổng quan toàn đơn vị trong 1 lần bấm.

## Cái gì
Áp dụng thống nhất cho **mọi đơn vị GĐPT** dùng hệ thống Áo Lam:

### 1. Ma trận quyền 7 chức vụ đơn vị
| Chức vụ | Quyền xem chung | Quyền tải ảnh / tệp (`Tệp`) | Quyền thêm / sửa / xóa |
|---|---|---|---|
| **Gia trưởng** (`unit_head`) | Xem toàn bộ 8 mục chung + Thu chi + Sổ danh bộ | Có | **Chỉ xem** (không sửa hay can thiệp dữ liệu nghiệp vụ) |
| **Liên Đoàn trưởng** (`head_leader`) | Xem toàn bộ 8 mục chung + Thu chi + Sổ danh bộ | Có | **Chỉ xem** |
| **Liên Đoàn phó** (`deputy_head_leader`) | Xem toàn bộ 8 mục chung + Thu chi + Sổ danh bộ | Có | **Chỉ xem** |
| **Thư ký** (`secretary`, tạm kiêm `is_admin`) | Xem toàn bộ 8 mục chung + Thu chi + Sổ danh bộ | Có | Quản trị đơn vị (đoàn, chức vụ, mời/duyệt HT), **Sổ danh bộ** (ĐS & HT), **Văn thư đơn vị**, **Hoạt động**; không sửa Khí mãnh hay Thu chi |
| **Thủ quỹ** (`treasurer`) | Xem toàn bộ 8 mục chung + Thu chi + Sổ danh bộ | Có | **Khí mãnh cả đơn vị**, **Thu chi** (Quỹ hiện còn & trang sự kiện); không sửa Sổ danh bộ, Văn thư, Hoạt động, hay Khí mãnh của Đoàn |
| **Đoàn trưởng / Đoàn phó / Giao tạm** | Xem toàn bộ 8 mục chung + Thu chi + Sổ danh bộ | Có | Chỉ 5 mục của **đúng Đoàn mình phụ trách**: **Danh sách** (thêm, sửa, cho nghỉ, **xóa** Đoàn sinh), **Điểm danh**, **Tu học**, **Khí mãnh Đoàn**, **Văn thư Đoàn** |

*Lưu ý kiêm nhiệm*: Nếu một Huynh trưởng giữ nhiều chức vụ (vd. Thư ký kiêm Đoàn trưởng Oanh Vũ Nam), quyền được **cộng gộp** đúng theo các chức vụ đang giữ.

### 2. Thanh điều hướng theo chức vụ & nút `Trang chủ`
- **Mọi chức vụ đều luôn có nút `Trang chủ`** ở vị trí đầu tiên trên thanh điều hướng để về màn hình xem tổng quan toàn đơn vị (8 mục chung + Thu chi + Sổ danh bộ), bỏ hẳn nút chuyển đổi chế độ Ban Thường vụ.
- Các mục trên thanh điều hướng theo chức vụ:
  - **Gia trưởng / Liên Đoàn trưởng / Liên Đoàn phó**: `Trang chủ`
  - **Thủ quỹ**: `Trang chủ · Khí mãnh tổng · Thu chi`
  - **Thư ký**: `Trang chủ · Sổ danh bộ · Văn thư · Hoạt động`
  - **Đoàn trưởng / Đoàn phó**: `Trang chủ · Danh sách · Điểm danh · Tu học · Khí mãnh · Văn thư` (liên kết thẳng vào Đoàn đang phụ trách; chỉ hiện menu chọn Đoàn gọn ở góc phải khi kiêm quản lý ≥ 2 Đoàn).
- **Responsive**:
  - Máy tính: thanh điều hướng nằm ngang hàng với tên đơn vị ở giữa đầu trang, không chồng chữ trên mọi độ rộng (`1024px`, `1280px+`).
  - Điện thoại (`< 768px`): thanh điều hướng chuyển xuống **thanh dưới đáy màn hình** (bottom tab bar) để thao tác bằng ngón cái thuận tiện.

### 3. Chuẩn hóa giao diện bảng ngang, chữ & vùng bấm
- Chuyển các màn hình danh sách chính (Đoàn sinh, Điểm danh, Tu học, Văn thư, Khí mãnh tổng, Sổ danh bộ, Thu chi) sang dạng **bảng ngang** có cuộn ngang riêng khi màn hình hẹp.
- Điều chỉnh tỷ lệ cỡ chữ hài hòa (`14px` thân bài, `13px` chữ phụ, `20px–28px` tiêu đề), canh giữa chữ trong toàn bộ nút/tab/pill, chiều cao vùng bấm nút chức năng tối thiểu `40px` (`min-h-10`) và đầy đủ nhãn hỗ trợ đọc màn hình (`aria-label`).

## User stories
- Là **Gia trưởng / Liên Đoàn trưởng / Liên Đoàn phó**, tôi muốn xem đầy đủ tình hình mọi mục của đơn vị mà không sợ bấm nhầm làm thay đổi sổ sách của Thư ký, Thủ quỹ hay các Đoàn.
- Là **Đoàn trưởng / Đoàn phó**, tôi muốn có nút `Trang chủ` ngay trên thanh điều hướng cùng 5 mục quản lý Đoàn mình để chuyển nhanh giữa việc Đoàn và việc xem chung đơn vị.
- Là **Thư ký**, tôi muốn thanh điều hướng hiển thị đúng `Trang chủ · Sổ danh bộ · Văn thư · Hoạt động` để thao tác hằng tuần nhanh gọn.
- Là **Thủ quỹ**, tôi muốn thanh điều hướng hiển thị đúng `Trang chủ · Khí mãnh tổng · Thu chi`.
- Là **Huynh trưởng** ở bất kỳ chức vụ nào, tôi muốn được phép tải hình ảnh hoạt động lên mục `Tệp` của đơn vị.

## Tiêu chí chấp nhận
- [x] KHI Gia trưởng, Liên Đoàn trưởng hoặc Liên Đoàn phó truy cập các route thêm/sửa/xóa ở Sổ danh bộ, Đoàn sinh, Điểm danh, Tu học, Khí mãnh, Văn thư, Thu chi, Hoạt động, Chức vụ THÌ hệ thống trả về HTTP 403 và không hiển thị nút sửa trên giao diện.
- [x] KHI Thư ký truy cập Sổ danh bộ, Văn thư đơn vị, Hoạt động, Quản trị đơn vị THÌ được phép thêm/sửa/xóa; KHI gửi yêu cầu ghi vào Khí mãnh hoặc Thu chi THÌ bị từ chối (HTTP 403).
- [x] KHI Thủ quỹ truy cập Khí mãnh (cả đơn vị) và Thu chi THÌ được phép thêm/sửa/xóa; KHI gửi yêu cầu ghi vào Khí mãnh Đoàn, Văn thư, Hoạt động, Sổ danh bộ hoặc Chức vụ THÌ bị từ chối (HTTP 403).
- [x] KHI Đoàn trưởng/Đoàn phó thao tác 5 mục (Danh sách gồm thêm/sửa/xóa Đoàn sinh, Điểm danh, Tu học, Khí mãnh, Văn thư) của đúng Đoàn mình THÌ thành công; KHI tác động sang Đoàn khác hoặc phạm vi cả đơn vị THÌ bị từ chối (HTTP 403 / 422).
- [x] KHI bất kỳ Huynh trưởng đang sinh hoạt nào tải ảnh/tệp lên mục `Tệp` THÌ được phép thực hiện.
- [x] KHI mở trên máy tính (`1024px`, `1280px`) và điện thoại (`390px`) THÌ thanh điều hướng hiển thị đúng bộ nút theo chức vụ có `Trang chủ`, không chồng chữ, không tràn khung ngang, chữ trong nút canh giữa (`độ lệch <= 3px`) và vùng bấm `>= 40px`.

## Ngoài phạm vi
- Tách vai trò Quản trị viên hệ thống độc lập hoàn toàn khỏi Thư ký (sẽ bàn và quyết định ở phiên bản sau).
- Phân quyền theo cấp trên (Ban Hướng dẫn Tỉnh/Huyện).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- PO xác nhận quy tắc **Gia trưởng / Liên Đoàn trưởng / Liên Đoàn phó chỉ xem (read-only)** thay vì cùng có quyền `isManager` như spec 002 ban đầu, và việc tạm giao quyền Quản trị viên cho **Thư ký**?
- Khi tách vai trò Quản trị viên riêng trong tương lai, có giữ Thư ký là mặc định quản trị cho đơn vị mới lập hay không?
- PO xác nhận cho phép **Đoàn trưởng / Đoàn phó được xóa hẳn Đoàn sinh** thuộc Đoàn mình phụ trách (có màn hình xác nhận bước 2)?
