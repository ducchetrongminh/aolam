# Cross-border transfer impact assessment (Hồ sơ đánh giá tác động chuyển dữ liệu cá nhân ra nước ngoài)

Trạng thái: **Bản nháp nội dung**, chưa nộp, chưa ký.
Căn cứ: Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (Điều 20, 22); Nghị định 356/2025/NĐ-CP.
Liên quan: ADR 0009, ADR 0010 (nơi lưu trữ); hồ sơ đánh giá tác động xử lý dữ liệu:
[processing-impact-assessment.md](processing-impact-assessment.md). Hai hồ sơ dùng chung các
mục bên lập hồ sơ, loại dữ liệu và biện pháp bảo vệ; ở đây chỉ ghi phần riêng của việc chuyển
dữ liệu ra nước ngoài.

> **Lưu ý khi dùng bản nháp này**
> - Bản nháp **chưa theo đúng biểu mẫu** của Nghị định 356/2025/NĐ-CP: phiên soạn không
>   truy cập được Công báo. Chép vào đúng mẫu và đối chiếu trước khi ký.
> - Theo nguồn PO dẫn (Điều 20 Luật 91/2025), hồ sơ **nộp Bộ Công an trong 60 ngày** kể
>   từ khi bắt đầu chuyển dữ liệu. Ngày bắt đầu là ngày đơn vị thật đầu tiên nhập dữ liệu
>   thật (ADR 0010): `[ngày]`; hạn nộp: `[ngày + 60]`.

## 1. Bên chuyển dữ liệu
Dự án cộng đồng "aolam", bên xử lý dữ liệu cho các đơn vị cơ sở GĐPT (bên kiểm soát). Chi
tiết, người đại diện: mục 1–2 của hồ sơ đánh giá tác động xử lý dữ liệu.

## 2. Bên nhận và nơi xử lý ở nước ngoài
| Bên nhận | Việc làm | Nơi | Dữ liệu tiếp cận |
|---|---|---|---|
| Neon, Inc. (Hoa Kỳ), hạ tầng Amazon Web Services | Lưu trữ cơ sở dữ liệu | Singapore (AWS `ap-southeast-1`) | Toàn bộ dữ liệu ở mục 3 |
| Cloudflare, Inc. (Hoa Kỳ) | Chạy ứng dụng, kết nối cơ sở dữ liệu (Hyperdrive, tắt bộ nhớ đệm truy vấn); nhật ký yêu cầu (IP, đường dẫn) | Mạng máy chủ toàn cầu; không chọn được nơi xử lý | Dữ liệu trong từng yêu cầu khi Huynh trưởng xem hoặc nhập |
| Google LLC (Hoa Kỳ) | Đăng nhập: Huynh trưởng đăng nhập bằng tài khoản Google của chính họ; ứng dụng chỉ giữ lại email đã xác minh | Toàn cầu | Thông tin tài khoản Google của Huynh trưởng (Google vốn đã có) |
| Nơi chạy và nơi lưu bản sao lưu (chốt trước khi dùng dữ liệu thật, ADR 0009, 0010) | Tạo bản sao lưu từ Neon, mã hóa, lưu giữ | `[vd. GitHub Actions (Hoa Kỳ) chạy, Cloudflare R2 lưu — chốt và điền]` | Nơi chạy thấy dữ liệu chưa mã hóa trong lúc sao lưu; nơi lưu chỉ giữ bản đã mã hóa, khóa do dự án giữ |

Không có bên nhận nào khác. Dự án không bán, không chia sẻ dữ liệu cho mục đích riêng của
các bên nhận.

## 3. Dữ liệu chuyển
Toàn bộ dữ liệu ở mục 4 của hồ sơ đánh giá tác động xử lý, gồm **dữ liệu nhạy cảm** (thể hiện
tôn giáo: sinh hoạt GĐPT, pháp danh, ngày phát nguyện) và **dữ liệu trẻ em** (Đoàn sinh 6–18
tuổi), họ tên và số điện thoại phụ huynh. Quy mô: khoảng 50 người mỗi đơn vị, `[số đơn vị]`
đơn vị.

## 4. Mục đích và thời hạn chuyển
- Mục đích: vận hành ứng dụng (mục 3 hồ sơ đánh giá tác động xử lý). Lưu trữ ở nước ngoài
  vì dự án không có kinh phí; gói miễn phí của các nhà cung cấp trên không có máy chủ tại
  Việt Nam (ADR 0009).
