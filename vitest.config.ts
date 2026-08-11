/**
 * Test-runner configuration only. Deliberately separate from
 * `vite.config.ts` — see the comment there for why.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // All tests exercise pure logic and the storage/store layers; none need
    // a DOM. Stated explicitly so the suite does not silently change
    // behaviour if Vitest's defaults move.
    environment: "node",
    include: ["src/**/*.test.ts"],
    restoreMocks: true,
  },
});
