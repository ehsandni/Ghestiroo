import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(new URL("./tests/unit/server-only.ts", import.meta.url))
    }
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["lib/session.ts", "lib/mfa-crypto.ts", "lib/totp.ts", "lib/auth.ts"],
      reporter: ["text", "json-summary"]
    }
  }
});
