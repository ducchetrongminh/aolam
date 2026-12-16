import { dateRange, KIND_LABEL } from "./activity-rules";
import { btnPrimary, notice } from "./layout";
import { LineChart } from "./line-chart";
import type { HomeData } from "./unit-home";
import { dayMonth, introOf } from "./unit-home-rules";

// The unit home (spec 015): hero, four numbers, chart, Sắp tới, weekly tiles, Quản lý đơn vị.
// Numbers only, no names of Đoàn sinh (constitution VI). The look follows the PO-approved mock.

const WATERMARK = "bg-[url('/img/hoa-sen-chim.png')] bg-contain bg-center bg-no-repeat";
const link = "inline-flex min-h-12 items-center text-base font-semibold text-brand-700 underline";

const Hero = (p: { name: string; intro: string; roleBadge?: string }) => (
  <section class="relative overflow-hidden rounded-2xl bg-linear-to-br from-brand-800 to-brand-700 px-5 py-6 text-white md:px-8 md:py-8">
    <div
      aria-hidden="true"
      class={`pointer-events-none absolute -right-4 top-1/2 size-36 -translate-y-1/2 opacity-15 md:right-6 md:size-52 ${WATERMARK}`}
    />
    <h1 class="relative text-2xl font-bold leading-tight tracking-tight md:text-4xl">{p.name}</h1>
    {p.intro && <p class="relative mt-2 max-w-xl text-base text-white/90">{p.intro}</p>}
    {p.roleBadge && (
      <p class="relative mt-3 inline-flex items-center rounded-xl border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
        {p.roleBadge}
      </p>
    )}
  </section>
);

const Stat = (p: { value: string; label: string; sub?: string; accent?: boolean }) => (
  <div class="rounded-2xl border border-stone-200 bg-white px-4 pb-3 pt-3.5">
    <p class="text-3xl font-bold leading-none tracking-tight text-brand-700 tabular-nums">
      {p.value}
    </p>
    <p class="mt-1.5 text-base text-stone-600 max-[339px]:whitespace-normal md:whitespace-nowrap min-[340px]:whitespace-nowrap">
      {p.label}
    </p>
    {p.sub && (
      <p
        class={`mt-1 text-base font-semibold max-[339px]:whitespace-normal min-[340px]:whitespace-nowrap ${p.accent ? "text-brand-700" : "text-stone-600"}`}
      >
        {p.sub}
      </p>
    )}
  </div>
);

const Empty = (p: { title: string; text: string; href: string; cta: string }) => (
  <div class="mt-2">
    <p class="text-lg font-bold">{p.title}</p>
    <p class="mt-1 text-base text-stone-600">{p.text}</p>
    <a href={p.href} class={`${btnPrimary} mt-4`}>
      {p.cta}
    </a>
  </div>
);

const ChartCard = (p: { h: HomeData; base: string }) => {
  const { latest, series } = p.h;
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5">
      <h2 class="text-xl font-bold">
        Sĩ số và hiện diện{" "}
        <span class="ml-1 text-base font-medium text-stone-600">3 tháng gần nhất</span>
      </h2>
      {latest ? (
        <>
          <LineChart
            weeks={series.map((s) => s.week)}
            ariaLabel={`Sĩ số ${latest.enrolled}, hiện diện ${latest.present} (tuần ${dayMonth(latest.meetingOn ?? latest.week)}), 13 tuần gần nhất`}
            series={[
              {
                name: "Sĩ số",
                text: "text-brand-700",
                bg: "bg-brand-700",
                marker: "circle",
                values: series.map((s) => s.enrolled),
              },
              {
                name: "Hiện diện",
                text: "text-chart-2",
                bg: "bg-chart-2",
                marker: "diamond",
                values: series.map((s) => s.present),
              },
            ]}
          />
          <a href={`${p.base}/si-so/lich-su`} class={`${link} mt-2`}>
            Xem sĩ số từng tuần ›
          </a>
        </>
      ) : (
        <Empty
          title="Chưa có sĩ số tuần nào"
          text="Ghi sĩ số mỗi buổi sinh hoạt, biểu đồ sẽ hiện ở đây."
          href={`${p.base}/si-so/ghi`}
          cta="Ghi sĩ số tuần này"
        />
      )}
    </section>
  );
};

