# Spec 023: Staging environment setup (Thiết lập môi trường Staging)

Trạng thái: Draft
Phê duyệt: Chờ PO / Engineering Owner trả lời câu hỏi mở và phê duyệt trước khi triển khai
Liên quan: ADR 0008 (đăng nhập Google và `TEST_LOGIN`); ADR 0009 (hosting Cloudflare Workers + Postgres và quy trình deploy); `.github/workflows/deploy.yml`; `wrangler.jsonc`; `docs/operations/runbook.md`.

## Tại sao
Hiện tại dự án mới chỉ có một môi trường chạy thật là **production** (`aolam`, tự động deploy khi merge vào nhánh `main`). Khi đội phát triển làm tính năng mới hoặc thay đổi phân quyền/CSDL (như các spec 018–022), việc chỉ test trên máy local không đủ để PO, đội ngũ kiểm thử và các Huynh trưởng dùng thử trực tuyến trên điện thoại thật trước khi đưa lên trang chính.

Cần thiết lập một **môi trường Staging độc lập** (Worker riêng, CSDL riêng, cấu hình bí mật riêng) để kiểm thử bản gần giống production nhất mà **tuyệt đối không ảnh hưởng tới dữ liệu thật của production**.

## Cái gì
- Có một địa chỉ web riêng cho môi trường Staging (vd. `https://aolam-staging.<subdomain>.workers.dev` hoặc subdomain riêng nếu gắn domain).
- Staging sử dụng **cơ sở dữ liệu PostgreSQL và Cloudflare Hyperdrive hoàn toàn tách biệt** với production; mọi thao tác nhập liệu, migrate hay xóa dữ liệu thử nghiệm trên staging không tác động tới production.
- Có quy trình **tự động migrate CSDL staging và deploy lên Cloudflare Worker `aolam-staging`** qua GitHub Actions (độc lập với `.github/workflows/deploy.yml` của production).
- Giao diện staging hiển thị một **dấu hiệu nhận biết nhẹ** (vd. nhãn `STAGING` trên thanh đầu trang khi `APP_ENV === "staging"`) để người kiểm thử và PO không bao giờ nhầm lẫn giữa trang thử nghiệm và trang chính.
- Cập nhật tài liệu vận hành (`docs/operations/runbook.md`) ghi rõ cách thiết lập secrets/variables, cách deploy và cách làm sạch dữ liệu staging.

## User stories
- Là **Product Owner / Engineering Owner**, tôi muốn xem trước và dùng thử các tính năng mới trên đường dẫn staging online (cả máy tính và điện thoại) trước khi duyệt merge lên trang chính production.
- Là **thành viên nhóm phát triển**, tôi muốn đẩy bản dựng lên môi trường staging có hạ tầng giống hệt Cloudflare Workers + Hyperdrive + Postgres thật để phát hiện sớm lỗi migration, RLS hoặc tương thích Workers runtime.

## Tiêu chí chấp nhận
- [ ] KHI triển khai xong cấu hình staging VÀ kích hoạt workflow staging THÌ GitHub Actions chạy `npm run css`, chạy `npm run db:migrate` vào DB staging, và deploy thành công Worker `aolam-staging` mà không chạm vào Worker hay DB của `production`.
- [ ] KHI truy cập URL staging THÌ ứng dụng hoạt động bình thường với dữ liệu độc lập hoàn toàn so với production và hiển thị dấu hiệu phân biệt môi trường `STAGING`.
- [ ] KHI kiểm tra cấu hình `production` trong `wrangler.jsonc` và `.github/workflows/deploy.yml` THÌ không có thay đổi nào làm suy giảm kiểm tra an toàn của production (chặn `TEST_LOGIN`, tách biệt `HYPERDRIVE_ID` và `MIGRATE_DATABASE_URL`).
- [ ] KHI đọc `docs/operations/runbook.md` THÌ có đầy đủ hướng dẫn các biến/secret cần cấu hình cho staging trên Cloudflare, Postgres, Google OAuth và GitHub.

## Ngoài phạm vi
- Sao chép dữ liệu thật của các đơn vị từ production sang staging (vi phạm nguyên tắc bảo vệ dữ liệu cá nhân — constitution VI; staging chỉ dùng dữ liệu giả/demo).
- Tự động tạo preview environment riêng cho từng Pull Request (có thể cân nhắc sau khi staging ổn định).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
1. **Nhánh kích hoạt deploy Staging**: Anh muốn workflow `deploy-staging.yml` tự động chạy khi push lên nhánh `staging` (hoặc `develop`), hay chỉ chạy thủ công bằng nút `Run workflow` (`workflow_dispatch`, chọn bất kỳ nhánh nào để đẩy lên staging)?
2. **Hạ tầng Database & Cloudflare**: Anh đã tạo sẵn DB PostgreSQL staging và Cloudflare Hyperdrive staging chưa, hay anh sẽ cấp quyền trên Cloudflare + nhà cung cấp Postgres để em tạo giúp rồi lưu các biến (`STAGING_HYPERDRIVE_ID`, `STAGING_MIGRATE_DATABASE_URL`, `STAGING_DEPLOY_ENABLED`) vào GitHub Environment `staging`?
3. **Chính sách đăng nhập trên Staging**: Trên staging anh muốn:
   - (a) Dùng Google OAuth (thêm Redirect URI của `aolam-staging` vào Google Cloud Console) và **tắt** `TEST_LOGIN` giống production, hay
   - (b) Cho phép bật `TEST_LOGIN=1` (chỉ đặt làm Worker secret riêng của `aolam-staging`, tuyệt đối không có trong `wrangler.jsonc`) để đội test chuyển nhanh giữa các vai trò demo (Gia trưởng, Thư ký, Thủ quỹ, Đoàn trưởng...)?
4. **Domain & nhận diện**: Staging dùng URL mặc định `*.workers.dev` (vd. `aolam-staging.<account>.workers.dev`) hay gắn subdomain riêng, và có cần gắn nhãn `STAGING` ở đầu trang không?
