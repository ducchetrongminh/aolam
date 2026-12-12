import { Hono } from "hono";
import type { AppEnv } from "./auth";
import { btnPrimary, btnSecondary, card, Layout, PageTitle } from "./layout";

export const REPO_URL = "https://github.com/ducchetrongminh/aolam";

const h2 = "text-2xl font-bold text-stone-900";

/**
 * Intro page (spec 004). Same content for everyone; only the main button depends on login. Reads
 * no unit data: nothing here may name or count a unit.
 */
export const home = new Hono<AppEnv>();

home.get("/", (c) => {
  const loggedIn = !!c.var.email;
  return c.html(
    <Layout title="Trang chủ" loggedIn={loggedIn} footer>
      <div class="md:max-w-4xl">
        <PageTitle>Áo Lam cùng anh chị giữ danh sách cho đơn vị Gia Đình Phật Tử</PageTitle>
        <p class="mt-4 text-stone-700">
          Anh chị Huynh trưởng thân mến, Áo Lam giúp đơn vị giữ danh sách Huynh trưởng và Đoàn sinh,
          để anh chị còn thời gian cho các em.
        </p>
        <p class="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800">
          Áo Lam là ứng dụng do cộng đồng làm ra, không phải sản phẩm chính thức của Gia Đình Phật
          Tử.
        </p>
        <div class="mt-6 flex flex-col gap-3 md:flex-row">
          {loggedIn ? (
            <a href="/vao-don-vi" class={`${btnPrimary} w-full md:w-auto`}>
              Đơn vị của tôi
            </a>
          ) : (
            <a href="/dang-nhap/google" class={`${btnPrimary} w-full md:w-auto`}>
              Đăng nhập bằng Google
            </a>
          )}
          <a href="/huong-dan" class={`${btnSecondary} w-full md:w-auto`}>
            Hướng dẫn sử dụng
          </a>
        </div>

        <section class="mt-12 md:grid md:grid-cols-[2fr_3fr] md:items-start md:gap-10">
          <div>
            <h2 class={h2}>Áo Lam giúp được gì</h2>
            <ul class="mt-3 list-disc space-y-2 pl-6 text-stone-700">
              <li>Xem danh sách các em theo Đội, Chúng, Đàn và Đoàn.</li>
              <li>Nhập danh sách có sẵn từ file Excel hoặc CSV, khỏi gõ lại từng em.</li>
              <li>Chia quyền theo chức vụ của từng Huynh trưởng.</li>
            </ul>
          </div>
          <picture class="mt-6 block md:mt-0">
            <source
              media="(min-width: 768px)"
              srcset="/img/trang-chu-may-tinh.png"
              width="600"
              height="420"
            />
            <img
              src="/img/trang-chu-dien-thoai.png"
              alt="Màn hình danh sách Đoàn sinh của một đơn vị, với tên và số liệu giả"
              width="360"
              height="420"
              loading="lazy"
              class="mx-auto h-auto w-full max-w-xs rounded-2xl border border-stone-200 md:max-w-none"
            />
          </picture>
        </section>

        <section class="mt-12">
          <h2 class={h2}>Dành cho ai</h2>
          <p class="mt-3 text-stone-700">
            Anh chị Huynh trưởng trong đơn vị dùng. Các em Đoàn sinh và quý phụ huynh không cần đăng
            nhập.
          </p>
        </section>

        <section class="mt-12">
          <h2 class={h2}>Dữ liệu của đơn vị mình</h2>
          <p class="mt-3 text-stone-700">
            Mỗi đơn vị có dữ liệu riêng, đơn vị khác không xem được. Chỉ Huynh trưởng của đơn vị mới
            mở được.
          </p>
          <p class="mt-3">
            <a
              href="/dieu-khoan"
              class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
            >
              Đọc điều khoản về dữ liệu
            </a>
          </p>
        </section>

        <section class="mt-12">
          <h2 class={h2}>Bắt đầu thế nào</h2>
          <div class={`${card} mt-3 space-y-3 text-stone-700`}>
            <p>
              <b>Đã có link của đơn vị:</b> anh chị mở link do Huynh trưởng khác gửi.
            </p>
            <p>
              <b>Chưa có đơn vị:</b> anh chị đăng nhập bằng Google, rồi tạo đơn vị mới.
            </p>
          </div>
        </section>

        <section class="mt-12 border-t border-stone-200 pt-6 text-base text-stone-600">
          <h2 class="text-xl font-bold text-stone-900">Về Áo Lam</h2>
          <p class="mt-2">
            Áo Lam là dự án của cộng đồng, do các bạn tình nguyện vận hành, miễn phí.
          </p>
          <p class="mt-2">Mã nguồn mở, ai cũng xem được tại:</p>
          <a
            href={REPO_URL}
            class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
          >
            kho mã nguồn công khai
          </a>
        </section>
      </div>
    </Layout>,
  );
});
