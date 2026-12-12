import { Hono } from "hono";
import type { Child } from "hono/jsx";
import type { AppEnv } from "./auth";
import { GUIDE, type GuideArticle } from "./guide-content";
import { btnSecondary, Layout, lozenge, NavRow, PageTitle } from "./layout";

/**
 * User guide (spec 010): static, public like `/` and `/dieu-khoan`. No database, no unit data.
 * Content is `src/guide-content.ts`; adding an article needs nothing here.
 */
export const guide = new Hono<AppEnv>();

const UNOFFICIAL =
  "Áo Lam là ứng dụng do cộng đồng làm ra, không phải sản phẩm chính thức của Gia Đình Phật Tử.";

/** **bold** and [label](/path) in content text, as elements (never raw HTML). */
function inline(text: string): Child[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((part) => {
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <b>{bold[1]}</b>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link)
      return (
        <a href={link[2]} class="font-semibold text-brand-700 underline">
          {link[1]}
        </a>
      );
    return part;
  });
}

const note = "mt-8 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800";

guide.get("/huong-dan", (c) =>
  c.html(
    <Layout title="Hướng dẫn sử dụng" loggedIn={!!c.var.email}>
      <div class="md:max-w-4xl">
        <PageTitle>Hướng dẫn sử dụng</PageTitle>
        <div class="relative mt-4">
          <svg
            aria-hidden="true"
            class="absolute left-3.5 top-3.5 text-stone-500"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            id="guide-search"
            type="search"
            hidden
            aria-label="Tìm bài hướng dẫn"
            placeholder="Tìm bài hướng dẫn, ví dụ: Excel"
            class="block min-h-12 w-full rounded-xl border border-stone-300 bg-white pr-4 pl-11 text-base"
          />
        </div>
        <div id="guide-list" class="mt-4">
          {GUIDE.map((a) => (
            <div data-guide-row data-text={`${a.title} ${a.summary}`}>
              <NavRow href={`/huong-dan/${a.slug}`}>
                <span class="flex flex-col">
                  <span>{a.title}</span>
                  <span class="text-base font-normal text-stone-600">{a.summary}</span>
                </span>
              </NavRow>
            </div>
          ))}
        </div>
        <p id="guide-none" hidden class="mt-4 text-stone-700">
          <b>Không có bài nào khớp.</b> Thử chữ khác, hoặc{" "}
          <a href="/gop-y" class="font-semibold text-brand-700 underline">
            gửi góp ý
          </a>{" "}
          để chúng tôi viết thêm bài.
        </p>
        <p class={note}>{UNOFFICIAL}</p>
      </div>
      <script src="/huong-dan.js" defer />
    </Layout>,
  ),
);

function Article(p: { a: GuideArticle; prev?: GuideArticle; next?: GuideArticle }) {
  const { a } = p;
  return (
    <div class="md:max-w-4xl">
      <a
        href="/huong-dan"
        class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
      >
        ‹ Về mục lục
      </a>
      <PageTitle>{a.title}</PageTitle>
      <p class="mt-3 text-stone-700">
        <span class="mr-2">Ai làm được:</span>
        {a.who === "all" ? (
          <span class={lozenge}>Mọi Huynh trưởng đang sinh hoạt</span>
        ) : (
          a.who.map((w) => <span class={`${lozenge} mr-1`}>{w}</span>)
        )}
      </p>
      <ol class="mt-4 list-decimal space-y-4 pl-7 marker:font-bold marker:text-brand-700">
        {a.steps.map((s) => (
          <li>{inline(s)}</li>
        ))}
      </ol>
      {a.images?.map((i) => (
        <figure class="mt-6">
          <img
            src={`/img/huong-dan/${i.file}`}
            alt={i.alt}
            width={i.width}
            height={i.height}
            loading="lazy"
            class="h-auto w-full max-w-xs rounded-2xl border border-stone-200"
          />
          <figcaption class="mt-2 text-base text-stone-600">{i.caption}</figcaption>
        </figure>
      ))}
      {a.notes?.map((n) => (
        <p class="mt-4 text-stone-700">{inline(n)}</p>
      ))}
      {a.faq && (
        <div class="mt-6 space-y-4">
          {a.faq.map((f) => (
            <section>
              <h2 class="text-xl font-bold text-stone-900">{f.q}</h2>
              <p class="mt-1 text-stone-700">{inline(f.a)}</p>
            </section>
          ))}
        </div>
      )}
      <div class="mt-8 grid grid-cols-2 gap-3">
        {p.prev && (
          <a href={`/huong-dan/${p.prev.slug}`} class={`${navCard} col-start-1`}>
            <small class="block text-sm font-normal text-stone-600">‹ Bài trước</small>
            {p.prev.title}
          </a>
        )}
        {p.next && (
          <a href={`/huong-dan/${p.next.slug}`} class={`${navCard} col-start-2 text-right`}>
            <small class="block text-sm font-normal text-stone-600">Bài sau ›</small>
            {p.next.title}
          </a>
        )}
      </div>
      <p class={note}>{UNOFFICIAL}</p>
    </div>
  );
}

const navCard =
  "block min-h-16 rounded-xl border border-stone-300 px-3.5 py-2.5 text-base font-semibold leading-snug text-stone-900 hover:bg-stone-50";

guide.get("/huong-dan/:slug", (c) => {
  const i = GUIDE.findIndex((a) => a.slug === c.req.param("slug"));
  const a = GUIDE[i];
  if (!a)
    return c.html(
      <Layout title="Không tìm thấy" loggedIn={!!c.var.email}>
        <PageTitle>Không tìm thấy bài này</PageTitle>
        <p class="mt-3 mb-6 text-stone-700">Bài hướng dẫn này không có.</p>
        <a href="/huong-dan" class={`${btnSecondary} w-full md:w-auto`}>
          Về mục lục
        </a>
        <p class={note}>{UNOFFICIAL}</p>
      </Layout>,
      404,
    );
  return c.html(
    <Layout title={a.title} loggedIn={!!c.var.email}>
      <Article a={a} prev={GUIDE[i - 1]} next={GUIDE[i + 1]} />
    </Layout>,
  );
});
