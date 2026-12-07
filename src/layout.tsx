import type { Child } from "hono/jsx";

const btn = "inline-flex min-h-11 items-center rounded px-3";

/**
 * Shared mobile layout: 360px-first, one column, large tap targets (constitution IX).
 * `unitName` is the open unit (shown first on every unit page); `loggedIn` adds the menu.
 */
export function Layout(props: {
  title: string;
  unitName?: string;
  loggedIn?: boolean;
  children?: Child;
}) {
  return (
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title} · Áo Lam</title>
        <link rel="stylesheet" href="/app.css" />
      </head>
      <body class="min-h-screen bg-amber-50 text-lg text-stone-900 flex flex-col">
        <header class="bg-sky-800 px-4 py-2 text-white">
          <div class="font-bold min-h-11 flex items-center">{props.unitName ?? "Áo Lam"}</div>
          {props.loggedIn && (
            <nav class="flex flex-wrap items-center gap-2 text-base">
              <a href="/don-vi-cua-toi" class={`${btn} underline`}>
                Đơn vị của tôi
              </a>
              <form method="post" action="/dang-xuat">
                <button type="submit" class={`${btn} underline`}>
                  Đăng xuất
                </button>
              </form>
            </nav>
          )}
        </header>
        <main class="mx-auto w-full max-w-xl flex-1 px-4 py-6">{props.children}</main>
        <footer class="px-4 py-4 text-center text-sm text-stone-600">
          Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.
        </footer>
      </body>
    </html>
  );
}
