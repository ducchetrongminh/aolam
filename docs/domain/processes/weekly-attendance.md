# Weekly attendance (Ghi nhận sĩ số tuần)

Cách một đơn vị cơ sở biết mỗi tuần mỗi Đoàn có bao nhiêu Đoàn sinh đến sinh hoạt, và ai vắng.
Thuật ngữ xem [glossary.md](../glossary.md), tác nhân xem [actors.md](../actors.md). Phần "Trong
ứng dụng" là đề xuất của spec 007 (Draft), chưa được PO phê duyệt.

## Tác nhân
Đoàn trưởng, Đoàn phó, Huynh trưởng được giao tạm phụ trách Đoàn, Thường vụ, Quản trị viên,
Đoàn sinh, Phụ huynh.

## Ngoài đời (theo Nội quy)
1. **Sinh hoạt.** Gia đình Phật tử sinh hoạt, tu học thường lệ vào Chủ nhật, ngày lễ, Sóc Vọng,
   vía Phật, vía Bồ tát, kỷ niệm Chu niên (`NQ III.17.4.b`).
2. **Đoàn trưởng, Đoàn phó** lên chương trình sinh hoạt hằng tuần và trực tiếp điều khiển sinh
   hoạt Đoàn (`NQ III.16.4.g`).
3. **Vắng.** Đoàn sinh sinh hoạt không liên tục, nghỉ không có lý do được Đoàn trưởng nhắc nhở,
   phê bình và liên hệ phụ huynh (`NQ VIII.43.1.a`).
4. **Phát nguyện.** Sau 3 tháng sinh hoạt, tu học liên tục, có tiến bộ (`NQ IV.20.3`).

Nội quy không quy định cách ghi sĩ số, mẫu sổ hay việc báo sĩ số lên cấp trên.

## Trong ứng dụng (spec 007, Draft)
1. Sau buổi sinh hoạt, Huynh trưởng phụ trách Đoàn (hoặc người quản lý) mở "Sĩ số tuần", chọn
   Đoàn, đánh dấu từng Đoàn sinh Có mặt / Vắng có phép / Vắng không phép, hoặc đánh dấu Đoàn nghỉ
   tuần này. Mỗi Đoàn một bản ghi mỗi tuần, ngày mặc định Chủ nhật.
2. Ứng dụng tính sĩ số "Có mặt X/Y" cho Đoàn và cộng cho đơn vị.
3. Mọi Huynh trưởng xem sĩ số tuần của mọi Đoàn, lịch sử của từng Đoàn, và các tuần gần đây trên
   hồ sơ Đoàn sinh. Đoàn trưởng dùng đó để nhắc nhở, liên hệ phụ huynh (ngoài ứng dụng).
