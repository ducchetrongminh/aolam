import { Hono } from "hono";
import type { AppEnv } from "./auth";
import { btnPrimary, card, Layout, PageTitle } from "./layout";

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
        <PageTitle>Áo Lam: quản lý sinh hoạt cho đơn vị Gia Đình Phật Tử</PageTitle>
        <p class="mt-4 text-stone-700">
          Ứng dụng giúp đơn vị quản lý danh sách Huynh trưởng và Đoàn sinh.
        </p>
        <p class="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800">
          Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.
        </p>
        {loggedIn ? (
          <a href="/vao-don-vi" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
            Đơn vị của tôi
          </a>
        ) : (
          <a href="/dang-nhap/google" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
            Đăng nhập bằng Google
          </a>
        )}

        <section class="mt-12 md:grid md:grid-cols-[2fr_3fr] md:items-start md:gap-10">
          <div>
            <h2 class={h2}>Ứng dụng làm được gì</h2>
            <ul class="mt-3 list-disc space-y-2 pl-6 text-stone-700">
              <li>Danh sách Đoàn sinh theo Đội, Chúng, Đàn và Đoàn.</li>
              <li>Nhập danh sách từ file Excel hoặc CSV.</li>
              <li>Phân quyền theo chức vụ của Huynh trưởng.</li>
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
          <h2 class={h2}>Ai dùng</h2>
          <p class="mt-3 text-stone-700">
            Huynh trưởng của đơn vị. Đoàn sinh và phụ huynh không cần đăng nhập.
          </p>
        </section>

        <section class="mt-12">
          <h2 class={h2}>Dữ liệu của đơn vị</h2>
          <p class="mt-3 text-stone-700">
            Mỗi đơn vị có dữ liệu riêng, đơn vị khác không thấy. Chỉ Huynh trưởng của đơn vị xem
            được.
          </p>
          <p class="mt-3">
            <a
              href="/dieu-khoan"
              class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
            >
              Điều khoản về dữ liệu
            </a>
          </p>
        </section>

        <section class="mt-12">
          <h2 class={h2}>Cách bắt đầu</h2>
          <div class={`${card} mt-3 space-y-3 text-stone-700`}>
            <p>
              <b>Đã có link của đơn vị:</b> mở link do Huynh trưởng khác gửi.
            </p>
            <p>
              <b>Chưa có đơn vị:</b> đăng nhập bằng Google, rồi tạo đơn vị.
            </p>
          </div>
        </section>

        <section class="mt-12 border-t border-stone-200 pt-6 text-base text-stone-600">
          <h2 class="text-xl font-bold text-stone-900">Về dự án</h2>
          <p class="mt-2">Áo Lam là dự án cộng đồng do tình nguyện viên vận hành, miễn phí.</p>
          <p class="mt-2">Mã nguồn mở:</p>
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
