import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // integration tests need a live DB; run them with `npm run test:integration`
    exclude: ["tests/integration/**", "node_modules/**"],
  },
});
