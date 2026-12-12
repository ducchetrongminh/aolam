# Spec 017 T13: draft wording for the PO (not yet in `/dieu-khoan`)

Extends spec 016 T7. **Not applied to `src/terms-content.ts`**: a change to the terms bumps their version and
asks every unit to accept again, so the PO decides when. Gate for real data.

## 1. Change to the data terms (`/dieu-khoan`), proposed

Add to "Ai nhận dữ liệu" (recipients):

> **Nhà cung cấp trợ lý AI do Huynh trưởng chọn.** Một Huynh trưởng đang sinh hoạt của đơn vị có thể kết nối
> trợ lý AI của mình (Claude, ChatGPT, Gemini…) với Áo Lam. Người đó tự chọn nhóm việc cho AI: xem hoặc xem
> và ghi danh sách Đoàn sinh, Huynh trưởng, điểm danh, hoạt động, khí mãnh, thư mục và tệp Drive. Dữ liệu AI
> đọc (họ tên, ngày sinh, bậc, điểm danh, hoạt động…) được gửi đến công ty cung cấp AI đó, có thể ở ngoài
> Việt Nam. Số điện thoại, địa chỉ, nơi sinh, tên cha mẹ và tên người giám hộ chỉ được ghi vào Áo Lam,
> không được gửi cho AI. AI không xóa, không đổi chức vụ, không duyệt người vào, không xuất dữ liệu; mọi việc
> ghi đều có bản xem trước và cần Huynh trưởng xác nhận. Mỗi kết nối kéo dài tối đa 90 ngày và thu hồi được
> bất cứ lúc nào.

Add to "Trách nhiệm của người dùng":

> Huynh trưởng chỉ kết nối AI và chỉ bật nhóm việc khi đơn vị đã có sự đồng ý của phụ huynh theo mẫu bên dưới.

## 2. Parental-consent template (Vietnamese), proposed

> **Giấy đồng ý của phụ huynh về việc dùng trợ lý AI trong quản lý đơn vị**
>
> Tôi là phụ huynh (người giám hộ) của em ……………………, Đoàn sinh của GĐPT ……………………
>
> Tôi biết và đồng ý để Huynh trưởng của đơn vị dùng trợ lý AI (Claude, ChatGPT, Gemini hoặc tương tự) hỗ trợ
> công việc quản lý. Khi đó họ tên, ngày sinh, bậc học, tình hình điểm danh và hoạt động của em có thể được
> gửi đến công ty cung cấp trợ lý AI, có thể ở nước ngoài. Số điện thoại, địa chỉ và tên của gia đình em không
> được gửi cho AI. Tôi có thể rút lại sự đồng ý bất cứ lúc nào bằng cách báo cho Huynh trưởng phụ trách.
>
> Ngày ……  Chữ ký phụ huynh ……………………

## 3. Open for the PO

- Approve or edit the wording, then I apply it to `terms-content.ts` and bump the version (separate PR).
- Decide whether units without a signed template may switch AI groups on (now: the consent page only warns).
