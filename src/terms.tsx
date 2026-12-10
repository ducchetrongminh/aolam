import { Hono } from "hono";
import type { AppEnv } from "./auth";
import { btnPrimary, Layout, PageTitle } from "./layout";
import { SECTIONS, SUMMARY } from "./terms-content";
import { TERMS_VERSION } from "./terms-wording";

export const termsRoutes = new Hono<AppEnv>();

// Public: a legal document must be readable before logging in (PO, 07/12/2026). The unit records
// who accepted which version (TERMS_VERSION); change the version whenever the text changes.
termsRoutes.get("/dieu-khoan", (c) => {
  // The consent step opens this page in a new tab; "Tạo đơn vị mới" there would restart the wizard.
  const fromWizard = /^https?:\/\/[^/]+\/tao-don-vi(?:[?#]|$)/.test(c.req.header("referer") ?? "");
  return c.html(
    <Layout title="Điều khoản dữ liệu" loggedIn={Boolean(c.var.email)}>
      <PageTitle>Điều khoản dữ liệu</PageTitle>
      <p class="mt-4 text-base text-stone-600">
        Phiên bản {TERMS_VERSION}. Đây là dự án cộng đồng, không chính thức, không thuộc Giáo hội
        hay Ban Hướng dẫn GĐPT nào.
      </p>
      <section class="mt-6 rounded-2xl border border-stone-200 bg-white p-5">
        <h2 class="text-lg font-semibold text-stone-900">Tóm tắt</h2>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-base text-stone-800">
          {SUMMARY.map((t) => (
            <li>{t}</li>
          ))}
        </ul>
        <p class="mt-3 text-sm text-stone-600">Bản đầy đủ ở dưới là bản có giá trị.</p>
      </section>
      {SECTIONS.map((sec) => (
        <section class="mt-6">
          <h2 class="text-lg font-semibold text-stone-900">{sec.title}</h2>
          {sec.items.map((t) => (
            <p class="mt-2 text-base text-stone-800">{t}</p>
          ))}
        </section>
      ))}
      {c.var.email &&
        (fromWizard ? (
          <p class="mt-6 text-base text-stone-600">Đóng tab này để quay lại bước đang làm.</p>
        ) : (
          <a href="/tao-don-vi" class={`${btnPrimary} mt-6`}>
            Tạo đơn vị mới
          </a>
        ))}
    </Layout>,
  );
});
