import { getContext } from "hono/context-storage";
import type { Child } from "hono/jsx";
import { COLLECTOR } from "./feedback-collector";

// Shared look (PO: bright, clean, minimal, green). Everything is at least 48px tall: users
// are of all ages, mostly on phones (constitution IX).
const base =
  "inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-base font-semibold transition-colors md:min-h-12";
export const btnPrimary = `${base} bg-brand-700 text-white hover:bg-brand-800`;
export const btnSecondary = `${base} border border-stone-300 bg-white text-stone-800 hover:bg-stone-50`;
export const btnOutline = `${base} border border-brand-700 bg-white text-brand-700 hover:bg-brand-50`;
// Irreversible actions only (deleting a person); everything else is green or plain.
export const btnDanger = `${base} bg-red-700 text-white hover:bg-red-800`;
export const card = "rounded-2xl border border-stone-200 bg-white p-5 shadow-sm";
// Result of the step the person just took, shown on the page they land on.
export const banner =
  "mt-5 rounded-2xl border border-brand-600/40 bg-brand-50 p-4 text-base text-stone-800";
export const notice =
  "rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800";
export const success = "rounded-2xl bg-brand-100 p-4 text-base text-stone-900";

export const noticeOk =
  "rounded-2xl border border-brand-100 bg-brand-50 p-4 text-base text-stone-800";

const navLink =
  "inline-flex min-h-12 items-center rounded-xl px-1.5 text-stone-700 hover:bg-stone-100 md:px-3";
const menuItem =
  "flex min-h-12 items-center rounded-lg px-3 text-left text-base font-medium text-stone-800 hover:bg-stone-100";

// Closes the header's "Khác" menu on a click outside it or on Escape (spec 010).
const CLOSE_MENU = `(function(){var d=document.getElementById("more-menu");if(!d)return;
document.addEventListener("click",function(e){if(d.open&&!d.contains(e.target))d.open=false});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&d.open){d.open=false;d.querySelector("summary").focus()}});
})();`;

// A text link that is still a 44px+ tap target.
export const linkBtn =
  "inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl px-3 text-base font-semibold text-brand-700 underline";
export const input =
  "mt-1 block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base";
export const Field = (p: {
  id: string;
  label: Child;
  error?: string;
  hint?: string;
  children: unknown;
}) => (
  <div class="mt-5">
    <label for={p.id} class="block font-semibold">
      {p.label}
      {p.hint && <span class="block text-sm font-normal text-stone-500">{p.hint}</span>}
    </label>
    {p.children as never}
    {p.error && (
      <span role="alert" class="mt-1 block text-base font-normal text-red-700">
        {p.error}
      </span>
    )}
  </div>
);

/** A bold page title with an optional small line above it. */
// Person avatar (initials) and position label, the Atlassian patterns of skill `uiux`.
const initials = (n: string) => {
  const w = n.trim().split(/\s+/);
  return ((w[0]?.[0] ?? "") + (w.length > 1 ? (w.at(-1)?.[0] ?? "") : "")).toUpperCase();
};
export const Avatar = (p: { name: string; size?: "md" | "lg"; muted?: boolean }) => (
  <span
    aria-hidden="true"
    class={`grid flex-none place-items-center rounded-full font-bold text-white ${
      p.size === "lg" ? "h-14 w-14 text-xl" : "h-12 w-12"
    } ${p.muted ? "bg-stone-400" : "bg-brand-700"}`}
  >
    {initials(p.name)}
  </span>
);
export const lozenge =
  "inline-block rounded-md bg-brand-100 px-2.5 py-1 text-base font-semibold text-brand-800";

// One row per destination on a hub page, with a count badge when something waits (skill `uiux`).
export const NavRow = (p: { href: string; count?: number; children: Child }) => (
  <a
    href={p.href}
    class="flex min-h-14 items-center gap-3 border-b border-stone-200 px-1 py-4 text-lg font-semibold hover:bg-stone-50"
  >
    {p.children}
    {p.count ? (
      <span class="min-w-7 rounded-full bg-brand-700 px-2.5 py-0.5 text-center text-base font-bold text-white">
        {p.count}
      </span>
    ) : null}
    <span aria-hidden="true" class="ml-auto text-2xl text-stone-500">
      ›
    </span>
  </a>
);

/** The "Do AI" mark (spec 017 W5): shown beside the title of a record an AI created or changed lately. */
export const AiMark = () => (
  <span
    class="ml-2 inline-block rounded-md bg-violet-100 px-2 py-0.5 align-middle text-base font-semibold text-violet-900"
    title="Dòng này do AI tạo hoặc sửa trong 30 ngày qua, sau khi một Huynh trưởng xác nhận"
  >
    Do AI
  </span>
);

