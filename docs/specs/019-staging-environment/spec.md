# Spec 019: Staging environment (Môi trường Staging)

Trạng thái: Implemented
Phê duyệt: 17/12/2026, PO chốt 4/4 câu hỏi mở trong review PR #126 và giao triển khai; PR https://github.com/ducchetrongminh/aolam/pull/127; đã dựng hạ tầng và xác minh chạy trực tuyến tại `aolam-staging.aolam-cloudflare.workers.dev`.
Liên quan: ADR 0008 (đăng nhập Google và `TEST_LOGIN`); ADR 0009 (Cloudflare Workers + Hyperdrive + Neon); `.github/workflows/deploy.yml`; `wrangler.jsonc`; `docs/operations/runbook.md`; `docs/constitution.md` VI.

## Tại sao
Hiện tại dự án mới chỉ có một môi trường chạy trực tuyến là **production** (`aolam`, tự động deploy khi merge vào nhánh `main`). Khi đội ngũ xây dựng tính năng mới hoặc thay đổi CSDL, việc chỉ kiểm thử trên máy cá nhân không đủ để PO và các Huynh trưởng mở thử trên điện thoại thật và kiểm tra luồng Cloudflare Workers + Hyperdrive + Neon trước khi đưa lên trang chính.

Cần dựng một **môi trường Staging hoàn toàn tách biệt** với production (Worker riêng, CSDL Neon riêng, Hyperdrive riêng, biến/bí mật riêng) để kiểm thử an toàn mà không bao giờ ảnh hưởng dữ liệu thật.

## Cái gì
- **Địa chỉ Staging**: Worker riêng tên `aolam-staging` tại `https://aolam-staging.<subdomain>.workers.dev` (`APP_ENV = "staging"`).
- **Quy trình deploy tự động**: Workflow GitHub Actions riêng (`.github/workflows/deploy-staging.yml`), kích hoạt khi push lên nhánh **`staging`** (hoặc chạy thủ công `workflow_dispatch`), chạy `npm run css`, chạy `npm run db:migrate` vào DB staging, rồi deploy `wrangler deploy --env staging`. Không chạm vào Worker hay DB `production`.
- **Cô lập hạ tầng**: Sử dụng database/branch Neon riêng (`aolam_owner` để migrate, `aolam_app` cho Hyperdrive staging tắt cache), khóa/biến lưu trong GitHub Environment `staging`. CI từ chối chạy nếu `STAGING_HYPERDRIVE_ID` trống hoặc trùng `HYPERDRIVE_ID` của production.
- **Nhận diện môi trường**: Khi `APP_ENV === "staging"`, thanh đầu trang hiển thị nhãn nổi bật **`STAGING`** bên cạnh tên ứng dụng/đơn vị, và thẻ `<meta name="robots" content="noindex, nofollow">` chặn máy tìm kiếm lập chỉ mục.
- **Bảo vệ truy cập & `TEST_LOGIN`**: Staging cho phép bật `TEST_LOGIN=1` (đặt làm Worker secret riêng của `aolam-staging`, không ghi trong `wrangler.jsonc`) để kiểm thử nhanh, nhưng **bắt buộc phải có `STAGING_BASIC_AUTH`** (HTTP Basic Auth kiểm tra trong Worker; có thể gắn thêm Cloudflare Access ở lớp ngoài). Không tin header `Cf-Access-Jwt-Assertion` chưa xác thực chữ ký. Nếu chưa đặt `STAGING_BASIC_AUTH` trên staging, `/dang-nhap-thu-nghiem` tự động trả về 404. Riêng các endpoint giao thức AI/MCP và OAuth (`/mcp`, `/oauth/*`, `/.well-known/*`) có cơ chế xác thực riêng (Bearer/PKCE/phiên đăng nhập) nên bỏ qua cổng Basic Auth để vẫn kiểm thử được Kết nối AI (spec 016) trên staging.
- **Tài liệu vận hành**: Cập nhật `docs/operations/runbook.md` hướng dẫn đầy đủ cách tạo Neon staging, Cloudflare Hyperdrive staging, bảo vệ truy cập (Cloudflare Access / Basic Auth), Worker secrets và GitHub Environment `staging`.

