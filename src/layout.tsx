import { getContext } from "hono/context-storage";
import type { Child } from "hono/jsx";
import { COLLECTOR } from "./feedback-collector";

// Shared look (PO: bright, clean, minimal, green). Everything is at least 48px tall: users
// are of all ages, mostly on phones (constitution IX).
const base =
  "inline-flex min-h-10 items-center justify-center text-center rounded-xl px-4 text-sm font-semibold transition-colors md:min-h-10";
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
  "inline-flex min-h-10 items-center justify-center text-center whitespace-nowrap rounded-xl px-2 text-sm text-stone-700 hover:bg-stone-100 md:px-2.5";
const menuItem =
  "flex min-h-10 items-center rounded-lg px-3 text-left text-sm font-medium text-stone-800 hover:bg-stone-100";

// Closes the header's "Khác", "Chế độ", and Tu học level menus on a click outside or on Escape (spec 010).
const CLOSE_MENU = `(function(){var menus=["more-menu","scope-menu","level-menu"].map(function(id){return document.getElementById(id)}).filter(Boolean);if(!menus.length)return;
document.addEventListener("click",function(e){menus.forEach(function(d){if(d.open&&!d.contains(e.target))d.open=false})});
document.addEventListener("keydown",function(e){if(e.key==="Escape")menus.forEach(function(d){if(d.open){d.open=false;d.querySelector("summary").focus()}})});
})();`;

// A text link that is still a 44px+ tap target.
export const linkBtn =
  "inline-flex min-h-10 min-w-10 items-center justify-center text-center rounded-xl px-2.5 text-sm font-semibold text-brand-700 underline";
export const input =
  "mt-1 block min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base";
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
  "inline-block rounded-md bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800";

