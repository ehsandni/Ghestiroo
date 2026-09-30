import nextEnv from "@next/env";
import pg from "pg";
import { databaseConfig } from "../db/config.mjs";
import { assertReady, generateMigration, migrate, migrationStatus } from "../db/migrations.mjs";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production", { info() {}, error() {} });
const [command, ...rawArgs] = process.argv.slice(2);
const args = rawArgs.filter((arg) => arg !== "--");
let pool;
try {
  if (command === "generate") {
    if (args.length !== 1) throw new Error("Usage: pnpm db:generate -- add_column_name");
    console.log(`Created ${await generateMigration(args[0])}; write and review its SQL before applying.`);
  } else {
    if (!["status", "migrate", "ready"].includes(command) || args.length) throw new Error("Usage: node scripts/db.mjs status|migrate|ready|generate <name>");
    pool = new pg.Pool(databaseConfig());
    if (command === "status") {
      for (const row of await migrationStatus(pool)) console.log(`${row.name}: ${row.state}`);
    } else if (command === "migrate") {
      const result = await migrate(pool);
      console.log(`Applied ${result.applied} migration(s); ${result.total} total.`);
    } else {
      await assertReady(pool);
      console.log("Database schema is ready.");
    }
  }
} catch (error) {
  // Database driver messages may contain connection strings or rejected row values.
  const safe = error instanceof Error && /^(MIGRATION|Usage:|Provide |Database configuration|PGPORT|Created )/.test(error.message);
  console.error(safe ? error.message : "Database command failed. Check connection settings and reviewed migration SQL; no credentials were logged.");
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
