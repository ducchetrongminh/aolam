# Weekly attendance (Ghi nhận sĩ số tuần)

Cách một đơn vị cơ sở biết mỗi tuần cả gia đình và mỗi Đoàn có bao nhiêu người đến sinh hoạt,
và ai vắng.
Thuật ngữ xem [glossary.md](../glossary.md), tác nhân xem [actors.md](../actors.md). Phần "Trong
ứng dụng" là đề xuất của spec 007 (Approved).

## Tác nhân
Huynh trưởng trực, Đoàn trưởng, Đoàn phó, Huynh trưởng được giao tạm phụ trách Đoàn, Thường
vụ, Quản trị viên, Đoàn sinh, Phụ huynh.

## Ngoài đời (theo Nội quy)
1. **Sinh hoạt.** Gia đình Phật tử sinh hoạt, tu học thường lệ vào Chủ nhật, ngày lễ, Sóc Vọng,
   vía Phật, vía Bồ tát, kỷ niệm Chu niên (`NQ III.17.4.b`).
2. **Đoàn trưởng, Đoàn phó** lên chương trình sinh hoạt hằng tuần và trực tiếp điều khiển sinh
   hoạt Đoàn (`NQ III.16.4.g`).
3. **Vắng.** Đoàn sinh sinh hoạt không liên tục, nghỉ không có lý do được Đoàn trưởng nhắc nhở,
   phê bình và liên hệ phụ huynh (`NQ VIII.43.1.a`).
4. **Phát nguyện.** Sau 3 tháng sinh hoạt, tu học liên tục, có tiến bộ (`NQ IV.20.3`).

Nội quy không quy định cách ghi sĩ số, mẫu sổ hay việc báo sĩ số lên cấp trên.

## Trong ứng dụng (spec 007)
1. Người quản lý đặt ngày sinh hoạt hằng tuần của đơn vị (mặc định Chủ nhật; có gia đình sinh
   hoạt Thứ Bảy). Mỗi tuần một buổi, vào ngày đó.
2. **Sĩ số gia đình.** Sau buổi sinh hoạt, Huynh trưởng trực ghi cho mỗi Đoàn: sĩ số Đoàn sinh,
   Đoàn sinh cũ, Đoàn sinh mới và Huynh trưởng hiện diện; cộng dòng Ban Thường vụ (sĩ số, hiện
   diện). Ứng dụng cộng ra hiện diện từng Đoàn và toàn gia đình.
3. **Điểm danh Đoàn.** Huynh trưởng phụ trách Đoàn (hoặc Ban Thường vụ, Quản trị viên) đánh dấu từng Đoàn sinh
   và Huynh trưởng phụ trách Đoàn Có mặt / Vắng có phép / Vắng
   không phép. Đoàn đã điểm danh thì số hiện diện ở sĩ số gia đình điền sẵn từ đó. Cả hai không bắt buộc: Đoàn không điểm danh thì
   Huynh trưởng trực tự điền con số.
4. Tuần đơn vị nghỉ thì không ghi.
5. Mọi Huynh trưởng xem sĩ số, điểm danh của mọi Đoàn và 12 tuần gần nhất trên hồ sơ Đoàn sinh.
   Đoàn trưởng dùng đó để nhắc nhở, liên hệ phụ huynh (ngoài ứng dụng).
