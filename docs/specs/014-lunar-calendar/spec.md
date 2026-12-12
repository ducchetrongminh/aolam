# Spec 014: Lunar calendar (Lịch âm)

Trạng thái: Approved
Phê duyệt: khi PO merge PR của spec này (PO trả lời câu hỏi mở 12/12/2026; câu 3 và 4 còn hai mặc định ghi ở cuối, PO đổi khi duyệt PR)
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/95; spec 012 (hoạt động; chỉ lưu
ngày dương, lịch âm tách khỏi spec đó theo quyết định PO); issue https://github.com/ducchetrongminh/aolam/issues/96
(ngày lễ GĐPT, dựa trên spec này); `NQ III.17.4.b` (sinh hoạt vào ngày lễ, Sóc Vọng, vía Phật, vía
Bồ tát, Chu niên); ADR 0023 (cách tính lịch âm và năm Phật lịch).
Ghi chú: tên tính năng trong mã (English) là `lunar`; trên giao diện gọi là "lịch âm".

## Tại sao
GĐPT sinh hoạt và tổ chức lễ theo âm lịch: Sóc (mùng 1), Vọng (rằm), vía Phật, vía Bồ tát, Phật đản…
(`NQ III.17.4.b`). Huynh trưởng phải tự tra đổi âm ↔ dương bằng nơi khác, dễ nhầm. Lịch âm Việt Nam
tính theo múi giờ UTC+7 nên khác lịch Trung Quốc ở một số năm; tra nguồn nước ngoài có thể ra ngày sai.
Cần một nơi trong ứng dụng cho ra ngày âm đúng theo lịch Việt Nam. Spec này là nền cho issue ngày lễ
GĐPT (#96).

## Cái gì
Ứng dụng biết lịch âm Việt Nam. Huynh trưởng đổi ngày âm ↔ dương, thấy ngày âm cạnh ngày dương, và
biết ngày dương của một ngày âm cố định qua các năm.

### Đổi ngày
- **Dương → âm**: nhập ngày dương `dd/mm/yyyy`, ra ngày âm: ngày, tháng, năm âm; tháng nhuận ghi rõ
  "nhuận"; kèm năm Phật lịch (vd. "PL 2570"). Không hiện can chi (PO, 12/12/2026: nếu hiện tên năm thì
  hiện Phật lịch thay can chi).
- **Âm → dương**: nhập ngày, tháng âm, năm âm, chọn "tháng nhuận" nếu cần, ra ngày dương. Ngày âm
  không tồn tại (vd. ngày 30 của tháng thiếu, tháng nhuận không có năm đó) thì báo lỗi, không đoán.
- Tính theo lịch âm Việt Nam, múi giờ UTC+7, ngày tính theo giờ Việt Nam.

### Hiện ngày âm
- Ngày dương kèm ngày âm dạng "15/4 âm" (mùng 1 hiện "1/4 âm"; tháng nhuận ghi "nhuận"). Hiện ở: trang
  lịch âm riêng; cạnh ngày của hoạt động (spec 012); cạnh ngày sinh hoạt hằng tuần (spec 007). Nơi khác
  (ngày sinh Đoàn sinh…) làm sau (PO, 12/12/2026).
- Ngày Sóc (mùng 1 âm) và Vọng (15 âm) được đánh dấu để thấy ngay.

### Ngày âm lặp lại hằng năm
- Cho một ngày âm (ngày, tháng, có thể thuộc tháng nhuận hay không), ứng dụng cho ra ngày dương tương
  ứng của từng năm, vd. "Rằm tháng Tư âm" các năm 2026–2030.
- Cung cấp hàm này cho các spec khác (ngày lễ GĐPT, #96); spec này không tự tạo ngày lễ.
- Danh sách Sóc Vọng của một năm dương hoặc một tháng dương: mỗi dòng ngày dương, ngày âm, "Sóc" hoặc
  "Vọng".

### Quyền
Mọi Huynh trưởng của đơn vị (kể cả Tập sự) dùng được. Không có dữ liệu riêng của đơn vị, không lưu
gì theo đơn vị (lịch âm giống nhau mọi nơi), nên không có vấn đề cách ly dữ liệu giữa các đơn vị
(ADR 0006). Đoàn sinh, phụ huynh không đăng nhập.

## User stories
- Là Huynh trưởng, tôi muốn nhập ngày dương để biết ngày âm, để biết hôm đó có phải Sóc, Vọng hay vía.
- Là Huynh trưởng, tôi muốn nhập ngày âm để biết ngày dương, để đặt lịch sinh hoạt, lễ.
- Là Thường vụ, tôi muốn xem danh sách Sóc Vọng cả năm, để lập kế hoạch sinh hoạt.
- Là Huynh trưởng, tôi muốn biết "rằm tháng Tư" năm sau rơi vào ngày dương nào, để chuẩn bị Phật đản.
- Là Huynh trưởng, tôi muốn ngày âm hiện cạnh ngày dương, để khỏi tự tra.

## Tiêu chí chấp nhận
Mỗi tiêu chí phải kiểm thử được. Ngày chuẩn để kiểm thử lấy từ bảng lịch âm Việt Nam đã công bố
(chọn ở ADR); ca bắt buộc có: năm có tháng nhuận, năm Việt Nam khác Trung Quốc, ngày 29 và 30 âm, giao
thừa, ranh giới 0 giờ UTC+7.

Đổi ngày
- [ ] KHI Huynh trưởng mở trang lịch âm THÌ thấy hai ô đổi: dương → âm, âm → dương.
- [ ] KHI nhập ngày dương hợp lệ trong khoảng hỗ trợ THÌ ra đúng ngày, tháng, năm âm, "nhuận" nếu có,
  năm Phật lịch; khớp bảng chuẩn.
- [ ] KHI nhập ngày âm hợp lệ THÌ ra đúng ngày dương; tháng nhuận chọn được chỉ khi năm đó có tháng
  nhuận đúng tháng đó.
- [ ] KHI nhập ngày âm không tồn tại (ngày 30 của tháng thiếu; tháng nhuận không có) THÌ không ra kết
  quả, báo ô nào sai, dữ liệu đã nhập còn.
- [ ] KHI nhập ngày dương sai định dạng, không có thật (31/02), hoặc ngoài khoảng năm hỗ trợ THÌ báo lỗi
  nói rõ khoảng hỗ trợ; không ra kết quả sai.
- [ ] KHI đổi dương → âm rồi âm → dương cho mọi ngày trong khoảng hỗ trợ THÌ về đúng ngày ban đầu.
- [ ] KHI ngày rơi vào năm Việt Nam khác Trung Quốc THÌ kết quả theo lịch Việt Nam (UTC+7).

Hiện ngày âm và Sóc Vọng
- [ ] KHI ngày dương hiện ở trang lịch âm, trang hoạt động (spec 012) hoặc buổi sinh hoạt hằng tuần
  (spec 007) THÌ kèm ngày âm đúng, dạng ngắn "d/m âm".
- [ ] KHI ngày thuộc năm Phật lịch N (đổi năm vào Phật đản, rằm tháng Tư âm) THÌ hiện "PL N"; ngày
  trước rằm tháng Tư âm hiện năm dương cộng 543, từ ngày đó hiện năm dương cộng 544.
- [ ] KHI ngày là mùng 1 âm THÌ đánh dấu "Sóc"; là 15 âm THÌ đánh dấu "Vọng"; ngày khác không đánh dấu.
- [ ] KHI xem danh sách Sóc Vọng của một năm dương THÌ ra đủ mọi mùng 1 và 15 âm rơi trong năm đó, theo
  thứ tự ngày dương, mỗi dòng có ngày dương, thứ, ngày âm, Sóc hoặc Vọng; tháng nhuận có đủ Sóc Vọng.

Lặp lại hằng năm
- [ ] KHI chọn một ngày âm (tháng thường) và một khoảng năm THÌ ra ngày dương từng năm, đúng bảng chuẩn.
- [ ] KHI ngày âm là 30 mà năm nào tháng đó chỉ có 29 ngày THÌ năm đó được ghi rõ "không có ngày này",
  không tự đổi sang 29 (mặc định, xem Câu hỏi mở 3).
- [ ] KHI chọn tháng nhuận THÌ chỉ ra các năm thật sự có tháng nhuận đó.

Giao diện
- [ ] Mọi chữ trên giao diện bằng tiếng Việt; dùng được trên điện thoại (360px) và máy tính (tới
  1920px), không cuộn ngang; mọi nút, liên kết bấm được có vùng bấm ít nhất 44×44px.
- [ ] Không lưu, không ghi log dữ liệu cá nhân (trang không dùng dữ liệu người).

## Ngoài phạm vi
- **Danh sách ngày lễ GĐPT** (Phật đản, vía, Vu lan, Chu niên…) và nhắc lễ: spec riêng, issue #96. Spec này
  chỉ cung cấp phép tính âm ↔ dương.
- Tạo hoạt động tự động, hoạt động lặp lại, nhắc trước ngày lễ, lịch tháng đầy đủ, đồng bộ Google
  Calendar (spec 012 chỉ lưu ngày dương; không đổi).
- Giờ âm, giờ hoàng đạo, tiết khí, xem ngày tốt xấu, tử vi.
- Lịch âm Trung Quốc hoặc quốc gia khác; múi giờ khác UTC+7.
- Can chi, tên năm âm (PO, 12/12/2026).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
PO trả lời ngày 12/12/2026:
1. Khoảng năm hỗ trợ: **1900–2100**.
2. Ngày âm hiện ở trang riêng, hoạt động (spec 012), buổi sinh hoạt hằng tuần (spec 007).
3. **Chưa chốt, mặc định.** Tháng âm chỉ có 29 hoặc 30 ngày. "Ngày 30 tháng Tư âm" chỉ có ở năm tháng
   đó đủ 30 ngày. Mặc định: năm tháng đó thiếu thì năm đó **không có ngày này** (báo rõ, không tự dời
   sang 29). PO đổi khi duyệt PR nếu muốn dời.
4. Không hiện can chi. Chỗ hiện tên năm (kết quả đổi ngày) hiện năm Phật lịch thay can chi; không thêm chỗ hiện Phật lịch nào khác.
5. Cách tính: ADR 0023 đề xuất thuật toán thiên văn tính trong mã, đối chiếu bảng; PO chấp nhận ADR
   trước khi `/build`.
6. **Chưa chốt, mặc định.** Năm Phật lịch đổi vào ngày nào? Mặc định: vào Phật đản (rằm tháng Tư
   âm), năm PL = năm dương + 544 từ ngày đó, + 543 trước ngày đó (vd. 2025: trước Phật đản PL 2568,
   từ Phật đản PL 2569). PO đổi khi duyệt PR nếu hội đoàn dùng cách khác (vd. đổi theo Tết).