- Thời hạn: suốt thời gian ứng dụng chạy trên các nhà cung cấp này, đến khi PO quyết định
  khác (ADR 0010). Nếu chuyển về máy chủ tại Việt Nam, hồ sơ được cập nhật; việc xóa dữ liệu
  còn ở nước ngoài lúc đó do PO quyết `[đề xuất: xóa]`.

## 5. Sự đồng ý về việc chuyển ra nước ngoài
Mẫu đồng ý (chưa soạn; ADR 0010) mà đơn vị dùng với Huynh trưởng, Đoàn sinh người lớn, và
cha mẹ/người giám hộ Đoàn sinh nêu rõ: dữ
liệu được lưu tại **Singapore** và xử lý qua mạng máy chủ quốc tế của Cloudflare, các bên
nhận ở mục 2, và quyền rút lại sự đồng ý (spec trang giới thiệu, điều khoản, mẫu đồng ý;
ADR 0010).

## 6. Biện pháp bảo vệ khi chuyển và tại nơi nhận
- Mọi kết nối mã hóa (HTTPS/TLS), kể cả giữa ứng dụng và cơ sở dữ liệu.
- Dữ liệu lưu trữ được mã hóa theo công bố của Neon `[đối chiếu, đính kèm]`.
- Thỏa thuận xử lý dữ liệu (DPA) của Cloudflare và Neon `[đính kèm bản đang áp dụng]`.
- Cách ly giữa các đơn vị ngay trong cơ sở dữ liệu; tài khoản ứng dụng không vượt được (ADR
  0006, 0007).
- Chỉ `[số người]` người của dự án giữ quyền quản trị Cloudflare, Neon; bật xác thực hai
  bước `[xác nhận]`.
- Bản sao lưu được mã hóa ngay tại nơi chạy sao lưu, trước khi lưu giữ; khóa do dự án giữ.

## 7. Rủi ro riêng của việc chuyển ra nước ngoài
| Rủi ro | Biện pháp |
|---|---|
| Cơ quan nước ngoài yêu cầu nhà cung cấp cung cấp dữ liệu | Nhà cung cấp công bố chính sách xử lý yêu cầu của cơ quan nhà nước `[đính kèm]`; dữ liệu tối thiểu (mục 4 hồ sơ xử lý) |
| Nhà cung cấp đổi gói miễn phí, ngừng dịch vụ, khóa tài khoản | Sao lưu ngoài Neon; ứng dụng chạy được trên máy chủ khác không cần sửa logic (ADR 0007); quy trình chuyển trong runbook |
| Sự cố bảo mật tại nhà cung cấp | Nhà cung cấp thông báo theo DPA; dự án thông báo cơ quan có thẩm quyền và các đơn vị theo thời hạn luật định `[đối chiếu]` |
| Không kiểm soát được máy chủ Cloudflare nào xử lý yêu cầu | Chấp nhận; nêu trong mẫu đồng ý. Kết quả truy vấn không được lưu đệm (Hyperdrive tắt bộ nhớ đệm); nhật ký yêu cầu của Cloudflare theo chính sách của họ `[đối chiếu]` |

## 8. Cập nhật
Cập nhật hồ sơ (Điều 22) khi đổi nhà cung cấp hoặc khu vực, thêm loại dữ liệu (spec mới),
hoặc đổi mục đích. Mỗi spec thêm dữ liệu cá nhân phải cập nhật hai hồ sơ (ADR 0010).

## 9. Cần xác nhận (luật sư)
1. Ai phải nộp: dự án (bên xử lý), từng đơn vị (bên kiểm soát), hay cả hai.
2. Việc Cloudflare xử lý yêu cầu tại máy chủ ngoài Việt Nam và việc Google trả về email khi
   đăng nhập có tính là chuyển dữ liệu ra nước ngoài cần nêu trong hồ sơ không.
3. Thời hạn 60 ngày, cơ quan nhận cụ thể và cách nộp (trực tuyến hay giấy).
4. Có cần đánh giá pháp luật bảo vệ dữ liệu của nước nhận (Singapore, Hoa Kỳ) không.
5. Mẫu biểu chính xác của Nghị định 356/2025/NĐ-CP.
