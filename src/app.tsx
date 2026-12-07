import { Hono } from "hono";
import { type AppEnv, auth, recentUnits, sessionMiddleware } from "./auth";
import { createUnitRoutes } from "./create-unit";
import { parseEnv } from "./env";
import { join } from "./join";
import { btnPrimary, Layout, PageTitle } from "./layout";
import { termsRoutes } from "./terms";
import { units } from "./unit";

export const app = new Hono<AppEnv>();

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
