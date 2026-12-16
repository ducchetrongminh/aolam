import { Hono } from "hono";
import type { Child } from "hono/jsx";
import type { AppEnv } from "./auth";
import { Layout } from "./layout";

export const REPO_URL = "https://github.com/ducchetrongminh/aolam";

const TITLE = "Áo Lam: giữ danh sách và sổ sách cho đơn vị Gia Đình Phật Tử";
const DESCRIPTION =
  "Áo Lam giúp Huynh trưởng giữ danh sách Đoàn sinh, điểm danh, tài sản và hồ sơ của đơn vị. Miễn phí, do cộng đồng làm ra.";

const footLink =
  "inline-flex min-h-12 items-center text-base text-stone-300 underline-offset-4 hover:text-white hover:underline";
const h2 =
  "text-balance text-3xl font-extrabold leading-tight tracking-tight text-stone-900 md:text-4xl";
const wrap = "mx-auto w-full max-w-6xl px-4 md:px-8";
const btn =
  "inline-flex min-h-12 items-center justify-center rounded-xl px-6 text-base font-semibold transition-colors";
const btnOnGreen = `${btn} bg-white text-brand-800 shadow-sm hover:bg-brand-50`;
const btnGhostOnGreen = `${btn} border border-white/60 text-white hover:bg-white/10`;
const btnGreen = `${btn} bg-brand-700 text-white hover:bg-brand-800`;
const btnGoogle = `${btn} gap-3 border border-stone-300 bg-white text-stone-900 shadow-sm hover:bg-stone-50`;

