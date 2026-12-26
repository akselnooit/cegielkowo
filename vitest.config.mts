import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // PGlite runs in memory per worker, so test files can run in parallel.
    // A real PostgreSQL database is shared, so its run stays sequential.
    fileParallelism: !process.env.DATABASE_URL,
    restoreMocks: true,
    clearMocks: true,
  },
});
