// Shared by the server repository and explicit database CLI commands.
export function databaseConfig(env = process.env) {
  const common = { max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 };
  if (env.DATABASE_URL) return { ...common, connectionString: env.DATABASE_URL };
  for (const name of ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"]) {
    if (!env[name]) throw new Error(`Database configuration requires ${name} (or DATABASE_URL).`);
  }
  const port = Number(env.PGPORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PGPORT is invalid.");
  return { ...common, host: env.PGHOST, port, database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD };
}
