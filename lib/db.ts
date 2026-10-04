import "server-only";
import { Pool } from "pg";
const state = globalThis as typeof globalThis & { ghestirooPool?: Pool };
export function getPool(): Pool {
  if (!state.ghestirooPool) {
    state.ghestirooPool = new Pool({ max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}) });
    state.ghestirooPool.on("error", () => console.error("Database connection failed."));
  }
  return state.ghestirooPool;
}
