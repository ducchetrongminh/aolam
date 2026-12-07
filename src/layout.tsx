import type { Child } from "hono/jsx";

/** Shared mobile layout: 360px-first, one column, large tap targets (constitution IX). */
export function Layout(props: { title: string; unitName?: string; children?: Child }) {
  return (
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title} · Áo Lam</title>
        <link rel="stylesheet" href="/app.css" />
      </head>
      <body class="min-h-screen bg-amber-50 text-lg text-stone-900 flex flex-col">
        <header class="bg-sky-800 px-4 py-3 text-white">
          <a href="/" class="inline-flex min-h-11 items-center font-bold">
            {props.unitName ?? "Áo Lam"}
          </a>
        </header>
        <main class="mx-auto w-full max-w-xl flex-1 px-4 py-6">{props.children}</main>
        <footer class="px-4 py-4 text-center text-sm text-stone-600">
          Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.
        </footer>
      </body>
    </html>
  );
}
