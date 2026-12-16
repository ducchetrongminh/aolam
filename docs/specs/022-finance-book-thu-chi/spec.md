# Spec 022: Unit finance book and event ledgers (Thu chi đơn vị và sổ sự kiện)

Trạng thái: Draft
Phê duyệt: Chờ PO / Engineering Owner duyệt PR (đã cài đặt và kiểm thử trên local)
Liên quan: spec 019 (phân cấp 7 chức vụ — quyền Thủ quỹ); ADR 0006 (cô lập theo đơn vị); `docs/constitution.md` IV, VI, IX.

## Tại sao
Mỗi đơn vị GĐPT đều có một quỹ hoạt động chung cần theo dõi minh bạch khoản thu, khoản chi và số tiền hiện còn. Ngoài quỹ thường xuyên, khi tổ chức các sự kiện lớn như **Trại hè**, **Lễ Phật đản**, **Vu Lan**, **Trại Huấn luyện**, Thủ quỹ cần mở thêm **trang sổ thu chi riêng cho từng sự kiện** để tách bạch tổng thu/tổng chi sự kiện đó mà không lẫn vào quỹ chung. Đồng thời, mọi Huynh trưởng trong đơn vị đều nên xem được sổ thu chi để đảm bảo minh bạch tài chính.

## Cái gì
- Đường dẫn chính: `/don-vi/:unit/thu-chi`.
- **1 trang quỹ mặc định (`Quỹ hiện còn`)**: tự động khởi tạo cho mỗi đơn vị khi mở lần đầu, theo dõi số dư đầu kỳ, tổng thu, tổng chi và **số tiền hiện còn** (`Số dư đầu kỳ + Tổng thu − Tổng chi`).
- **Mở thêm nhiều trang sổ thu chi sự kiện**: Thủ quỹ có thể bấm **`+ Mở trang sự kiện`** để lập sổ riêng (vd. `Trại hè 2026`, `Lễ Phật đản`, ...) có tên, số dư đầu kỳ (mặc định `0 đ`) và ghi chú riêng; chuyển qua lại bằng các tab tròn ở đầu trang.
- **4 thẻ tổng hợp** trên mỗi sổ: `Số dư đầu kỳ`, `Tổng thu` (màu xanh `+`), `Tổng chi` (màu đỏ `−`), `Hiện còn` (hoặc `Còn lại / Chênh lệch` với sổ sự kiện).
- **Bảng ngang ghi nhận khoản thu / chi**: STT, Ngày, Loại (`Thu` / `Chi`), Nội dung & ghi chú, Hạng mục (`Đoàn phí`, `Cúng dường / Tài trợ`, `Sinh hoạt`, `Trại / Lễ`, `Mua khí mãnh`, `Khác`), Người nộp / nhận, Số tiền (định dạng VND), Thao tác (`Sửa` / `Xóa`).
- Hỗ trợ tìm kiếm theo nội dung / người nộp-nhận / ghi chú và lọc theo loại (`Tất cả`, `Chỉ khoản Thu`, `Chỉ khoản Chi`).
- **Quyền**:
  - **Tất cả 7 chức vụ** (mọi Huynh trưởng đang sinh hoạt của đơn vị) đều **xem được** toàn bộ các sổ và khoản thu chi.
  - **Chỉ Thủ quỹ (`treasurer`)** được phép thêm/sửa/xóa khoản thu chi, sửa số dư đầu kỳ/ghi chú, mở hoặc xóa trang sổ sự kiện. Các chức vụ khác (kể cả Thư ký, Gia trưởng, Liên Đoàn trưởng, Đoàn trưởng) chỉ xem, mọi request ghi đều trả về HTTP 403.

## User stories
- Là **Thủ quỹ**, tôi muốn theo dõi quỹ hiện còn của đơn vị và mở thêm các trang thu chi riêng cho từng sự kiện (`Trại hè`, `Phật đản`, ...) để tổng kết nhanh sau mỗi đợt hoạt động.
- Là **Gia trưởng / Liên Đoàn trưởng / Thư ký / Đoàn trưởng**, tôi muốn xem toàn bộ sổ thu chi của đơn vị và các sự kiện bất cứ lúc nào để minh bạch tài chính mà không thể sửa nhầm số liệu của Thủ quỹ.

## Tiêu chí chấp nhận
- [x] KHI bất kỳ Huynh trưởng nào mở `/don-vi/:unit/thu-chi` lần đầu THÌ hệ thống tự đảm bảo có sổ chính `Quỹ hiện còn` và hiển thị 4 thẻ tổng hợp chính xác (`Hiện còn = Số dư đầu kỳ + Tổng thu − Tổng chi`).
- [x] KHI Thủ quỹ thêm/sửa/xóa khoản `Thu` hoặc `Chi` THÌ tổng thu, tổng chi và hiện còn cập nhật đúng ngay lập tức.
- [x] KHI Thủ quỹ mở trang sự kiện mới (vd. `Trại hè`) THÌ tạo được sổ độc lập, có tab riêng và số liệu tính riêng không cộng dồn nhầm vào `Quỹ hiện còn`.
- [x] KHI Thủ quỹ, Thư ký, Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó hoặc Đoàn trưởng mở `/thu-chi` THÌ đều xem được sổ; KHI bất kỳ ai không phải Thủ quỹ gửi POST thêm/sửa/xóa khoản thu chi hoặc mở trang sự kiện THÌ bị từ chối (HTTP 403).
- [x] KHI Huynh trưởng của đơn vị A truy cập ID sổ/mục của đơn vị B THÌ hệ thống cô lập hoàn toàn bằng RLS (HTTP 404 / không rò rỉ dữ liệu).

## Ngoài phạm vi
- Kết chuyển tự động số dư cuối của sổ sự kiện sang sổ `Quỹ hiện còn` (Thủ quỹ tự ghi 1 bút toán thu/chi tổng kết nếu muốn kết chuyển).
- Đính kèm ảnh hóa đơn trực tiếp vào từng dòng thu chi (có thể lưu ảnh chứng từ trong mục `Tệp`).
- Xuất báo cáo tài chính PDF/Excel riêng (có thể bổ sung vào spec 006 sau).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
- Khi một sự kiện kết thúc có dư hoặc thiếu quỹ, PO muốn Thủ quỹ tự ghi 1 dòng kết chuyển thủ công vào `Quỹ hiện còn`, hay cần nút "Kết chuyển số dư sang Quỹ hiện còn"?
- Có cần bổ sung sổ `Thu chi` vào file Excel xuất dữ liệu đơn vị (spec 006) không?
