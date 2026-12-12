# Actors (Tác nhân)

Những người và vai trò sử dụng hoặc chịu ảnh hưởng bởi ứng dụng. Mỗi quy trình trong
`processes/` ghi rõ các tác nhân tham gia. Thuật ngữ xem [glossary.md](glossary.md).

Ứng dụng dùng chung cho mọi đơn vị cơ sở, do dự án cộng đồng vận hành; các đơn vị không
thấy dữ liệu của nhau (ADR 0006). Bất kỳ Huynh trưởng nào, có hay không có chức vụ, cũng tạo được đơn vị của mình (PO). **Mọi Huynh trưởng đang sinh
hoạt của đơn vị đăng nhập được, kể cả không giữ chức vụ; Đoàn sinh, phụ huynh thì không** (PO,
06/12/2026). Cột "Là ai" lấy
từ Nội quy; cột "Cần gì từ ứng dụng" ghi theo các spec đã có.

**Ban Thường vụ** (Thường vụ) gồm Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ; bài hướng dẫn gọi gộp như vậy cho gọn (spec 010).

| Tác nhân | Tên trong mã (English) | Là ai | Cần gì từ ứng dụng |
|---|---|---|---|
| Gia trưởng | `UnitHead` | Đứng đầu Ban Huynh trưởng; thu nhận Huynh trưởng, Đoàn sinh (`NQ III.16.4.a`) | Danh sách Đoàn sinh: Thường vụ, chuyển Đoàn (spec 001). Người quản lý: duyệt Huynh trưởng vào, gán chức vụ, phụ trách Đoàn (spec 002); nhập danh sách Đoàn sinh từ Excel/Google Sheets (spec 003); đặt ngày sinh hoạt hằng tuần, ghi sĩ số gia đình, điểm danh mọi Đoàn (spec 007) |
| Liên Đoàn trưởng, Liên Đoàn phó | `HeadLeader`, `DeputyHeadLeader` | Điều hành sinh hoạt, lập kế hoạch tu học; báo cáo 6 tháng, cuối năm, cuối nhiệm kỳ (`NQ III.16.4.b–c`) | Danh sách Đoàn sinh: Thường vụ; Liên Đoàn trưởng chuyển Đoàn (spec 001). Người quản lý: duyệt Huynh trưởng vào, gán chức vụ, phụ trách Đoàn (spec 002); nhập danh sách Đoàn sinh từ Excel/Google Sheets (spec 003); đặt ngày sinh hoạt hằng tuần, ghi sĩ số gia đình, điểm danh mọi Đoàn (spec 007) |
| Thư ký | `Secretary` | Quản lý hồ sơ Gia đình, lập báo cáo (`NQ III.16.4.d`) | Danh sách Đoàn sinh: Thường vụ, chuyển Đoàn (spec 001). Người quản lý: duyệt Huynh trưởng vào, gán chức vụ, phụ trách Đoàn (spec 002); nhập danh sách Đoàn sinh từ Excel/Google Sheets (spec 003); đặt ngày sinh hoạt hằng tuần, ghi sĩ số gia đình, điểm danh mọi Đoàn (spec 007) |
| Thủ quỹ | `Treasurer` | Thu chi, sổ sách, tài sản; báo cáo tài chính hằng tháng (`NQ III.16.4.e`) | Danh sách Đoàn sinh: Thường vụ (spec 001). Người quản lý: duyệt Huynh trưởng vào, gán chức vụ, phụ trách Đoàn (spec 002); nhập danh sách Đoàn sinh từ Excel/Google Sheets (spec 003); đặt ngày sinh hoạt hằng tuần, ghi sĩ số gia đình, điểm danh mọi Đoàn (spec 007) |
| Đoàn trưởng, Đoàn phó | `TroopLeader`, `AssistantTroopLeader` | Lên chương trình và điều khiển sinh hoạt Đoàn hằng tuần (`NQ III.16.4.g`) | Sửa Đoàn sinh, tạo và đổi tên Đội/Chúng/Đàn trong Đoàn mình phụ trách (spec 001); ghi sĩ số gia đình, điểm danh Đoàn mình phụ trách (spec 007) |
| Huynh trưởng khác | `Leader` | Huynh trưởng không giữ chức vụ trên, kể cả Huynh trưởng Tập sự | Đăng nhập Google, vào đơn vị qua link đơn vị; tạo được đơn vị mới; xem danh sách Đoàn sinh (spec 001), danh sách Huynh trưởng (spec 002); ghi sĩ số gia đình khi trực, xem điểm danh (spec 007); tạo, sửa hoạt động và điểm danh hoạt động (spec 012) |
| Quản trị viên | `Admin` | Huynh trưởng (có hoặc không chức vụ) được giao quản lý ứng dụng của đơn vị, vd. Huynh trưởng trẻ; người tạo đơn vị là Quản trị viên đầu tiên (PO, 06/12/2026) | Người quản lý như Thường vụ (spec 002); nhập danh sách Đoàn sinh từ Excel/Google Sheets (spec 003); đặt ngày sinh hoạt hằng tuần, ghi sĩ số gia đình, điểm danh mọi Đoàn (spec 007) |
| Đoàn sinh | `Member` | 6–50 tuổi, thuộc một ngành, một Đoàn, có thể thuộc một Đội/Chúng/Đàn (`NQ III.15.4.a`, `NQ III.15.4.e`) | Không đăng nhập; là dữ liệu do Huynh trưởng quản lý (spec 001) |
| Phụ huynh | `Guardian` | Cha mẹ / người đỡ đầu của Đoàn sinh dưới 18 tuổi (`NQ IV.20.1`) | Không đăng nhập |
| Người vận hành (dự án cộng đồng) | `Operator` | Người triển khai, vận hành ứng dụng cho mọi đơn vị (PO, 06/12/2026) | Vận hành, hỗ trợ; không tạo đơn vị thay Huynh trưởng, không có tài khoản trong đơn vị nào (ADR 0006, spec 002) |
| Phân ban GĐPT cấp Tỉnh / Huyện | `ProvincialBoard`, `DistrictBoard` | Cấp trên; nhận báo cáo, hồ sơ của đơn vị (`NQ III.16.4.b`, `NQ VI.34.1`) | Không đăng nhập; có cần file xuất không: chưa xác định |
