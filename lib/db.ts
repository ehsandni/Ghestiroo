import "server-only";
import { Pool } from "pg";
import { databaseConfig } from "@/db/config.mjs";

const databaseGlobal = globalThis as typeof globalThis & {
  ghestirooDatabasePool?: Pool;
};

export function getPool(): Pool {
  // Defer environment validation and connection until runtime, not next build.
  // Retain one pool across development module reloads.
  if (!databaseGlobal.ghestirooDatabasePool) {
    const pool = new Pool({
      max: 10,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      ...databaseConfig()
    });
    pool.on("error", () => {
      // Never log pg errors: their details can contain SQL values or credentials.
      console.error("PostgreSQL idle connection failed.");
    });
    databaseGlobal.ghestirooDatabasePool = pool;
  }
  return databaseGlobal.ghestirooDatabasePool;
}