const UpcomingCard = (p: { h: HomeData; base: string; manager: boolean }) => (
  <section class="rounded-2xl border border-stone-200 bg-white p-5">
    <h2 class="text-xl font-bold">Sắp tới</h2>
    {p.h.upcoming.length === 0 ? (
      p.manager ? (
        <Empty
          title="Chưa có hoạt động sắp tới"
          text="Thêm trại, lễ hoặc khóa tu để cả Gia đình biết lịch."
          href={`${p.base}/hoat-dong/them`}
          cta="Thêm hoạt động"
        />
      ) : (
        <div class="mt-2">
          <p class="text-lg font-bold">Chưa có hoạt động sắp tới</p>
          <p class="mt-1 text-base text-stone-600">
            Khi Ban Thường vụ thêm trại, lễ hoặc khóa tu, lịch sẽ hiện ở đây.
          </p>
        </div>
      )
    ) : (
      <>
        <ul class="mt-3 space-y-3">
          {p.h.upcoming.map((a) => (
            <li class="flex items-center gap-3">
              <span
                class="grid size-16 flex-none place-items-center rounded-2xl border border-brand-100 bg-brand-50 text-center leading-tight text-brand-800"
                aria-hidden="true"
              >
                <span>
                  <span class="block text-2xl font-bold">{a.startsOn.slice(8, 10)}</span>
                  <span class="block text-base font-semibold">
                    Th{Number(a.startsOn.slice(5, 7))}
                  </span>
                </span>
              </span>
              <span class="min-w-0">
                <a
                  href={`${p.base}/hoat-dong/${a.id}`}
                  class="flex min-h-11 items-center text-lg font-semibold hover:underline"
                >
                  {a.name}
                  <span class="sr-only">, {dateRange(a.startsOn, a.endsOn)}</span>
                </a>
                <span class="mt-0.5 flex flex-wrap items-center gap-x-2 text-base text-stone-600">
                  <span class="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                    {KIND_LABEL[a.kind]}
                  </span>
                  {a.endsOn && a.endsOn !== a.startsOn && (
                    <span>{dateRange(a.startsOn, a.endsOn)}</span>
                  )}
                  {a.place && <span>{a.place}</span>}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <a href={`${p.base}/hoat-dong`} class={`${link} mt-2`}>
          Tất cả hoạt động ›
        </a>
      </>
    )}
  </section>
);

const icon = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    class="size-6 fill-none stroke-current stroke-[1.8]"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path d={d} />
  </svg>
);
const ICON = {
  headcount: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  roll: "M5 12l4 4 10-10",
  study: "M4 19.5A2.5 2.5 0 016.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z",
  folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  asset: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10",
  event: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM8 3v4M16 3v4M3 10h18",
  leaders:
    "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-4 3-6 7-6s7 2 7 6M17 5a3 3 0 010 6M22 20c0-3-2-5-5-5.5",
  members: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7",
  finance: "M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6",
  registry: "M4 5h16M4 10h16M4 15h10M4 20h7",
  manage:
    "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h0a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v0a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
};
const IconTile = (p: { d: string }) => (
  <span class="grid size-11 flex-none place-items-center rounded-xl bg-brand-100 text-brand-800">
    {icon(p.d)}
  </span>
);

const Tile = (p: { href: string; icon: string; title: string; sub: string }) => (
  <a
    href={p.href}
    class="flex min-h-28 flex-col gap-2.5 rounded-2xl border border-stone-200 bg-white p-4 hover:border-brand-600 hover:shadow-md"
  >
    <IconTile d={p.icon} />
    <span class="text-lg font-bold leading-tight">{p.title}</span>
    <span class="text-base text-stone-600">{p.sub}</span>
  </a>
);

export const HomePage = (p: {
  h: HomeData;
  base: string;
  name: string;
  intro: string | null;
  manager: boolean;
  isSecretary?: boolean;
  isTreasurer?: boolean;
  pending: number;
  alone: boolean;
  roleBadge?: string;
  inChargeTroops?: { id: number; name: string }[];
  allTroops?: { id: number; name: string }[];
  activeTroop?: { id: number; name: string };
  troopDoanSinhCount?: number;
}) => {
  const { h, base } = p;
  const troops = p.inChargeTroops ?? [];
  const l = h.latest;
  const isSecretary = p.isSecretary ?? p.manager;
  const isTreasurer = p.isTreasurer ?? false;

  return (
    <>
      <Hero name={p.name} intro={introOf(p.intro)} roleBadge={p.roleBadge} />

      {/* Đoàn trưởng / Đoàn phó: quick working bar for their own Đoàn right on Trang chủ */}
      {troops.length > 0 && p.activeTroop && (
        <section class="mt-4 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
          <div class="flex flex-col gap-3">
            <div>
              <h2 class="text-lg font-bold text-brand-900">
                Đoàn bạn quản lý: {p.activeTroop.name}
              </h2>
              <p class="mt-0.5 text-sm text-stone-700">
                Hiện có <strong class="text-stone-900">{p.troopDoanSinhCount ?? 0} em</strong> Đoàn
                sinh đang sinh hoạt. Bấm nhanh 5 mục quản lý Đoàn bên dưới hoặc trên thanh điều
                hướng; nút <strong>Trang chủ</strong> luôn đưa bạn về trang xem chung toàn đơn vị
                này.
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <a
                href={`${base}/doan-sinh?doan=${p.activeTroop.id}`}
                class={`${btnPrimary} whitespace-nowrap`}
              >
                Danh sách Đoàn
              </a>
              <a
                href={`${base}/diem-danh/doan/${p.activeTroop.id}`}
                class="inline-flex min-h-10 items-center justify-center text-center whitespace-nowrap rounded-xl border border-brand-600/40 bg-white px-3.5 text-sm font-semibold text-brand-800 hover:bg-brand-100"
              >
                Điểm danh tuần này
              </a>
              <a
                href={`${base}/tu-hoc?doan=${p.activeTroop.id}`}
                class="inline-flex min-h-10 items-center justify-center text-center whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Tu học
              </a>
              <a
                href={`${base}/khi-manh?doan=${p.activeTroop.id}`}
                class="inline-flex min-h-10 items-center justify-center text-center whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Khí mãnh Đoàn
              </a>
              <a
                href={`${base}/van-thu?doan=${p.activeTroop.id}`}
                class="inline-flex min-h-10 items-center justify-center text-center whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Văn thư Đoàn
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Thư ký: dedicated quick bar for Sổ danh bộ, Văn thư đơn vị, Hoạt động */}
      {isSecretary && (
        <div class="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-stone-50/80 px-4 py-3">
          <span class="text-sm font-semibold text-stone-700">Chuyên trách Thư ký:</span>
          <a
            href={`${base}/so-danh-bo`}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-brand-600/40 bg-white px-3 text-center text-sm font-semibold text-brand-800 hover:bg-brand-50"
          >
            Sổ danh bộ (ĐS & HT)
          </a>
          <a
            href={`${base}/van-thu`}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-center text-sm font-semibold text-stone-800 hover:bg-stone-100"
          >
            Văn thư đơn vị
          </a>
          <a
            href={`${base}/hoat-dong`}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-center text-sm font-semibold text-stone-800 hover:bg-stone-100"
          >
            Hoạt động quý / năm
          </a>
        </div>
      )}

      {/* Thủ quỹ: dedicated quick bar for Thu chi & Khí mãnh tổng */}
      {isTreasurer && (
        <div class="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-brand-200 bg-brand-50/50 px-4 py-3">
          <span class="text-sm font-semibold text-stone-700">Chuyên trách Thủ quỹ:</span>
          <a
            href={`${base}/thu-chi`}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-brand-600/40 bg-white px-3 text-center text-sm font-semibold text-brand-800 hover:bg-brand-100"
          >
            Thu chi (Quỹ hiện còn & Sự kiện)
          </a>
          <a
            href={`${base}/khi-manh`}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-center text-sm font-semibold text-stone-800 hover:bg-stone-100"
          >
            Khí mãnh tổng hợp đơn vị
          </a>
        </div>
      )}
      {p.alone && (
        <p class={`${notice} mt-4`} role="note">
          <strong>Cảnh báo.</strong> Đơn vị chỉ có một người quản lý. Nếu bạn mất quyền truy cập tài
          khoản, không ai quản lý được đơn vị.
          <a
            href={`${base}/huynh-truong`}
            class="flex min-h-12 items-center font-semibold text-amber-900 underline"
          >
            Gán thêm người quản lý
          </a>
        </p>
      )}
      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          value={String(h.total)}
          label="Sĩ số tổng"
          sub={h.newCount > 0 ? `▲ ${h.newCount} mới · 3 tháng` : undefined}
          accent
        />
        <Stat
          value={l ? String(l.present) : "—"}
          label={l?.meetingOn ? `Hiện diện ${dayMonth(l.meetingOn)}` : "Hiện diện"}
        />
        <Stat
          value={h.averageRate === null ? "—" : `${h.averageRate}%`}
          label="Hiện diện 3 tháng"
          sub={h.averageRate === null ? undefined : "trung bình"}
        />
        <Stat value={String(h.activitiesThisYear)} label={`Hoạt động ${h.year}`} />
      </div>
      <div class="mt-4 grid gap-4 md:grid-cols-[1.6fr_1fr]">
        <ChartCard h={h} base={base} />
        <UpcomingCard h={h} base={base} manager={p.manager} />
      </div>
      <h2 class="mb-3 mt-8 text-xl font-bold">Mục chung toàn đơn vị</h2>
      <nav class="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile
          href={`${base}/doan-sinh`}
          icon={ICON.members}
          title="Danh sách đoàn sinh"
          sub={`${h.doanSinh} em`}
        />
        <Tile
          href={`${base}/si-so`}
          icon={ICON.headcount}
          title="Sĩ số tuần này"
          sub="Sinh hoạt các Đoàn"
        />
        <Tile href={`${base}/diem-danh`} icon={ICON.roll} title="Điểm danh" sub="Theo từng Đoàn" />
        <Tile
          href={`${base}/khi-manh`}
          icon={ICON.asset}
          title="Khí mãnh"
          sub="Tổng hợp đơn vị & Đoàn"
        />
        <Tile
          href={`${base}/hoat-dong`}
          icon={ICON.event}
          title="Hoạt động"
          sub="Quý, năm & dự kiến"
        />
        <Tile
          href={`${base}/huynh-truong`}
          icon={ICON.leaders}
          title="Huynh trưởng"
          sub={`${h.huynhTruong} người`}
        />
        <Tile
          href={`${base}/tu-hoc`}
          icon={ICON.study}
          title="Tu học"
          sub="Chương trình các bậc"
        />
        <Tile
          href={`${base}/van-thu`}
          icon={ICON.folder}
          title="Văn thư"
          sub="Báo cáo, kế hoạch, công văn"
        />
        <Tile
          href={`${base}/tep`}
          icon={ICON.folder}
          title="Tệp"
          sub="Hình ảnh hoạt động, tài liệu"
        />
        <Tile
          href={`${base}/thu-chi`}
          icon={ICON.finance}
          title="Thu chi"
          sub="Quỹ hiện còn & sự kiện"
        />
        <Tile
          href={`${base}/so-danh-bo`}
          icon={ICON.registry}
          title="Sổ danh bộ"
          sub="Mã định danh ĐS & HT"
        />
      </nav>
      <a
        href={`${base}/quan-ly`}
        class="mt-3 flex min-h-16 items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 hover:border-brand-600 hover:shadow-md"
      >
        <IconTile d={ICON.manage} />
        <span class="min-w-0 flex-1">
          <span class="block text-lg font-bold">Quản lý đơn vị</span>
          <span class="block text-base text-stone-600">
            {p.manager
              ? p.pending > 0
                ? `${p.pending} người chờ duyệt · Thông tin · Đoàn · Mời Huynh trưởng`
                : "Thông tin · Đoàn · Mời Huynh trưởng · Nhập file"
              : "Đoàn · Rời đơn vị"}
          </span>
        </span>
        {p.pending > 0 && (
          <span class="min-w-7 rounded-full bg-brand-700 px-2.5 py-0.5 text-center text-base font-bold text-white">
            {p.pending}
          </span>
        )}
        <span aria-hidden="true" class="text-2xl text-stone-500">
          ›
        </span>
      </a>
    </>
  );
};