// Google's "G" (four colours), kept inline: no outside image (spec 004).
const GoogleG = () => (
  <svg viewBox="0 0 48 48" class="size-5 flex-none" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

// Line icons, 24px grid, drawn by `currentColor`; decorative (the card title says it).
const Icon = (p: { paths: string[] }) => (
  <svg
    viewBox="0 0 24 24"
    class="size-6"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {p.paths.map((d) => (
      <path d={d} />
    ))}
  </svg>
);

const TONES = {
  green: { card: "bg-brand-50", chip: "bg-brand-100 text-brand-800" },
  sky: { card: "bg-sky-50", chip: "bg-sky-100 text-sky-900" },
  amber: { card: "bg-amber-50", chip: "bg-amber-100 text-amber-900" },
  rose: { card: "bg-rose-50", chip: "bg-rose-100 text-rose-900" },
  stone: { card: "bg-stone-100", chip: "bg-stone-200 text-stone-900" },
} as const;

const Feature = (p: {
  wide?: boolean;
  tone: keyof typeof TONES;
  paths: string[];
  title: string;
  children: Child;
}) => (
  <li class={`rounded-3xl p-6 ${TONES[p.tone].card} ${p.wide ? "md:col-span-2" : ""}`}>
    <span class={`grid size-12 place-items-center rounded-2xl ${TONES[p.tone].chip}`}>
      <Icon paths={p.paths} />
    </span>
    <h3 class="mt-4 text-xl font-bold text-stone-900">{p.title}</h3>
    <p class="mt-2 text-base text-stone-700">{p.children}</p>
  </li>
);

const Step = (p: { n: number; title: string; children: Child }) => (
  <li class="flex gap-4">
    <span class="grid size-12 flex-none place-items-center rounded-full bg-brand-700 text-xl font-extrabold text-white">
      {p.n}
    </span>
    <div>
      <h3 class="text-xl font-bold text-stone-900">{p.title}</h3>
      <p class="mt-1 text-base text-stone-700">{p.children}</p>
    </div>
  </li>
);

/**
 * Intro page (spec 004). Same content for everyone; only the main button depends on login. Reads
 * no unit data: nothing here may name or count a unit. Static: no script, no animation, no
 * outside image or font.
 */
export const home = new Hono<AppEnv>();

home.get("/", (c) => {
  const loggedIn = !!c.var.email;
  const origin = new URL(c.req.url).origin;
  const head = (
    <>
      <meta name="description" content={DESCRIPTION} />
      <meta property="og:type" content="website" />
      <meta property="og:locale" content="vi_VN" />
      <meta property="og:site_name" content="Áo Lam" />
      <meta property="og:title" content={TITLE} />
      <meta property="og:description" content={DESCRIPTION} />
      <meta property="og:url" content={`${origin}/`} />
      <meta property="og:image" content={`${origin}/img/og-ao-lam.png`} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Áo Lam, ứng dụng cho đơn vị Gia Đình Phật Tử" />
      <meta name="twitter:card" content="summary_large_image" />
    </>
  );
  return c.html(
    <Layout title="Trang chủ" loggedIn={loggedIn} bleed head={head}>
      <section class="relative overflow-hidden bg-linear-to-br from-brand-800 to-brand-700 text-white">
        <div
          aria-hidden="true"
          class="pointer-events-none absolute -right-16 -top-10 size-96 bg-[url('/img/hoa-sen-chim.png')] bg-contain bg-center bg-no-repeat opacity-10 md:-right-10 md:size-[36rem]"
        />
        <div
          class={`${wrap} relative grid gap-10 py-10 md:grid-cols-[1.1fr_1fr] md:items-center md:py-20`}
        >
          <div>
            <h1 class="text-balance text-4xl font-extrabold leading-[1.1] tracking-tight md:text-6xl">
              Sổ sách của đơn vị, để Áo Lam lo
            </h1>
            <p class="mt-4 max-w-xl text-xl text-white/90">
              Anh chị Huynh trưởng giữ danh sách, điểm danh, tài sản và hồ sơ ở một chỗ, để còn thời
              gian cho các em.
            </p>
            <p class="mt-5 max-w-xl rounded-2xl border border-white/30 bg-white/10 p-4 text-base text-white">
              Áo Lam là ứng dụng do cộng đồng làm ra, không phải sản phẩm chính thức của Gia Đình
              Phật Tử.
            </p>
            <div class="mt-6 flex flex-col flex-wrap gap-3 md:flex-row">
              {loggedIn ? (
                <a href="/vao-don-vi" class={`${btnOnGreen} w-full md:w-auto`}>
                  Đơn vị của tôi
                </a>
              ) : (
                <>
                  <a href="/dang-nhap/google" class={`${btnGoogle} w-full md:w-auto`}>
                    <GoogleG />
                    Đăng nhập bằng Google
                  </a>
                  <a href="/dang-ky" class={`${btnOnGreen} w-full md:w-auto`}>
                    Đăng ký tài khoản
                  </a>
                  <a href="/dang-nhap" class={`${btnGhostOnGreen} w-full md:w-auto`}>
                    Đăng nhập bằng email
                  </a>
                </>
              )}
              <a href="/huong-dan" class={`${btnGhostOnGreen} w-full md:w-auto`}>
                Hướng dẫn sử dụng
              </a>
            </div>
          </div>
          <picture class="block">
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
              class="mx-auto h-auto w-full max-w-xs rounded-3xl border-4 border-white/90 shadow-2xl md:max-w-none md:rotate-2"
            />
          </picture>
        </div>
      </section>

      <section id="tinh-nang" class={`${wrap} scroll-mt-4 py-14 md:py-20`}>
        <h2 class={`${h2} max-w-2xl`}>Mọi việc của đơn vị, trong tầm tay</h2>
        <p class="mt-3 max-w-2xl text-lg text-stone-700">
          Từ danh sách Đoàn sinh đến điểm danh, tài sản và hồ sơ: mọi thứ ở một chỗ.
        </p>
        <ul class="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <li class="flex flex-col rounded-3xl bg-violet-950 p-6 text-white md:col-span-2 lg:row-span-2 lg:p-8">
            <span class="grid size-12 place-items-center rounded-2xl bg-violet-200 text-violet-950">
              <Icon
                paths={[
                  "M12 3l1.9 4.6L18.5 9.5 13.9 11.4 12 16l-1.9-4.6L5.5 9.5l4.6-1.9z",
                  "M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z",
                ]}
              />
            </span>
            <h3 class="mt-4 text-2xl font-bold">Nhờ trợ lý AI làm giúp</h3>
            <p class="mt-2 max-w-xl text-base text-violet-100">
              Dùng ChatGPT, Claude hoặc Gemini của chính anh chị. Nói bằng tiếng Việt thường, trợ lý
              xem trước việc sẽ làm, anh chị đọc rồi bấm xác nhận thì mới lưu.
            </p>
            <div class="mt-auto space-y-2 pt-6 text-base">
              <p class="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-violet-200 px-4 py-2 text-violet-950">
                Nhập giúp tôi file danh sách Đoàn sinh này vào đơn vị.
              </p>
              <p class="w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-violet-900 px-4 py-2 text-white">
                Tôi đã xem trước danh sách. Anh chị kiểm tra rồi xác nhận, tôi mới lưu.
              </p>
            </div>
          </li>
          <Feature
            tone="green"
            title="Danh sách Đoàn sinh và Huynh trưởng"
            paths={[
              "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20",
              "M10 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
              "M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35",
              "M15.5 5.2a3.5 3.5 0 0 1 0 6.6",
            ]}
          >
            Xem theo Đội, Chúng, Đàn và Đoàn. Tìm một em chỉ mất vài giây.
          </Feature>
          <Feature
            tone="sky"
            title="Nhập từ Excel hoặc CSV"
            paths={[
              "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z",
              "M14 3v5h5",
              "M9 13h6M9 17h6",
            ]}
          >
            Danh sách có sẵn đưa vào một lần, khỏi gõ lại từng em. Xem trước rồi mới lưu.
          </Feature>
          <Feature
            tone="amber"
            title="Điểm danh hằng tuần và hoạt động"
            paths={["M9 11l3 3 7-7", "M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"]}
          >
            Ghi sĩ số mỗi tuần, điểm danh từng em, theo dõi các buổi sinh hoạt và trại.
          </Feature>
          <Feature
            tone="rose"
            title="Khí mãnh của đơn vị"
            paths={["M21 8l-9-5-9 5 9 5z", "M3 8v8l9 5 9-5V8", "M12 13v8"]}
          >
            Biết đơn vị đang có gì, số lượng bao nhiêu, ai giữ.
          </Feature>
          <Feature
            tone="sky"
            title="Lưu tệp trên Google Drive"
            paths={["M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9z"]}
          >
            Hồ sơ, ảnh, giấy tờ nằm trong Drive của đơn vị, sắp theo từng em và từng việc.
          </Feature>
          <Feature
            tone="green"
            title="Xuất hồ sơ và dữ liệu"
            paths={["M12 4v11", "M7.5 10.5L12 15l4.5-4.5", "M5 19h14"]}
          >
            Lấy ra file hồ sơ từng người hoặc toàn bộ dữ liệu đơn vị bất cứ lúc nào.
          </Feature>
          <Feature
            wide
            tone="stone"
            title="Phân quyền theo chức vụ"
            paths={["M12 3l8 3v5.5c0 4.5-3.2 8.2-8 9.5-4.8-1.3-8-5-8-9.5V6z", "M9 12l2 2 4-4"]}
          >
            Mỗi Huynh trưởng chỉ thấy và sửa phần việc của mình.
          </Feature>
        </ul>
      </section>

      <section id="bat-dau" class="scroll-mt-4 bg-brand-50 py-14 md:py-20">
        <div class={`${wrap} grid gap-10 md:grid-cols-2 md:items-center`}>
          <div>
            <h2 class={h2}>Dữ liệu của đơn vị, chỉ của đơn vị</h2>
            <p class="mt-4 text-lg text-stone-700">
              Mỗi đơn vị có dữ liệu riêng, đơn vị khác không xem được. Chỉ Huynh trưởng của đơn vị
              mới mở được. Các em Đoàn sinh và quý phụ huynh không cần đăng nhập.
            </p>
            <a
              href="/dieu-khoan"
              class="mt-3 inline-flex min-h-12 items-center text-lg font-semibold text-brand-800 underline"
            >
              Đọc điều khoản về dữ liệu
            </a>
          </div>
          <div class="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-brand-100 md:p-8">
            <h3 class="text-2xl font-bold text-stone-900">Bắt đầu thế nào</h3>
            <ol class="mt-5 space-y-5">
              <Step n={1} title="Đã có link của đơn vị">
                Anh chị mở link do Huynh trưởng khác gửi, đăng nhập bằng Google.
              </Step>
              <Step n={2} title="Chưa có đơn vị">
                Anh chị đăng nhập bằng Google, rồi tạo đơn vị mới.
              </Step>
              <Step n={3} title="Đưa danh sách vào">
                Nhập file Excel có sẵn, hoặc nhờ trợ lý AI làm giúp.
              </Step>
            </ol>
            <div class="mt-6 flex flex-col flex-wrap gap-3 md:flex-row">
              {loggedIn ? (
                <a href="/vao-don-vi" class={`${btnGreen} w-full md:w-auto`}>
                  Đơn vị của tôi
                </a>
              ) : (
                <>
                  <a href="/dang-nhap/google" class={`${btnGoogle} w-full md:w-auto`}>
                    <GoogleG />
                    Đăng nhập bằng Google
                  </a>
                  <a href="/dang-ky" class={`${btnGreen} w-full md:w-auto`}>
                    Đăng ký tài khoản
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer class="bg-stone-900 text-stone-300">
        <div
          class={`${wrap} grid grid-cols-2 gap-x-6 gap-y-8 py-12 md:grid-cols-[2fr_1fr_1fr_1fr] md:gap-10`}
        >
          <div class="col-span-2 md:col-span-1">
            <p class="text-2xl font-extrabold text-white">Áo Lam</p>
            <p class="mt-3 max-w-sm text-base">
              Dự án của cộng đồng, do các bạn tình nguyện vận hành, miễn phí.
            </p>
            <p class="mt-3 max-w-sm text-base">
              Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.
            </p>
          </div>
          <nav aria-label="Sử dụng">
            <h2 class="text-base font-bold text-white">Sử dụng</h2>
            <ul class="mt-2">
              <li>
                <a href="#tinh-nang" class={footLink}>
                  Tính năng
                </a>
              </li>
              <li>
                <a href="#bat-dau" class={footLink}>
                  Bắt đầu thế nào
                </a>
              </li>
              <li>
                <a href="/huong-dan" class={footLink}>
                  Hướng dẫn sử dụng
                </a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Dữ liệu">
            <h2 class="text-base font-bold text-white">Dữ liệu</h2>
            <ul class="mt-2">
              <li>
                <a href="/dieu-khoan" class={footLink}>
                  Điều khoản về dữ liệu
                </a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Dự án">
            <h2 class="text-base font-bold text-white">Dự án</h2>
            <ul class="mt-2">
              <li>
                <a href={REPO_URL} class={footLink}>
                  Mã nguồn mở
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </Layout>,
  );
});
