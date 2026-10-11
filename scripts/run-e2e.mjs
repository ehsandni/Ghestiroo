import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// The train browser suite starts the real admin backend on a temporary database.
// Prepare its dependencies on CI, including when pull_request_target still uses
// the base branch's workflow. Local test runs never install Python packages.
if (process.env.CI) {
  run("python", ["-m", "pip", "install", "-r", "services/admin/requirements.txt"]);
}

run(process.execPath, [require.resolve("@playwright/test/cli"), "test", "--config", "playwright.purchase.config.ts", "--output", "test-results/purchase"]);
run(process.execPath, [require.resolve("@playwright/test/cli"), "test", ...process.argv.slice(2)]);
