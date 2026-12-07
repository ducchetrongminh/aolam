import { raw } from "hono/html";
import { btnPrimary, btnSecondary, notice } from "./layout";

// Zalo, Facebook and other embedded browsers: Google refuses to sign in there (ADR 0008).
const IN_APP = /Zalo|FBAN|FBAV|FB_IAB|Instagram|Messenger|\bLine\/|; wv\)/i;

/** "android" or "ios" when `ua` is an embedded browser, else undefined. */
export function inAppBrowser(ua: string | undefined): "android" | "ios" | undefined {
  if (!ua || !IN_APP.test(ua)) return undefined;
  return /Android/i.test(ua) ? "android" : "ios";
}

/** Android intent that opens `url` in Chrome (from Zalo, Facebook, ...). */
export function chromeIntent(url: URL) {
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;end`;
}

// The copy button appears only where the browser lets a page copy.
export const COPY_JS = `document.querySelectorAll("[data-needs-copy]").forEach(function (w) {
  var b = w.querySelector("button");
  if (!navigator.clipboard) return;
  w.className = "";
  b.addEventListener("click", function () {
    navigator.clipboard.writeText(b.dataset.copy).then(function () { b.textContent = "Đã sao chép"; });
  });
});`;

export const CopyButton = (p: { link: string; secondary?: boolean; children: string }) => (
  <span class="hidden" data-needs-copy>
    <button
      type="button"
      class={`${p.secondary ? btnSecondary : btnPrimary} w-full md:w-auto`}
      data-copy={p.link}
    >
      {p.children}
    </button>
  </span>
);

/** What to show instead of the Google button inside Zalo or Facebook (login and join pages). */
export function InAppNotice(p: { kind: "android" | "ios"; chrome: string; link: string }) {
  return (
    <>
      <div role="status" class={`${notice} mt-6`}>
        <p class="text-lg font-semibold">
          {p.kind === "android" ? "Hãy mở link này bằng Chrome" : "Hãy mở link này bằng Safari"}
        </p>
        <p class="mt-1">Google không cho đăng nhập ngay trong Zalo hay Facebook.</p>
        {p.kind === "ios" && (
          <ol class="mt-3 list-decimal space-y-1 pl-6">
            <li>Bấm dấu “⋯” hoặc biểu tượng chia sẻ</li>
            <li>Chọn “Mở bằng Safari”</li>
          </ol>
        )}
      </div>
      <div class="mt-4 flex flex-col gap-3 md:flex-row">
        {p.kind === "android" && (
          <a href={p.chrome} class={`${btnPrimary} w-full md:w-auto`}>
            Mở bằng Chrome
          </a>
        )}
        <CopyButton link={p.link} secondary>
          Sao chép link
        </CopyButton>
      </div>
      {raw(`<script>${COPY_JS}</script>`)}
    </>
  );
}
