import { Hono } from "hono";
import type { AppEnv } from "./auth";
import { Layout, PageTitle } from "./layout";

// Spec 018: one fixed VietQR image of the app's owner, a file of the app itself. The account holder
// and number are printed in the image; to change the account, replace the file.
export const DONATE_QR = "/img/ung-ho-qr.jpg";
const ALT = "Mã QR VietQR ủng hộ Áo Lam";

/** The call to action and the QR. `compact` is the home-page block (smaller QR, side by side). */
export function DonateCard(props: { compact?: boolean }) {
  return (
    <div
      class={`grid gap-8 md:grid-cols-[auto_1fr] md:items-center ${
        props.compact ? "" : "rounded-3xl bg-brand-50 p-6 ring-1 ring-brand-100 md:p-8"
      }`}
    >
      <img
        src={DONATE_QR}
        width="680"
        height="897"
        loading="lazy"
        alt={ALT}
        class={`mx-auto h-auto rounded-2xl shadow-sm ${props.compact ? "w-60" : "w-72 md:w-80"}`}
      />
      <div>
        <p class="text-xl text-stone-800">
          Áo Lam miễn phí, do tình nguyện viên vận hành. Nếu thấy hữu ích, anh chị có thể ủng hộ tác
          giả bằng cách quét mã QR bằng app ngân hàng.
        </p>
        <p class="mt-4 text-base text-stone-700">Hoàn toàn tự nguyện.</p>
        {!props.compact && (
          // The home page already says it twice (spec 004 A5), so only /ung-ho repeats it.
          <p class="mt-4 text-base text-stone-600">
            Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.
          </p>
        )}
      </div>
    </div>
  );
}

export const donateRoutes = new Hono<AppEnv>();

// Public: shared by link (Zalo), no login needed.
donateRoutes.get("/ung-ho", (c) =>
  c.html(
    <Layout title="Ủng hộ Áo Lam" loggedIn={Boolean(c.var.email)} footer>
      <PageTitle>Ủng hộ Áo Lam</PageTitle>
      <div class="mt-6">
        <DonateCard />
      </div>
    </Layout>,
  ),
);
