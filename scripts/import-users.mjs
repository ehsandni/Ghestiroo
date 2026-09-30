import nextEnv from "@next/env";
import pg from "pg";
import { databaseConfig } from "../db/config.mjs";
import { assertReady } from "../db/migrations.mjs";
import { importUsers } from "../db/import-users.mjs";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production", { info() {}, error() {} });
const args = process.argv.slice(2).filter((arg) => arg !== "--");
let filename = "data/users.json";
let dryRun = true;
let pool;
try {
  if (args.includes("--apply") && args.includes("--dry-run")) throw new Error("IMPORT_USAGE: choose --dry-run or --apply.");
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--file" && args[index + 1] && !args[index + 1].startsWith("--")) filename = args[++index];
    else if (args[index] === "--apply") dryRun = false;
    else if (args[index] !== "--dry-run") throw new Error("IMPORT_USAGE: pnpm db:import -- --file data/users.json --dry-run|--apply");
  }
  pool = new pg.Pool(databaseConfig());
  await assertReady(pool);
  const result = await importUsers(pool, filename, { dryRun });
  // Only counts, source record positions and fixed reason codes. Never log user data.
  console.log(JSON.stringify(result, null, 2));
  if (result.rejected) process.exitCode = 2;
} catch (error) {
  const safe = error instanceof Error && /^(IMPORT_|MIGRATION|Database configuration|PGPORT)/.test(error.message);
  console.error(safe ? error.message : "Import failed; source file was preserved. Check file format, database readiness and encryption key.");
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
