# Processing impact assessment (Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân)

Trạng thái: **Bản nháp nội dung**, chưa nộp, chưa ký.
Căn cứ: Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (Điều 21, 22); Nghị định 356/2025/NĐ-CP.
Liên quan: ADR 0006 (cách ly dữ liệu), ADR 0007–0010 (công nghệ, đăng nhập, nơi lưu trữ);
spec 001 (Danh sách Đoàn sinh), spec 002 (Đơn vị, tài khoản); hồ sơ chuyển dữ liệu ra nước
ngoài: [cross-border-transfer-assessment.md](cross-border-transfer-assessment.md).

> **Lưu ý khi dùng bản nháp này**
> - Phiên làm việc soạn bản nháp không truy cập được Công báo và các trang biểu mẫu, nên
>   bản nháp **chưa theo đúng biểu mẫu** của Nghị định 356/2025/NĐ-CP (báo cáo đánh giá
>   tác động, thông báo gửi hồ sơ). Trước khi ký, chép nội dung dưới đây vào đúng mẫu và
>   đối chiếu từng mục.
> - Các chỗ `[…]` là thông tin PO điền. Các mục "Cần xác nhận" ở cuối nên nhờ luật sư đọc.
> - Hồ sơ mô tả ứng dụng theo các spec đã duyệt. Spec mới thêm dữ liệu cá nhân thì cập
>   nhật hồ sơ này (Điều 22; ADR 0010).

## 1. Bên lập hồ sơ
| Mục | Nội dung |
|---|---|
| Tên | Dự án cộng đồng "aolam" — ứng dụng quản lý đơn vị cơ sở Gia Đình Phật Tử, **không chính thức**, không thuộc Giáo hội hay Ban Hướng dẫn GĐPT nào |
| Hình thức | Nhóm tình nguyện, không đăng ký pháp nhân, không thu phí, không quảng cáo |
| Người đại diện, liên hệ | `[họ tên, email, số điện thoại của người chịu trách nhiệm]` |
| Vai trò | **Bên xử lý dữ liệu cá nhân** cho các đơn vị (xem mục 2) |

## 2. Bên kiểm soát dữ liệu
Mỗi đơn vị cơ sở GĐPT dùng ứng dụng là **bên kiểm soát** dữ liệu của chính đơn vị mình (PO,
spec 002). Huynh trưởng tạo đơn vị phải đồng ý điều khoản dữ liệu; ứng dụng ghi lại ai đồng
ý, phiên bản điều khoản nào, lúc nào. Các đơn vị không thấy dữ liệu của nhau (ADR 0006).

## 3. Mục đích xử lý
1. Cho Huynh trưởng của đơn vị đăng nhập, vào đúng đơn vị, và có quyền theo chức vụ (spec 002).
2. Lưu danh bộ Đoàn sinh: hồ sơ, Đoàn, Đội/Chúng/Đàn, quá trình tu học; liên hệ phụ huynh
   (spec 001; `NQ III.16.4.d`, `NQ VIII.43.1`).

Không dùng dữ liệu cho mục đích khác: không quảng cáo, không bán, không chia sẻ cho bên thứ
ba, không phân tích hành vi.

## 4. Chủ thể và loại dữ liệu
| Chủ thể | Dữ liệu | Ghi chú |
|---|---|---|
| Huynh trưởng (người lớn) | Họ tên, pháp danh, email Google, trạng thái (Đang sinh hoạt / Đã nghỉ), chức vụ, quyền Quản trị viên, Đoàn phụ trách | Spec 002 |
| Người xin vào đơn vị | Họ tên, pháp danh, email, thời điểm gửi | Tự xóa sau 30 ngày nếu chưa duyệt |
| Phiên đăng nhập | Email, thời hạn; mã phiên chỉ lưu dạng băm | Hết hạn sau 30 ngày không dùng; xóa khi đăng xuất |
| Đoàn sinh (phần lớn là **trẻ em**, 6–18 tuổi; ngành Thanh 19–50) | Họ tên, pháp danh, ngày sinh, giới tính, Đoàn, Đội/Chúng/Đàn, vai trò trong Đội, ngày gia nhập, ngày phát nguyện, trạng thái, bậc học, trại huấn luyện | Spec 001 |
| Phụ huynh / người đỡ đầu | Họ tên, số điện thoại | Spec 001 |
| Người đồng ý điều khoản | Email, phiên bản điều khoản, thời điểm | Giữ cả khi Huynh trưởng đó bị xóa, làm bằng chứng đồng ý (PO, spec 002) |

