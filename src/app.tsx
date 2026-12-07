import { Hono } from "hono";
import { type AppEnv, auth, recentUnits, sessionMiddleware } from "./auth";
import { parseEnv } from "./env";
import { Layout } from "./layout";

export const app = new Hono<AppEnv>();

// Fail early, with a readable error, when a binding is missing.
app.use(async (c, next) => {
  c.set("env", parseEnv(c.env));
  await next();
});
app.use(sessionMiddleware);
app.use(recentUnits);

app.route("/", auth);

app.get("/", (c) =>
  c.html(
    <Layout title="Trang chủ">
      <h1 class="text-2xl font-bold">Áo Lam</h1>
      <p class="mt-3">Quản lý sinh hoạt cho đơn vị Gia Đình Phật Tử.</p>
      {c.var.email ? (
        // T3 replaces this with the landing rule (unit home or "Đơn vị của tôi").
        <form method="post" action="/dang-xuat" class="mt-6">
          <p>Đã đăng nhập: {c.var.email}</p>
          <button type="submit" class="mt-3 min-h-11 rounded bg-sky-800 px-4 text-white">
            Đăng xuất
          </button>
        </form>
      ) : (
        <a
          href="/dang-nhap"
          class="mt-6 inline-flex min-h-11 items-center rounded bg-sky-800 px-4 text-white"
        >
          Đăng nhập
        </a>
      )}
    </Layout>,
  ),
);