export const PageTitle = (p: {
  eyebrow?: string;
  plain?: boolean;
  ai?: boolean;
  children?: Child;
}) => (
  <div>
    {p.eyebrow && (
      <p class={`text-sm font-semibold text-brand-700 ${p.plain ? "" : "uppercase tracking-wide"}`}>
        {p.eyebrow}
      </p>
    )}
    <h1 class="text-3xl font-bold leading-tight tracking-tight md:text-4xl text-stone-900">
      {p.children}
      {p.ai && <AiMark />}
    </h1>
  </div>
);

/**
 * Shared mobile layout: 360px-first, one column. `loggedIn` adds the menu. Unit pages put the
 * unit's name in their title (`PageTitle`), the first thing on the page.
 */
// The unit whose page is being rendered (set by `unitGuard`), for the header; none elsewhere.
function currentUnit(): { id: number; name: string } | undefined {
  try {
    const u = (getContext().var as { unit?: { unitId: number; unitName: string } }).unit;
    return u && { id: u.unitId, name: u.unitName };
  } catch {
    return undefined; // no request context (unit tests of a view)
  }
}

function isStaging(): boolean {
  try {
    return (getContext().var as { env?: { APP_ENV?: string } }).env?.APP_ENV === "staging";
  } catch {
    return false;
  }
}

export function Layout(props: {
  title: string;
  loggedIn?: boolean;
  footer?: boolean;
  wide?: boolean; // tables use the full width
  bleed?: boolean; // the page draws its own full-width sections (intro home, spec 004)
  head?: Child; // extra <head> tags (share-preview meta of the intro home)
  children?: Child;
}) {
  const unit = props.loggedIn ? currentUnit() : undefined;
  const staging = isStaging();
  return (
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#ffffff" />
        {staging && <meta name="robots" content="noindex, nofollow" />}
        <title>{props.title} · Áo Lam</title>
        <link rel="stylesheet" href="/app.css" />
        {props.head}
      </head>
      <body class="flex min-h-screen flex-col bg-white text-lg text-stone-900 antialiased">
        <header class="border-b border-stone-200">
          <div class="flex w-full flex-wrap items-center gap-x-1 px-3 py-2 md:gap-x-2 md:px-8">
            <a
              href={unit ? `/don-vi/${unit.id}` : "/"}
              class="mr-auto inline-flex min-h-12 min-w-0 items-center gap-2 pr-1 text-lg font-bold text-brand-700"
            >
              <span
                class="hidden size-3 flex-none rounded-full bg-brand-600 md:inline-block"
                aria-hidden="true"
              />
              <span class="truncate">{unit ? unit.name : "Áo Lam"}</span>
              {staging && (
                <span class="flex-none rounded-md border border-amber-400 bg-amber-100 px-2 py-0.5 text-xs font-bold tracking-wide text-amber-900">
                  STAGING
                </span>
              )}
            </a>
            {props.loggedIn && (
              <nav class="flex items-center text-base font-medium md:gap-1">
                {!unit && (
                  <a href="/don-vi-cua-toi" class={navLink}>
                    Đơn vị
                  </a>
                )}
                <a href="/huong-dan" class={navLink}>
                  Hướng dẫn
                </a>
                {/* "Khác" keeps the header on one line on a phone (spec 010); closed by a click outside. */}
                <details id="more-menu" class="relative">
                  <summary
                    class={`${navLink} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                  >
                    Khác ▾
                  </summary>
                  <div class="absolute right-0 top-12 z-10 min-w-44 rounded-xl border border-stone-300 bg-white p-1 shadow-lg">
                    {unit && (
                      <>
                        <a href="/don-vi-cua-toi" class={menuItem}>
                          Đơn vị của tôi
                        </a>
                        <a href="/" class={menuItem}>
                          Về dự án
                        </a>
                      </>
                    )}
                    <a href="/ung-ho" class={menuItem}>
                      Ủng hộ
                    </a>
                    <a href="/gop-y" id="feedback-link" class={menuItem}>
                      Góp ý
                    </a>
                    <form method="post" action="/dang-xuat">
                      <button type="submit" class={`${menuItem} w-full`}>
                        Đăng xuất
                      </button>
                    </form>
                  </div>
                </details>
              </nav>
            )}
          </div>
        </header>
        <main
          class={
            props.bleed
              ? "w-full flex-1"
              : `mx-auto w-full ${props.wide ? "max-w-none" : "max-w-4xl"} flex-1 px-4 py-8 md:px-8 md:py-14`
          }
        >
          {props.children}
        </main>
        {props.loggedIn && <script dangerouslySetInnerHTML={{ __html: COLLECTOR }} />}
        {props.loggedIn && <script dangerouslySetInnerHTML={{ __html: CLOSE_MENU }} />}
        {props.footer && (
          <footer class="border-t border-stone-200 px-4 py-5 text-center text-sm text-stone-500">
            <a
              href="/huong-dan"
              class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
            >
              Hướng dẫn sử dụng
            </a>{" "}
            ·{" "}
            <a
              href="/ung-ho"
              class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
            >
              Ủng hộ
            </a>
            <p>Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.</p>
          </footer>
        )}
      </body>
    </html>
  );
}
