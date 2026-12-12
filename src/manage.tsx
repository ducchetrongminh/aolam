import { Hono } from "hono";
import { Layout, PageTitle } from "./layout";
import { pendingCount } from "./requests";
import type { UnitEnv } from "./unit";

// Quản lý đơn vị (spec 015): the things used rarely, gathered in one place and grouped. Every
// Huynh trưởng may open it; a row they may not use is hidden, with a line saying why. Hiding is
// only courtesy: every target page keeps its own role check (`managersOnly`, ADR 0006).

export const manageRoutes = new Hono<UnitEnv>();

type Item = { href: string; title: string; desc: string; count?: number; danger?: boolean };

const Row = (p: Item) => (
  <a
    href={p.href}
    class="flex min-h-16 items-center gap-3 border-b border-stone-200 px-4 py-3 last:border-b-0 hover:bg-brand-50"
  >
    <span class="min-w-0 flex-1">
      <span class={`block text-lg font-semibold ${p.danger ? "text-red-700" : ""}`}>{p.title}</span>
      <span class="block text-base text-stone-600">{p.desc}</span>
    </span>
    {p.count ? (
      <span class="min-w-7 rounded-full bg-brand-700 px-2.5 py-0.5 text-center text-base font-bold text-white">
        {p.count}
      </span>
    ) : null}
    <span aria-hidden="true" class="text-2xl text-stone-500">
      ›
    </span>
  </a>
);

const Group = (p: { title: string; items: Item[] }) =>
  p.items.length === 0 ? null : (
    <section class="mt-8 md:max-w-xl">
      <h2 class="text-xl font-bold">{p.title}</h2>
      <div class="mt-2 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {p.items.map((i) => (
          <Row {...i} />
        ))}
      </div>
    </section>
  );

manageRoutes.get("/don-vi/:unit/quan-ly", async (c) => {
  const u = c.var.unit;
  const base = `/don-vi/${u.unitId}`;
  const manager = u.roles.isManager;
  const pending = manager ? await pendingCount(u.tx) : 0;
  const org: Item[] = [
    ...(manager
      ? [
          {
            href: `${base}/thong-tin`,
            title: "Thông tin đơn vị",
            desc: "Tên, tự viện, giới thiệu, ngày sinh hoạt",
          },
        ]
      : []),
    {
      href: `${base}/doan`,
      title: "Đoàn / Đội / Chúng / Đàn",
      desc: "Danh sách và người phụ trách",
    },
  ];
  const people: Item[] = manager
    ? [
        { href: `${base}/moi`, title: "Mời Huynh trưởng", desc: "Gửi link cho người mới" },
        {
          href: `${base}/yeu-cau`,
          title: "Yêu cầu tham gia",
          desc: pending > 0 ? `${pending} người đang chờ duyệt` : "Duyệt người xin vào",
          count: pending,
        },
        { href: `${base}/nhap-doan-sinh`, title: "Nhập Đoàn sinh từ file", desc: "Excel hoặc CSV" },
        {
          href: `${base}/ket-noi-ai`,
          title: "Kết nối AI",
          desc: "Cho Claude, ChatGPT, Gemini nhập danh sách giúp",
        },
      ]
    : [];
  const data: Item[] = [
    { href: `${base}/drive`, title: "Liên kết Google Drive", desc: "Nơi lưu tệp của đơn vị" },
    ...(manager
      ? [
          { href: `${base}/xuat-du-lieu`, title: "Xuất dữ liệu đơn vị", desc: "Tải về toàn bộ" },
          {
            href: `${base}/xoa`,
            title: "Xóa đơn vị",
            desc: "Có thời gian chờ để đổi ý",
            danger: true,
          },
        ]
      : []),
  ];
  const me: Item[] = [
    { href: `${base}/roi`, title: "Rời đơn vị", desc: "Bạn không còn vào được đơn vị này" },
  ];
  return c.html(
    <Layout title="Quản lý đơn vị" loggedIn>
      <a
        href={`${base}/`}
        class="-ml-1 inline-flex min-h-12 items-center text-base font-semibold text-brand-700"
      >
        ‹ {u.unitName}
      </a>
      <PageTitle>Quản lý đơn vị</PageTitle>
      <Group title="Tổ chức" items={org} />
      <Group title="Nhân sự" items={people} />
      <Group title="Dữ liệu" items={data} />
      <Group title="Cá nhân" items={me} />
      {!manager && (
        <p class="mt-6 text-base text-stone-600 md:max-w-xl">
          Thông tin đơn vị, mời Huynh trưởng, duyệt yêu cầu, nhập file, xuất và xóa dữ liệu: chỉ
          người quản lý dùng. Hãy hỏi Thường vụ của đơn vị.
        </p>
      )}
    </Layout>,
  );
});
