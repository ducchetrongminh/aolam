# Actors (Tác nhân)

Những người và vai trò sử dụng hoặc chịu ảnh hưởng bởi ứng dụng. Mỗi quy trình trong
`processes/` ghi rõ các tác nhân tham gia. Thuật ngữ xem [glossary.md](glossary.md).

Ứng dụng dùng chung cho mọi đơn vị cơ sở, do dự án cộng đồng vận hành; các đơn vị không
thấy dữ liệu của nhau (ADR 0006, đề xuất). Ban Huynh trưởng tự tạo đơn vị của mình (PO). **Chỉ Ban Huynh trưởng đăng nhập** (PO, 06/12/2026); Huynh trưởng không giữ chức vụ có đăng
nhập không đang chờ PO xác nhận (spec 001, câu hỏi 3). Cột "Là ai" lấy
từ Nội quy; cột "Cần gì từ ứng dụng" ghi theo các spec đã có.

| Tác nhân | Tên trong mã (English) | Là ai | Cần gì từ ứng dụng |
|---|---|---|---|
| Gia trưởng | `UnitHead` | Đứng đầu Ban Huynh trưởng; thu nhận Huynh trưởng, Đoàn sinh (`NQ III.16.4.a`) | Chưa xác định |
| Liên Đoàn trưởng, Liên Đoàn phó | `HeadLeader`, `DeputyHeadLeader` | Điều hành sinh hoạt, lập kế hoạch tu học; báo cáo 6 tháng, cuối năm, cuối nhiệm kỳ (`NQ III.16.4.b–c`) | Chưa xác định |
| Thư ký | `Secretary` | Quản lý hồ sơ Gia đình, lập báo cáo (`NQ III.16.4.d`) | Chưa xác định |
| Thủ quỹ | `Treasurer` | Thu chi, sổ sách, tài sản; báo cáo tài chính hằng tháng (`NQ III.16.4.e`) | Chưa xác định |
| Đoàn trưởng, Đoàn phó | `TroopLeader`, `AssistantTroopLeader` | Lên chương trình và điều khiển sinh hoạt Đoàn hằng tuần (`NQ III.16.4.g`) | Chưa xác định |
| Huynh trưởng khác | `Leader` | Huynh trưởng không giữ chức vụ trên, kể cả Huynh trưởng Tập sự | Chưa xác định |
| Đoàn sinh | `Member` | 6–50 tuổi, thuộc một ngành, một Đoàn, có thể thuộc một Đội/Chúng/Đàn (`NQ III.15.4.a`, `NQ III.15.4.e`) | Không đăng nhập; là dữ liệu do Ban Huynh trưởng quản lý |
| Phụ huynh | `Guardian` | Cha mẹ / người đỡ đầu của Đoàn sinh dưới 18 tuổi (`NQ IV.20.1`) | Không đăng nhập |
| Người vận hành (dự án cộng đồng) | `Operator` | Người triển khai, vận hành ứng dụng cho mọi đơn vị (PO, 06/12/2026) | Vận hành, hỗ trợ; không tạo đơn vị thay Ban Huynh trưởng (ADR 0006) |
| Phân ban GĐPT cấp Tỉnh / Huyện | `ProvincialBoard`, `DistrictBoard` | Cấp trên; nhận báo cáo, hồ sơ của đơn vị (`NQ III.16.4.b`, `NQ VI.34.1`) | Không đăng nhập; có cần file xuất không: chưa xác định |