**Dữ liệu cần bảo vệ đặc biệt:**
- **Tôn giáo:** việc sinh hoạt GĐPT, pháp danh, ngày phát nguyện cho thấy niềm tin tôn
  giáo. Hồ sơ này xem chúng là **dữ liệu cá nhân nhạy cảm**.
- **Trẻ em:** Đoàn sinh ngành Oanh Vũ (6–12) và ngành Thiếu (13–18).

**Không thu thập** (tối thiểu hóa, constitution VI): ảnh, ghi chú tự do, địa chỉ, trường
học, số điện thoại của chính Đoàn sinh, số giấy tờ tùy thân, tên và ảnh tài khoản Google.

**Quy mô:** khoảng 50 người mỗi đơn vị; số đơn vị `[ước tính khi nộp]`.

## 5. Hoạt động xử lý và luồng dữ liệu
1. **Thu thập:** Huynh trưởng tự nhập trên điện thoại; danh sách cũ từ Excel/Google Sheets
   được nhập lại (spec 003, đang soạn). Huynh trưởng tự điền họ tên khi vào đơn vị; email
   lấy từ đăng nhập Google.
2. **Lưu trữ:** cơ sở dữ liệu PostgreSQL tại Neon, khu vực Singapore (AWS
   `ap-southeast-1`).
3. **Xử lý:** ứng dụng chạy trên Cloudflare Workers (mạng máy chủ toàn cầu của Cloudflare,
   gồm cả máy chủ tại Việt Nam), kết nối tới cơ sở dữ liệu qua Cloudflare Hyperdrive, tắt bộ
   nhớ đệm truy vấn.
4. **Truy cập:** chỉ Huynh trưởng đang sinh hoạt của đơn vị, sau khi đăng nhập Google; mỗi
   người chỉ thấy đơn vị mình đang mở.
5. **Chia sẻ ra ngoài:** không. Xuất file chưa có (sẽ có spec riêng; ADR 0006 liệt kê các báo
   cáo theo Nội quy).
6. **Xóa:** xem mục 7.

```
Huynh trưởng (điện thoại, Việt Nam)
   │  HTTPS
   ▼
Cloudflare Workers (ứng dụng) ──── Google (đăng nhập: chỉ trả về email đã xác minh)
   │  TLS, qua Hyperdrive
   ▼
Neon PostgreSQL (Singapore) ──── bản sao lưu mã hóa (trước khi dùng dữ liệu thật, ADR 0010)
```

## 6. Sự đồng ý
- **Đơn vị** (bên kiểm soát) xin sự đồng ý của Huynh trưởng, và của cha mẹ hoặc người giám
  hộ đối với Đoàn sinh là trẻ em; với trẻ từ đủ 7 tuổi, xin cả sự đồng ý của trẻ khi pháp
  luật yêu cầu. Dự án cung cấp mẫu đồng ý (spec trang giới thiệu, điều khoản, mẫu đồng ý,
  đang chuẩn bị).
- Mẫu đồng ý nêu rõ: mục đích ở mục 3, loại dữ liệu ở mục 4, việc dữ liệu được lưu và xử lý
  **ngoài Việt Nam** (Singapore), quyền rút lại sự đồng ý.
- Người tạo đơn vị đồng ý điều khoản dữ liệu thay mặt đơn vị; ứng dụng ghi lại bằng chứng
  (spec 002).

## 7. Lưu trữ, xóa
| Dữ liệu | Thời hạn |
|---|---|
| Huynh trưởng, Đoàn sinh đã nghỉ | Giữ để tra cứu đến khi người quản lý xóa hẳn (spec 001, 002) |
| Xóa hẳn Huynh trưởng hoặc Đoàn sinh | Xóa ngay khỏi cơ sở dữ liệu; bản sao lưu cũ hết hạn theo vòng đời sao lưu `[số ngày]` |
| Yêu cầu tham gia | Xóa khi duyệt, từ chối, hủy, hoặc sau 30 ngày |
| Phiên đăng nhập | Hết hạn sau 30 ngày không dùng; xóa khi đăng xuất |
| Đơn vị chưa có Đoàn sinh | Người quản lý xóa được toàn bộ (spec 002) |
| Đơn vị đã có Đoàn sinh | **Chưa có chức năng xóa toàn bộ** (spec riêng, ngoài phạm vi spec 002) — cần có trước hoặc ngay sau khi dùng thật |

