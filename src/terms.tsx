import { Hono } from "hono";
import type { AppEnv } from "./auth";
import { btnPrimary, Layout, PageTitle } from "./layout";
import { TERMS_DRAFT } from "./terms-wording";

export const termsRoutes = new Hono<AppEnv>();

// Public: a legal document must be readable before logging in (PO, 07/12/2026). The text is a
// placeholder until the terms spec; the unit already records who accepted which version.
termsRoutes.get("/dieu-khoan", (c) => {
  // The consent step opens this page in a new tab; "Tạo đơn vị mới" there would restart the wizard.
  const fromWizard = /^https?:\/\/[^/]+\/tao-don-vi(?:[?#]|$)/.test(c.req.header("referer") ?? "");
  return c.html(
    <Layout title="Điều khoản dữ liệu" loggedIn={Boolean(c.var.email)}>
      <PageTitle>Điều khoản dữ liệu</PageTitle>
      <p class="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800">
        <span class="mr-1 inline-block rounded-md bg-amber-200 px-2.5 py-0.5 font-semibold text-amber-900">
          {TERMS_DRAFT[0]?.toUpperCase()}
          {TERMS_DRAFT.slice(1)}
        </span>{" "}
        Nội dung điều khoản đang được soạn và chưa có hiệu lực. Khi có bản chính thức, đơn vị sẽ
        được báo để đồng ý lại.
      </p>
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