## User stories
- Là **Product Owner / thành viên phát triển**, tôi muốn đẩy nhánh `staging` để hệ thống tự migrate DB staging và deploy lên `aolam-staging.<subdomain>.workers.dev`, dùng thử trực tiếp trên điện thoại và máy tính trước khi merge vào `main`.
- Là **người vận hành**, tôi muốn có nhãn `STAGING` rõ ràng trên giao diện và lớp chặn truy cập (Cloudflare Access / Basic Auth) để không bao giờ nhầm với trang chính và không để người lạ lạm dụng `TEST_LOGIN`.

## Tiêu chí chấp nhận
- [x] KHI cấu hình `wrangler.jsonc` và `.github/workflows/deploy-staging.yml` được thiết lập THÌ `env.staging` trỏ tới Worker `aolam-staging` với `APP_ENV = "staging"` và placeholder Hyperdrive tách biệt hoàn toàn với `production`, không chứa `TEST_LOGIN` trong `wrangler.jsonc`.
- [x] KHI `APP_ENV === "staging"` VÀ truy cập bất kỳ trang HTML nào THÌ thanh đầu trang hiển thị nhãn `STAGING` và `<head>` có thẻ `noindex, nofollow`; KHI `APP_ENV === "production"` hoặc local THÌ không hiển thị nhãn `STAGING`.
- [x] KHI `APP_ENV === "staging"` VÀ biến bí mật `STAGING_BASIC_AUTH` được đặt THÌ request thiếu hoặc sai thông tin Basic Auth nhận HTTP 401 (`WWW-Authenticate: Basic`) không lộ dữ liệu; request đúng thông tin được truy cập bình thường; các route giao thức AI/OAuth (`/mcp`, `/oauth/*`, `/.well-known/*`) đi qua cổng Basic Auth để dùng cơ chế xác thực riêng.
- [x] KHI `APP_ENV === "staging"` VÀ `TEST_LOGIN = "1"` THÌ `/dang-nhap-thu-nghiem` chỉ hoạt động khi đã đặt `STAGING_BASIC_AUTH` (gửi header `Cf-Access-Jwt-Assertion` giả vẫn trả về 404). Trên `production`, `TEST_LOGIN` vẫn luôn bị vô hiệu hóa (404) và `STAGING_BASIC_AUTH` bị bỏ qua.
- [x] KHI hoàn tất tạo hạ tầng Neon staging, Cloudflare Hyperdrive staging, Cloudflare Access/Basic Auth và GitHub Environment `staging` VÀ push lên nhánh `staging` THÌ workflow deploy thành công lên `aolam-staging.<subdomain>.workers.dev` mà không tác động tới `production`.

## Ngoài phạm vi
- Sao chép dữ liệu thật của đơn vị từ production sang staging (vi phạm constitution VI; staging chỉ dùng dữ liệu giả/demo).
- Tự động tạo preview environment riêng cho từng Pull Request.
- Gắn tên miền tùy chỉnh riêng cho staging (dùng `aolam-staging.<subdomain>.workers.dev` theo quyết định PO).

## Câu hỏi mở (PO trả lời trước khi phê duyệt)
Đã chốt toàn bộ ngày 17/12/2026 tại PR #126:
1. Nhánh trigger deploy: **`staging`**.
2. Hạ tầng DB & Cloudflare: thành viên tự tạo trên Neon / Cloudflare `aolam-cloudflare` (thiếu quyền báo PO).
3. Đăng nhập: cho bật `TEST_LOGIN` trên staging, kèm lớp chặn Cloudflare Access hoặc HTTP Basic Auth.
4. URL & giao diện: `aolam-staging.<account>.workers.dev`, có gắn nhãn `STAGING`.
