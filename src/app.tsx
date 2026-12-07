import { Hono } from "hono";
import { type Env, parseEnv } from "./env";
import { Layout } from "./layout";

type Bindings = Record<string, unknown>;

export const app = new Hono<{ Bindings: Bindings; Variables: { env: Env } }>();

// Fail early, with a readable error, when a binding is missing.
app.use(async (c, next) => {
  c.set("env", parseEnv(c.env));
  await next();
});

app.get("/", (c) =>
  c.html(
    <Layout title="Trang chủ">
      <h1 class="text-2xl font-bold">Áo Lam</h1>
      <p class="mt-3">Quản lý sinh hoạt cho đơn vị Gia Đình Phật Tử.</p>
    </Layout>,
  ),
);