## 8. Quyền của chủ thể dữ liệu
Chủ thể liên hệ đơn vị của mình (bên kiểm soát). Trong ứng dụng:
- Huynh trưởng xem danh sách Huynh trưởng (gồm dữ liệu của mình), tự sửa họ tên, pháp danh,
  tự rời đơn vị (spec 002).
- Người quản lý sửa, đánh dấu nghỉ, xóa hẳn hồ sơ theo yêu cầu (spec 001, 002).
- **Còn thiếu:** xuất dữ liệu cho chủ thể (quyền được cung cấp dữ liệu) — hiện đơn vị phải
  chép tay từ màn hình. Đề xuất đưa vào spec xuất file.

## 9. Rủi ro và biện pháp
| Rủi ro | Biện pháp |
|---|---|
| Một đơn vị xem hoặc sửa dữ liệu đơn vị khác | Cơ sở dữ liệu tự lọc theo đơn vị (row-level security), tài khoản ứng dụng không vượt được; kiểm thử tự động cho mọi màn hình (ADR 0006, 0007) |
| Người ngoài vào đơn vị | Chỉ vào qua link đơn vị kèm danh sách email nhập sẵn hoặc được duyệt; đổi link khi bị lộ (spec 002) |
| Huynh trưởng đã nghỉ vẫn xem dữ liệu | Quyền đọc lại từ cơ sở dữ liệu ở mỗi yêu cầu; nghỉ là mất quyền ngay (spec 002) |
| Mất điện thoại đang đăng nhập | Phiên hết hạn sau 30 ngày không dùng; người quản lý đánh dấu nghỉ để chặn ngay |
| Lộ dữ liệu khi truyền | HTTPS/TLS trên mọi kết nối |
| Lộ dữ liệu tại nhà cung cấp | Mã hóa khi lưu trữ theo công bố của Neon `[đối chiếu]`; thỏa thuận xử lý dữ liệu của Cloudflare, Neon `[đính kèm]` |
| Người vận hành đọc dữ liệu | Người vận hành không có tài khoản trong đơn vị nào; quyền truy cập cơ sở dữ liệu chỉ `[số người]` người giữ; mỗi lần truy cập để hỗ trợ được ghi lại `[quy trình]` |
| Mất dữ liệu | Sao lưu mã hóa hằng đêm, cảnh báo khi lỗi, đã thử khôi phục (ADR 0010) |
| Đơn vị giả mạo | Chưa xác minh đơn vị mới (PO, spec 002); người vận hành khóa bằng tay khi có báo cáo |
| Một lỗi làm lộ dữ liệu mọi đơn vị (dùng chung một hệ thống) | Như dòng đầu; xem xét bảo mật mỗi thay đổi đụng tới dữ liệu, đăng nhập, quyền |
| Sự cố lộ dữ liệu | Quy trình: khoanh vùng, đánh giá, thông báo cơ quan có thẩm quyền và các đơn vị bị ảnh hưởng trong thời hạn luật định `[đối chiếu thời hạn]`; ghi nhật ký sự cố `[runbook]` |

## 10. Cần xác nhận (luật sư)
1. Dự án (nhóm cộng đồng không đăng ký) có phải lập và **nộp** hồ sơ này không, hay chỉ
   lập và lưu; mỗi đơn vị (bên kiểm soát) có phải lập hồ sơ riêng không.
2. Phân vai bên kiểm soát / bên xử lý như mục 1–2 có đúng không, và có cần văn bản thỏa
   thuận xử lý dữ liệu giữa dự án và từng đơn vị (ngoài điều khoản đồng ý khi tạo đơn vị).
3. Dữ liệu thể hiện tôn giáo có đúng là dữ liệu nhạy cảm theo Nghị định 356/2025/NĐ-CP.
4. Tuổi và hình thức đồng ý của trẻ em, của cha mẹ/người giám hộ cho từng hoạt động xử lý.
5. Thời hạn và nơi thông báo khi có sự cố lộ dữ liệu.
6. Mẫu biểu chính xác và nơi nộp.
