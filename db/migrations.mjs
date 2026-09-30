import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const defaultDirectory = fileURLToPath(new URL("./migrations/", import.meta.url));

// Keep only SQL outside comments and literals. PostgreSQL supports nested comments,
// dollar-quoted function bodies, doubled quotes, and backslash escapes in E'...'.
function topLevelSql(sql) {
  let result = "";
  let index = 0;
  while (index < sql.length) {
    if (sql.startsWith("--", index)) {
      const end = sql.indexOf("\n", index + 2);
      index = end === -1 ? sql.length : end + 1;
      result += " ";
      continue;
    }
    if (sql.startsWith("/*", index)) {
      let depth = 1;
      index += 2;
      while (index < sql.length && depth) {
        if (sql.startsWith("/*", index)) { depth++; index += 2; }
        else if (sql.startsWith("*/", index)) { depth--; index += 2; }
        else index++;
      }
      if (depth) throw new Error("MIGRATION_SQL_INVALID");
      result += " ";
      continue;
    }
    const escaped = /[eE]/.test(sql[index]) && sql[index + 1] === "'" && !/[\w$]/.test(sql[index - 1] ?? " ");
    if (escaped || sql[index] === "'" || sql[index] === '"') {
      if (escaped) index++;
      const quote = sql[index++];
      let closed = false;
      while (index < sql.length) {
        if (escaped && sql[index] === "\\") { index += 2; continue; }
        if (sql[index] === quote) {
          if (sql[index + 1] === quote) { index += 2; continue; }
          index++;
          closed = true;
          break;
        }
        index++;
      }
      if (!closed) throw new Error("MIGRATION_SQL_INVALID");
      result += " ";
      continue;
    }
    const delimiter = sql[index] === "$" && !/[\w$]/.test(sql[index - 1] ?? " ")
      ? /^(\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$)/.exec(sql.slice(index))?.[0] : null;
    if (delimiter) {
      const end = sql.indexOf(delimiter, index + delimiter.length);
      if (end === -1) throw new Error("MIGRATION_SQL_INVALID");
      index = end + delimiter.length;
      result += " ";
      continue;
    }
    result += sql[index++];
  }
  return result.trim();
}

async function files(directory = defaultDirectory) {
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  if (!names.length) throw new Error("MIGRATIONS_MISSING");
  const versions = new Set();
  return Promise.all(names.map(async (name) => {
    const match = /^(\d{4})_[a-z0-9_]+\.sql$/.exec(name);
    if (!match || versions.has(match[1])) throw new Error("MIGRATION_NAME_INVALID");
    versions.add(match[1]);
    const sql = (await readFile(join(directory, name), "utf8")).replace(/\r\n/g, "\n");
    return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
  }));
}

async function status(client, migrations) {
  const exists = await client.query("SELECT to_regclass('app_schema_migrations') AS relation");
  const applied = exists.rows[0].relation
    ? (await client.query("SELECT name, checksum FROM app_schema_migrations ORDER BY name")).rows
    : [];
  const known = new Map(migrations.map((migration) => [migration.name, migration]));
  for (const row of applied) {
    if (!known.has(row.name)) throw new Error("MIGRATION_HISTORY_MISSING");
    if (known.get(row.name).checksum !== row.checksum) throw new Error("MIGRATION_CHECKSUM_MISMATCH");
  }
  const done = new Set(applied.map((row) => row.name));
  // Never insert an older migration behind an already-applied newer migration.
  if (migrations.some((migration) => !done.has(migration.name) && applied.some((row) => row.name > migration.name))) {
    throw new Error("MIGRATION_OUT_OF_ORDER");
  }
  return migrations.map(({ name, checksum }) => ({ name, checksum, state: done.has(name) ? "applied" : "pending" }));
}

export async function migrationStatus(pool, { directory } = {}) {
  return status(pool, await files(directory));
}

export async function migrate(pool, { directory } = {}) {
  const migrations = await files(directory);
  const client = await pool.connect();
  let locked = false;
  let lockKey;
  try {
    await client.query("SET lock_timeout = '30s'");
    lockKey = (await client.query("SELECT hashtext(current_schema()) AS key")).rows[0].key;
    await client.query("SELECT pg_advisory_lock(817420, $1)", [lockKey]);
    locked = true;
    const current = await status(client, migrations);
    await client.query(`CREATE TABLE IF NOT EXISTS app_schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    let applied = 0;
    for (const migration of migrations) {
      if (current.find((row) => row.name === migration.name).state === "applied") continue;
      // Ignore quoted strings/identifiers and dollar-quoted DO/function bodies when
      // checking top-level transaction commands; the runner owns the transaction.
      const statements = topLevelSql(migration.sql);
      if (!statements || /(^|;)\s*(BEGIN|COMMIT|ROLLBACK|END|ABORT|START\s+TRANSACTION|PREPARE\s+TRANSACTION)\b/i.test(statements)) {
        throw new Error("MIGRATION_SQL_INVALID");
      }
      await client.query("BEGIN");
      try {
        await client.query("SET LOCAL standard_conforming_strings = on");
        await client.query(migration.sql);
        await client.query("INSERT INTO app_schema_migrations (name, checksum) VALUES ($1, $2)", [migration.name, migration.checksum]);
        await client.query("COMMIT");
        applied++;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
    return { applied, total: migrations.length };
  } finally {
    let discard = false;
    try {
      if (locked) await client.query("SELECT pg_advisory_unlock(817420, $1)", [lockKey]);
      await client.query("RESET lock_timeout");
    } catch {
      // A failed unlock must destroy this connection rather than retain a lock in pool.
      discard = true;
    } finally {
      client.release(discard);
    }
  }
}

export async function assertReady(pool, { directory } = {}) {
  const rows = await migrationStatus(pool, { directory });
  if (rows.some((row) => row.state !== "applied")) throw new Error("MIGRATIONS_PENDING: run db:migrate explicitly.");
  await pool.query("SELECT id, email, name, phone, password_hash, session_version, mfa_secret, mfa_enabled, created_at FROM users LIMIT 0");
  return true;
}

export async function generateMigration(name, { directory = defaultDirectory } = {}) {
  if (!/^[a-z][a-z0-9_]*$/.test(name ?? "")) throw new Error("Provide a migration name using lowercase letters, digits and underscores.");
  const migrations = await files(directory);
  const next = Math.max(...migrations.map((file) => Number(file.name.slice(0, 4)))) + 1;
  if (next > 9999) throw new Error("MIGRATION_VERSION_LIMIT");
  const filename = `${String(next).padStart(4, "0")}_${name}.sql`;
  await writeFile(join(directory, filename), `-- ${name}\n-- Add reviewed SQL here and update db/schema.sql.\n-- Runs in a transaction; do not add BEGIN/COMMIT.\n-- For required columns: use a safe default/backfill before SET NOT NULL.\n`, { flag: "wx" });
  return filename;
}
