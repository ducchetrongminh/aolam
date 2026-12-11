# Spec 009: Export a person's record (Xuất hồ sơ một người)

Trạng thái: Draft
Phê duyệt: khi PO merge PR này
Liên quan: issue https://github.com/ducchetrongminh/aolam/issues/12 (xuất dữ liệu cho chủ thể dữ liệu); issue https://github.com/ducchetrongminh/aolam/issues/48 (xuất để in đoàn phả); spec 001 (danh sách Đoàn sinh); spec 002 (Huynh trưởng); spec 006 (xuất toàn bộ dữ liệu đơn vị, Excel); ADR 0006 (cách ly dữ liệu giữa các đơn vị); ADR 0015 (mã số nguyên)

## Tại sao
Hai nhu cầu, cùng một việc: lấy hồ sơ của **một người** ra tệp.
- **Quyền của chủ thể dữ liệu** (issue #12): Huynh trưởng, Đoàn sinh người lớn, hoặc phụ huynh thay cho trẻ em có quyền nhận dữ liệu của mình. Hiện đơn vị phải chép tay từ màn hình.
- **Đoàn phả** (issue #48): đơn vị in hồ sơ từng Đoàn sinh, Huynh trưởng để lưu trữ.

Spec 006 chỉ xuất cả đơn vị ra Excel, không dùng để đưa cho một người.

## Cái gì
Người quản lý (Thường vụ, Quản trị viên) tải **hồ sơ một Đoàn sinh hoặc một Huynh trưởng** của đơn vị đang mở, dưới dạng **PDF** hoặc **Word (.docx)**; chọn định dạng khi tải.
- Nút "Xuất hồ sơ" trên trang chi tiết của người đó, chọn "PDF" hoặc "Word".
- **Chỉ dữ liệu của đúng một người**, của đúng đơn vị đang mở (ADR 0006). Không có thông tin của người khác, không có dữ liệu của đơn vị khác.
- Nội dung là mọi dữ liệu ứng dụng đang lưu về người đó, trình bày như trên màn hình, tiếng Việt, ngày dd/mm/yyyy:
  - **Đoàn sinh**: họ tên, pháp danh, ngày sinh, giới tính, tình trạng, ngày vào GĐPT, ngày Quy y, Đoàn, Đội/Chúng/Đàn, vai trò trong Đội, quá trình tu học (bậc hiện tại, ngày lên và ngày thi từng bậc, trại đã dự: năm, đạt hay chưa), tên và số điện thoại phụ huynh, ngày thêm vào ứng dụng.
  - **Huynh trưởng**: họ tên, pháp danh, tình trạng, email đăng nhập, Quản trị viên (Có/Không), chức vụ, phụ trách Đoàn, ngày thêm vào ứng dụng.
  - **Điểm danh**: số buổi sinh hoạt có mặt, vắng, có phép trong năm hiện tại (spec 007) — PO xác nhận có đưa vào không (xem câu hỏi mở).
- Đầu trang ghi: tên đơn vị, "Hồ sơ cá nhân", ngày xuất. Không ghi tên người xuất.
- Tên tệp: `<họ tên không dấu>-<ngày xuất>.pdf` hoặc `.docx`.
- Cả hai định dạng chứa **cùng nội dung**; PDF để in và gửi, Word để người nhận chỉnh sửa trước khi in đoàn phả (PO).
- Trước khi tải, nhắc: tệp chứa dữ liệu cá nhân; chỉ đưa cho chính người đó hoặc phụ huynh (với trẻ em); không gửi lên nhóm chung.
- Dùng được trên điện thoại và máy tính.

## User stories
- Là người quản lý, tôi muốn xuất hồ sơ một Huynh trưởng hoặc Đoàn sinh ra PDF để gửi cho chính người đó hoặc phụ huynh khi họ yêu cầu.
- Là Thư ký, tôi muốn xuất hồ sơ từng Đoàn sinh ra Word hoặc PDF để in vào đoàn phả mà không phải gõ lại.

## Tiêu chí chấp nhận
- [ ] KHI người quản lý mở một Đoàn sinh VÀ chọn "Xuất hồ sơ" → "PDF" THÌ nhận một tệp .pdf mở được, có đủ các mục của Đoàn sinh nêu trên.
- [ ] KHI chọn "Word" THÌ nhận một tệp .docx mở được bằng Word và Google Docs, cùng nội dung với bản PDF.
- [ ] KHI xuất hồ sơ Huynh trưởng THÌ tệp có các mục của Huynh trưởng, không có mục tu học Đoàn sinh.
- [ ] KHI xuất hồ sơ người A THÌ tệp không chứa tên, số điện thoại hay dữ liệu của người khác (kể cả cùng Đội, cùng gia đình).
- [ ] KHI người quản lý đơn vị A gọi trực tiếp xuất hồ sơ của người thuộc đơn vị B THÌ bị từ chối như không tồn tại (ADR 0006).
- [ ] KHI Huynh trưởng không phải Thường vụ hay Quản trị viên THÌ không thấy nút xuất và gọi trực tiếp bị từ chối.
- [ ] KHI Đoàn sinh đã nghỉ hoặc Huynh trưởng ngừng sinh hoạt THÌ vẫn xuất được.
- [ ] KHI trường không có giá trị THÌ ghi "Chưa có", không bỏ trống làm lệch bố cục.
- [ ] KHI tên có dấu tiếng Việt, dài, hoặc có ký tự đặc biệt THÌ nội dung hiển thị đúng dấu trong cả PDF và Word; tên tệp không dấu, không ký tự cấm.
- [ ] Trước khi tải có lời nhắc về dữ liệu cá nhân.
- [ ] Màn hình xuất dùng được trên điện thoại và máy tính.

## Ngoài phạm vi
- Xuất nhiều người một lần, in danh bộ, báo cáo theo Nội quy (nằm ở spec xuất cả đơn vị, 006).
- Ảnh chân dung (ứng dụng chưa lưu).
- Mẫu đoàn phả theo Nội quy: bố cục là hồ sơ đơn giản, chưa theo mẫu chính thức.
- Xử lý yêu cầu xóa dữ liệu, đăng xuất khỏi mọi thiết bị: tách spec riêng (PO, 11/12/2026).
- Chủ thể dữ liệu tự tải: họ không đăng nhập; người quản lý tải và gửi.
- Lịch sử thay đổi (ứng dụng không lưu).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. Hồ sơ Đoàn sinh có kèm tóm tắt điểm danh (spec 007) không?
2. Có cần mẫu đoàn phả chính thức (logo, khung, chữ ký) không, hay hồ sơ đơn giản là đủ trước mắt?
3. Có ghi lại việc đã xuất hồ sơ (ai xuất, khi nào) làm bằng chứng đáp ứng yêu cầu của chủ thể dữ liệu không? Ứng dụng hiện không lưu lịch sử.
4. `docs/legal/processing-impact-assessment.md` (issue #12 nhắc, mục 8) không có trong repo; sau khi tính năng ra mắt cần cập nhật hồ sơ đó ở đâu?
