import { type ErrorHandler, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { type AppEnv, auth, recentUnits, sessionMiddleware } from "./auth";
import { createUnitRoutes } from "./create-unit";
import { parseEnv } from "./env";
import { join } from "./join";
import { btnPrimary, Layout, PageTitle } from "./layout";
import { termsRoutes } from "./terms";
import { units } from "./unit";

export const app = new Hono<AppEnv>();

/**
 * What an error may write to the log: its class, PostgreSQL's error code and constraint name.
 * Never the message, detail or bound values: a failed query's message holds the SQL and every
 * value sent with it (names, birth dates, phones), and logs are kept by the host (plan 003, AC M3).
 */
export function errorLogLine(err: unknown): string {
  const parts: string[] = [];
  for (let e = err, depth = 0; e instanceof Object && depth < 5; depth++) {
    const x = e as { name?: unknown; code?: unknown; constraint?: unknown; cause?: unknown };
    const bit = [
      typeof x.name === "string" ? x.name : "Error",
      typeof x.code === "string" && /^[0-9A-Z]{5}$/.test(x.code) ? `code=${x.code}` : "",
      typeof x.constraint === "string" && /^[\w.]{1,63}$/.test(x.constraint)
        ? `constraint=${x.constraint}`
        : "",
    ];
    parts.push(bit.filter(Boolean).join(" "));
    e = x.cause;
  }
  return parts.join(" <- ") || "Error";
}

// Every unexpected error: a short Vietnamese page, nothing personal in the log. Database writes
// run in one transaction per request (unitGuard), so nothing of a failed request is kept.
export const onAppError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  console.error(`request failed: ${errorLogLine(err)}`);
  return c.html(
    <Layout title="Có lỗi" loggedIn={!!c.var.email}>
      <PageTitle>Có lỗi</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Có lỗi, chưa có gì được lưu. Hãy thử lại.</p>
      <a href="/" class={`${btnPrimary} w-full md:w-auto`}>
        Về trang chính
      </a>
    </Layout>,
    500,
  );
};
app.onError(onAppError);

// Fail early, with a readable error, when a binding is missing.
app.use(async (c, next) => {
  c.set("env", parseEnv(c.env));
  await next();
});
app.use(sessionMiddleware);
app.use(recentUnits);

app.route("/", auth);

// Logged-in visitors are sent on by the landing rule (units.tsx).
app.get("/", async (c, next) => {
  if (c.var.email) return next();
  return c.html(
    <Layout title="Trang chủ" footer>
      <div class="py-6 md:max-w-2xl md:py-10">
        <PageTitle>Quản lý sinh hoạt cho đơn vị Gia Đình Phật Tử</PageTitle>
        <p class="mt-4 text-stone-600">Danh sách Huynh trưởng và Đoàn sinh của đơn vị bạn.</p>
        <a href="/dang-nhap/google" class={`${btnPrimary} mt-8 w-full md:w-auto`}>
          Đăng nhập bằng Google
        </a>
      </div>
    </Layout>,
  );
});
app.route("/", join);
app.route("/", units);
app.route("/", createUnitRoutes);
app.route("/", termsRoutes);
