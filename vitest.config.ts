import { defineConfig } from "vitest/config";

export default defineConfig({
  // Files share one database and some create scratch tables, so run them one at a time.
  test: { include: ["test/**/*.test.ts"], fileParallelism: false },
});
