# Actors (Tác nhân)

Những người và vai trò sử dụng hoặc chịu ảnh hưởng bởi ứng dụng. Mỗi quy trình trong
`processes/` ghi rõ các tác nhân tham gia. Thuật ngữ xem [glossary.md](glossary.md).

Ứng dụng phục vụ **một đơn vị cơ sở** (ADR 0006). Cột "Là ai" lấy từ Nội quy; cột "Cần gì
từ ứng dụng" để trống cho đến khi PO xác nhận ai sẽ dùng ứng dụng và để làm gì.

| Tác nhân | Tên trong mã (English) | Là ai | Cần gì từ ứng dụng |
|---|---|---|---|
| Gia trưởng | `UnitHead` | Đứng đầu Ban Huynh trưởng; thu nhận Huynh trưởng, Đoàn sinh (`NQ III.16.4.a`) | Chưa xác định |
| Liên Đoàn trưởng, Liên Đoàn phó | `HeadLeader`, `DeputyHeadLeader` | Điều hành sinh hoạt, lập kế hoạch tu học; báo cáo 6 tháng, cuối năm, cuối nhiệm kỳ (`NQ III.16.4.b–c`) | Chưa xác định |
| Thư ký | `Secretary` | Quản lý hồ sơ Gia đình, lập báo cáo (`NQ III.16.4.d`) | Chưa xác định |
| Thủ quỹ | `Treasurer` | Thu chi, sổ sách, tài sản; báo cáo tài chính hằng tháng (`NQ III.16.4.e`) | Chưa xác định |
| Đoàn trưởng, Đoàn phó | `TroopLeader`, `AssistantTroopLeader` | Lên chương trình và điều khiển sinh hoạt Đoàn hằng tuần (`NQ III.16.4.g`) | Chưa xác định |
| Huynh trưởng khác | `Leader` | Huynh trưởng không giữ chức vụ trên, kể cả Huynh trưởng Tập sự | Chưa xác định |
| Đoàn sinh | `Member` | 6–50 tuổi, thuộc một ngành, một Đoàn, một Đội/Chúng/Đàn (`NQ III.15.4.e`) | Chưa xác định |
| Phụ huynh | `Guardian` | Cha mẹ / người đỡ đầu của Đoàn sinh dưới 18 tuổi (`NQ IV.20.1`) | Chưa xác định |
| Phân ban GĐPT cấp Tỉnh / Huyện | `ProvincialBoard`, `DistrictBoard` | Cấp trên, nhận báo cáo và hồ sơ của đơn vị; **không** dùng ứng dụng (ADR 0006) | Nhận báo cáo, hồ sơ xuất ra từ ứng dụng (chưa xác định) |