// One row per destination on a hub page, with a count badge when something waits (skill `uiux`).
export const NavRow = (p: { href: string; count?: number; children: Child }) => (
  <a
    href={p.href}
    class="flex min-h-12 items-center gap-3 border-b border-stone-200 px-1 py-3 text-base font-semibold hover:bg-stone-50"
  >
    {p.children}
    {p.count ? (
      <span class="min-w-6 rounded-full bg-brand-700 px-2 py-0.5 text-center text-xs font-bold text-white">
        {p.count}
      </span>
    ) : null}
    <span aria-hidden="true" class="ml-auto text-xl text-stone-500">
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
type NavUnit = {
  id: number;
  name: string;
  isManager: boolean;
  isSecretary: boolean;
  isTreasurer: boolean;
  isLeadership: boolean;
  inChargeTroops: { id: number; name: string }[];
  allTroops: { id: number; name: string }[];
  activeTroop?: { id: number; name: string };
  pathname: string;
};

// The unit whose page is being rendered (set by `unitGuard`), for the header; none elsewhere.
function currentUnit(): NavUnit | undefined {
  try {
    const ctx = getContext();
    const u = (
      ctx.var as {
        unit?: {
          unitId: number;
          unitName: string;
          roles?: {
            isManager: boolean;
            isSecretary: boolean;
            isTreasurer: boolean;
            isLeadership: boolean;
          };
          inChargeTroops?: { id: number; name: string }[];
          allTroops?: { id: number; name: string }[];
          activeTroop?: { id: number; name: string };
        };
      }
    ).unit;
    if (!u) return undefined;
    return {
      id: u.unitId,
      name: u.unitName,
      isManager: u.roles?.isManager ?? false,
      isSecretary: u.roles?.isSecretary ?? false,
      isTreasurer: u.roles?.isTreasurer ?? false,
      isLeadership: u.roles?.isLeadership ?? false,
      inChargeTroops: u.inChargeTroops ?? [],
      allTroops: u.allTroops ?? [],
      activeTroop: u.activeTroop,
      pathname: new URL(ctx.req.url).pathname,
    };
  } catch {
    return undefined; // no request context (unit tests of a view)
  }
}

const BarIcon = (p: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    class="size-4 flex-none fill-none stroke-current stroke-[1.8]"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path d={p.d} />
  </svg>
);

type RoleNavItem = { label: string; href: string; active: boolean; icon: string };

const NAV_ICON = {
  home: "M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6.5h-5V21H4a1 1 0 01-1-1v-9.5z",
  members: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7",
  roll: "M5 12l4 4 10-10",
  study: "M4 19.5A2.5 2.5 0 016.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z",
  asset: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10",
  folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  registry: "M4 5h16M4 10h16M4 15h10M4 20h7",
  event: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM8 3v4M16 3v4M3 10h18",
  finance: "M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6",
} as const;

/**
 * Role-tailored navigation items matching the 7 GĐPT unit positions:
 * - Always starts with "Trang chủ" so every role can return to the common unit overview in 1 click.
 * - Thư ký: Sổ danh bộ, Văn thư, Hoạt động.
 * - Thủ quỹ: Khí mãnh tổng, Thu chi.
 * - Đoàn trưởng / Đoàn phó: Danh sách, Điểm danh, Tu học, Khí mãnh, Văn thư (scoped to their Đoàn).
 */
function roleNavItems(unit: NavUnit): RoleNavItem[] {
  const base = `/don-vi/${unit.id}`;
  const path = unit.pathname.replace(/\/+$/, "");
  const active = unit.activeTroop;
  const hasTroop = Boolean(unit.inChargeTroops.length > 0 && active);
  const troopQuery = active ? `?doan=${active.id}` : "";

  const items: RoleNavItem[] = [
    {
      label: "Trang chủ",
      href: `${base}/`,
      active: path === base,
      icon: NAV_ICON.home,
    },
  ];

  // Thư ký: Sổ danh bộ, Văn thư (đơn vị), Hoạt động
  if (unit.isSecretary) {
    items.push({
      label: "Sổ danh bộ",
      href: `${base}/so-danh-bo`,
      active: path.startsWith(`${base}/so-danh-bo`),
      icon: NAV_ICON.registry,
    });
    if (!hasTroop) {
      items.push({
        label: "Văn thư",
        href: `${base}/van-thu`,
        active: path.startsWith(`${base}/van-thu`),
        icon: NAV_ICON.folder,
      });
    }
    items.push({
      label: "Hoạt động",
      href: `${base}/hoat-dong`,
      active: path.startsWith(`${base}/hoat-dong`),
      icon: NAV_ICON.event,
    });
  }

  // Thủ quỹ: Khí mãnh tổng, Thu chi
  if (unit.isTreasurer) {
    if (!hasTroop) {
      items.push({
        label: "Khí mãnh tổng",
        href: `${base}/khi-manh`,
        active: path.startsWith(`${base}/khi-manh`),
        icon: NAV_ICON.asset,
      });
    }
    items.push({
      label: "Thu chi",
      href: `${base}/thu-chi`,
      active: path.startsWith(`${base}/thu-chi`),
      icon: NAV_ICON.finance,
    });
  }

  // Đoàn trưởng / Đoàn phó: 5 chức năng của Đoàn mình
  if (hasTroop && active) {
    items.push(
      {
        label: "Danh sách",
        href: `${base}/doan-sinh${troopQuery}`,
        active: path.startsWith(`${base}/doan-sinh`) && !path.endsWith("/tu-hoc"),
        icon: NAV_ICON.members,
      },
      {
        label: "Điểm danh",
        href: `${base}/diem-danh/doan/${active.id}`,
        active: path.startsWith(`${base}/diem-danh`),
        icon: NAV_ICON.roll,
      },
      {
        label: "Tu học",
        href: `${base}/tu-hoc${troopQuery}`,
        active: path.startsWith(`${base}/tu-hoc`) || path.endsWith("/tu-hoc"),
        icon: NAV_ICON.study,
      },
      {
        label: "Khí mãnh",
        href: `${base}/khi-manh${troopQuery}`,
        active: path.startsWith(`${base}/khi-manh`),
        icon: NAV_ICON.asset,
      },
      {
        label: "Văn thư",
        href: `${base}/van-thu${troopQuery}`,
        active: path.startsWith(`${base}/van-thu`),
        icon: NAV_ICON.folder,
      },
    );
  }

  return items;
}

const troopLabel = (name: string) => (/^Đoàn\b/i.test(name) ? name : `Đoàn ${name}`);

function ScopeMenuItems(p: { unit: NavUnit }) {
  const { unit } = p;
  const action = `/don-vi/${unit.id}/che-do`;
  return (
    <>
      {unit.inChargeTroops.map((t) => (
        <form method="post" action={action}>
          <input type="hidden" name="scope" value={String(t.id)} />
          <button type="submit" class={`${menuItem} w-full justify-between`}>
            <span>{troopLabel(t.name)}</span>
            {unit.activeTroop?.id === t.id && <span class="font-bold text-brand-700">✓</span>}
          </button>
        </form>
      ))}
    </>
  );
}

function ScopeSwitcher(p: { unit: NavUnit }) {
  const { unit } = p;
  // Shown ONLY when a Huynh trưởng manages 2+ Đoàn so they can pick which assigned Đoàn their bar opens.
  if (unit.inChargeTroops.length < 2) return null;
  const currentLabel = unit.activeTroop ? unit.activeTroop.name : "Chọn Đoàn";
  return (
    <details id="scope-menu" class="relative hidden md:block">
      <summary class="inline-flex min-h-9 cursor-pointer list-none items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-brand-600/40 bg-brand-50 px-3 text-center text-sm font-semibold text-brand-800 hover:bg-brand-100 [&::-webkit-details-marker]:hidden">
        <span>{currentLabel} ▾</span>
      </summary>
      <div class="absolute right-0 top-11 z-30 max-h-[70vh] min-w-52 overflow-y-auto rounded-xl border border-stone-300 bg-white p-1 shadow-lg">
        <p class="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
          Đoàn bạn quản lý
        </p>
        <ScopeMenuItems unit={unit} />
      </div>
    </details>
  );
}

function TroopLeaderDesktopBar(p: { items: RoleNavItem[] }) {
  const { items } = p;
  const compact = items.length > 6;
  return (
    <nav
      aria-label="Mục chính theo chức vụ"
      class="hidden md:order-3 md:flex md:w-full md:justify-center md:border-t md:border-stone-100 md:pt-1.5 lg:order-2 lg:w-auto lg:border-0 lg:pt-0 xl:justify-self-center"
    >
      <ul class="flex flex-wrap items-center justify-center gap-0.5 xl:gap-1">
        {items.map((item) => (
          <li class="flex-none">
            <a
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              class={`inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                compact ? "px-2 text-xs xl:px-2.5 xl:text-sm" : "px-2.5 text-sm xl:px-3 xl:text-base"
              } ${
                item.active
                  ? "bg-brand-50 font-bold text-brand-800 ring-1 ring-brand-600/30"
                  : "font-medium text-stone-700 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              <BarIcon d={item.icon} />
              <span>{item.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function TroopLeaderMobileBar(p: { items: RoleNavItem[] }) {
  const { items } = p;
  const gridCls =
    items.length === 2
      ? "grid grid-cols-2"
      : items.length === 3
        ? "grid grid-cols-3"
        : items.length === 4
          ? "grid grid-cols-4"
          : items.length === 5
            ? "grid grid-cols-5"
            : items.length === 6
              ? "grid grid-cols-6"
              : "flex overflow-x-auto";
  return (
    <nav
      aria-label="Thanh điều hướng dưới"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] backdrop-blur-sm pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul class={gridCls}>
        {items.map((item) => (
          <li class={items.length > 6 ? "min-w-[4.5rem] flex-none" : ""}>
            <a
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              class={`flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 px-1 py-1.5 text-center text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-700 ${
                item.active
                  ? "border-brand-700 bg-brand-50/70 font-bold text-brand-800"
                  : "border-transparent font-medium text-stone-600 hover:text-stone-900"
              }`}
            >
              <BarIcon d={item.icon} />
              <span class="truncate">{item.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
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
  const navItems = unit ? roleNavItems(unit) : [];
  const hasDesktopBar = Boolean(unit && navItems.length > 0);
  const hasMobileBar = Boolean(unit && navItems.length >= 2);
  const hasTroopBar = hasDesktopBar;
  const canSwitchScope = Boolean(unit && unit.inChargeTroops.length > 1);
  return (
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#ffffff" />
        <title>{props.title} · Áo Lam</title>
        <link rel="stylesheet" href="/app.css" />
        {props.head}
      </head>
      <body
        class={`flex min-h-screen flex-col bg-white text-base text-stone-900 antialiased ${
          hasMobileBar ? "pb-16 md:pb-0" : ""
        }`}
      >
        <header class="relative z-30 border-b border-stone-200 bg-white">
          <div
            class={`w-full px-3 py-2 md:px-6 lg:px-8 ${
              hasTroopBar
                ? "flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap xl:grid xl:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)]"
                : "flex flex-wrap items-center gap-x-1 md:gap-x-2"
            }`}
          >
            <a
              href={unit ? `/don-vi/${unit.id}` : "/"}
              class={`inline-flex min-h-12 min-w-0 items-center gap-2 pr-1 text-xl font-extrabold tracking-tight text-brand-700 md:text-2xl ${
                hasTroopBar ? "order-1 flex-none xl:justify-self-start" : "mr-auto"
              }`}
            >
              <span
                class="hidden size-3 flex-none rounded-full bg-brand-600 md:inline-block"
                aria-hidden="true"
              />
              <span class="truncate">{unit ? unit.name : "Áo Lam"}</span>
            </a>
            {hasDesktopBar && <TroopLeaderDesktopBar items={navItems} />}
            {props.loggedIn ? (
              <nav
                class={`flex items-center text-base font-medium md:gap-1 ${
                  hasTroopBar ? "order-2 flex-none lg:order-3 xl:justify-self-end" : ""
                }`}
              >
                {canSwitchScope && unit && <ScopeSwitcher unit={unit} />}
                {!unit && (
                  <a href="/don-vi-cua-toi" class={navLink}>
                    Đơn vị
                  </a>
                )}
                {!(hasTroopBar && canSwitchScope) && (
                  <a href="/huong-dan" class={navLink}>
                    Hướng dẫn
                  </a>
                )}
                {/* "Khác" keeps the header on one line on a phone (spec 010); closed by a click outside. */}
                <details id="more-menu" class="relative">
                  <summary
                    class={`${navLink} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                  >
                    Khác ▾
                  </summary>
                  <div class="absolute right-0 top-12 z-30 min-w-52 rounded-xl border border-stone-300 bg-white p-1 shadow-lg">
                    {canSwitchScope && unit && (
                      <div class="mb-1 border-b border-stone-200 pb-1">
                        <p class="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
                          Chuyển chế độ
                        </p>
                        <ScopeMenuItems unit={unit} />
                      </div>
                    )}
                    {hasTroopBar && canSwitchScope && (
                      <a href="/huong-dan" class={menuItem}>
                        Hướng dẫn
                      </a>
                    )}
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
            ) : (
              <nav class="flex items-center gap-1 text-base font-medium">
                <a href="/dang-nhap" class={navLink}>
                  Đăng nhập
                </a>
                <a
                  href="/dang-ky"
                  class="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-3.5 text-center text-base font-semibold text-white hover:bg-brand-800"
                >
                  Đăng ký
                </a>
              </nav>
            )}
          </div>
        </header>
        <main
          class={
            props.bleed
              ? "w-full flex-1"
              : `mx-auto w-full ${props.wide ? "max-w-none" : "max-w-4xl"} flex-1 px-4 py-6 md:px-8 md:py-8`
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
            </a>
            <p>Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.</p>
          </footer>
        )}
        {hasMobileBar && <TroopLeaderMobileBar items={navItems} />}
      </body>
    </html>
  );
}
