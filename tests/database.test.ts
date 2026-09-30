import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import test from "node:test";
import argon2 from "argon2";
import * as OTPAuth from "otpauth";
import pg from "pg";
import type { User } from "../lib/user-repository";

// A dedicated test connection is mandatory: never fall back to DATABASE_URL or .env.local.
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable PostgreSQL database before running test:db.");

const schema = `ghestiroo_test_${randomUUID().replaceAll("-", "")}`;
const connection = new URL(testDatabaseUrl);
connection.searchParams.set("options", `-csearch_path=${schema}`);
Object.assign(process.env, { NODE_ENV: "test" });
process.env.DATABASE_URL = connection.toString();
process.env.MFA_ENABLED = "true";
process.env.SESSION_SECRET = randomBytes(48).toString("base64url");
process.env.MFA_ENCRYPTION_KEY = randomBytes(32).toString("base64");

const administration = new pg.Pool({ connectionString: testDatabaseUrl, max: 1 });

test("PostgreSQL migrations, repository, authentication and import", async (t) => {
  await administration.query(`CREATE SCHEMA "${schema}"`);
  const scratch = await mkdtemp(join(tmpdir(), "ghestiroo-database-tests-"));
  const { getPool } = await import("../lib/db");
  const pool = getPool();
  const migrationsPath = "../db/migrations.mjs";
  const importPath = "../db/import-users.mjs";
  const { migrate, migrationStatus, assertReady } = await import(migrationsPath);
  const { importUsers } = await import(importPath);
  const { PostgresUserRepository, userRepository } = await import("../lib/user-repository");
  const auth = await import("../lib/auth");
  const { decryptMfaSecret } = await import("../lib/mfa-crypto");
  const { createSession, readSession } = await import("../lib/session");
  const password = `Test-password-${randomBytes(16).toString("hex")}`;
  let firstUser: User;
  let secondUser: User;
  let mfaSecret = "";

  async function nextMigrationDirectory(label: string, sql: string): Promise<string> {
    const directory = join(scratch, label);
    await mkdir(directory);
    const files = (await readdir(resolve("db/migrations"))).filter((name) => name.endsWith(".sql"));
    for (const name of files) await writeFile(join(directory, name), await readFile(resolve("db/migrations", name)));
    const version = String(Math.max(...files.map((name) => Number(name.slice(0, 4)))) + 1).padStart(4, "0");
    await writeFile(join(directory, `${version}_test_change.sql`), sql);
    return directory;
  }

  try {
    await t.test("a blank database receives versioned migrations; reapplying is safe", async () => {
      await assert.rejects(assertReady(pool));
      await migrate(pool);
      await assertReady(pool);
      const before = await pool.query("SELECT COUNT(*)::int AS count FROM app_schema_migrations");
      await migrate(pool);
      const after = await pool.query("SELECT COUNT(*)::int AS count FROM app_schema_migrations");
      assert.ok(before.rows[0].count > 0, "Migration history must be recorded.");
      assert.equal(after.rows[0].count, before.rows[0].count);
      const tables = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = $1", [schema]);
      assert.ok(tables.rows.some((row) => row.table_name === "users"));
      const status = await migrationStatus(pool);
      assert.ok(status.every((row: { state: string }) => row.state === "applied"));
    });

    await t.test("editing an already applied migration is detected", async () => {
      const directory = join(scratch, "migrations");
      await mkdir(directory);
      const files = (await readdir(resolve("db/migrations"))).filter((name) => name.endsWith(".sql"));
      assert.ok(files.length > 0);
      for (const name of files) {
        const sql = await readFile(resolve("db/migrations", name), "utf8");
        await writeFile(join(directory, name), sql + (name === files[0] ? "\n-- checksum drift test\n" : ""));
      }
      await assert.rejects(migrate(pool, { directory }), { message: "MIGRATION_CHECKSUM_MISMATCH" });
      await assertReady(pool);
    });

    await t.test("a failed migration rolls back its DDL and history entry together", async () => {
      const directory = await nextMigrationDirectory("rollback", "CREATE TABLE migration_rollback_test (id integer); SELECT 1 / 0;");
      const before = await pool.query("SELECT COUNT(*)::int AS count FROM app_schema_migrations");
      await assert.rejects(migrate(pool, { directory }));
      const relation = await pool.query("SELECT to_regclass('migration_rollback_test') AS relation");
      assert.equal(relation.rows[0].relation, null);
      const after = await pool.query("SELECT COUNT(*)::int AS count FROM app_schema_migrations");
      assert.equal(after.rows[0].count, before.rows[0].count);
      const status = await migrationStatus(pool, { directory });
      assert.equal(status.filter((row: { state: string }) => row.state === "pending").length, 1);
      await assertReady(pool);
    });

    await t.test("migration SQL cannot escape the runner's transaction through aliases", async () => {
      const statements = [
        "COMMIT", "END", "ABORT", "ROLLBACK", "PREPARE TRANSACTION 'test_escape'",
        String.raw`SELECT E'\''; COMMIT; SELECT 'later'`
      ];
      for (const [index, statement] of statements.entries()) {
        const directory = await nextMigrationDirectory(`transaction_alias_${index}`, `CREATE TABLE migration_escape_test (id integer); ${statement};`);
        await assert.rejects(migrate(pool, { directory }), { message: "MIGRATION_SQL_INVALID" });
        const relation = await pool.query("SELECT to_regclass('migration_escape_test') AS relation");
        assert.equal(relation.rows[0].relation, null);
      }
    });

    await t.test("registration normalizes email and persists an Argon2id hash", async () => {
      const input = auth.registerSchema.parse({ firstName: "First", lastName: "Test", phone: "09123456789", email: " FIRST@EXAMPLE.TEST ", password, confirmPassword: password, terms: "yes" });
      firstUser = await userRepository.create({ id: randomUUID(), name: `${input.firstName} ${input.lastName}`, email: input.email, phone: input.phone, passwordHash: await auth.hashPassword(password), sessionVersion: 0, mfaEnabled: false, createdAt: new Date().toISOString() });
      const second = auth.registerSchema.parse({ firstName: "Second", lastName: "Test", phone: "09123456780", email: "second@example.test", password, confirmPassword: password, terms: "yes" });
      secondUser = await userRepository.create({ id: randomUUID(), name: `${second.firstName} ${second.lastName}`, email: second.email, phone: second.phone, passwordHash: await auth.hashPassword(password), sessionVersion: 0, mfaEnabled: false, createdAt: new Date().toISOString() });
      assert.equal(firstUser.email, "first@example.test");
      assert.ok(firstUser.passwordHash.startsWith("$argon2id$"));
      assert.ok(firstUser.passwordHash !== password, "Plain passwords must never be stored.");
      assert.ok(await argon2.verify(firstUser.passwordHash, password));
      const login = await auth.authenticateUser(auth.loginSchema.parse({ identifier: " FIRST@EXAMPLE.TEST ", password }));
      assert.equal(login.status, "ok");
      if (login.status === "ok") assert.equal(login.user.id, firstUser.id);
      assert.equal((await auth.authenticateUser({ identifier: firstUser.email, password: "incorrect-password" })).status, "invalid");
    });

    await t.test("normalized email uniqueness is enforced during concurrent writes", async () => {
      const candidates = ["Race@EXAMPLE.TEST", " race@example.test "].map((email) => ({
        ...firstUser, id: randomUUID(), email, name: "Race test user"
      }));
      const results = await Promise.allSettled(candidates.map((user) => userRepository.create(user)));
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      const rejected = results.find((result) => result.status === "rejected");
      assert.ok(rejected?.status === "rejected" && rejected.reason instanceof Error && rejected.reason.message === "EMAIL_EXISTS");
      const result = await pool.query("SELECT COUNT(*)::int AS count FROM users WHERE email = $1", ["race@example.test"]);
      assert.equal(result.rows[0].count, 1);
      await assert.rejects(userRepository.create({ ...firstUser, id: randomUUID(), email: firstUser.email.toUpperCase(), phone: "09123456781" }), { message: "EMAIL_EXISTS" });
    });

    await t.test("user IDs select only that account, including MFA updates", async () => {
      const first = await userRepository.findById(firstUser.id);
      const second = await userRepository.findById(secondUser.id);
      assert.equal(first?.id, firstUser.id);
      assert.equal(second?.id, secondUser.id);
      assert.equal(await userRepository.findById(randomUUID()), null);
      assert.equal(await userRepository.findById("not-a-uuid"), null);
      const secret = new OTPAuth.Secret({ size: 20 });
      mfaSecret = secret.base32;
      await auth.saveMfaEnrollment(firstUser, mfaSecret);
      const updated = await userRepository.findById(firstUser.id);
      assert.ok(updated?.mfaEnabled);
      assert.ok(updated?.mfaSecret && updated.mfaSecret !== mfaSecret, "MFA must remain encrypted at rest.");
      assert.ok(updated?.mfaSecret && decryptMfaSecret(updated.mfaSecret) === mfaSecret);
      assert.equal((await userRepository.findById(secondUser.id))?.mfaEnabled, false);
      assert.equal((await auth.authenticateUser({ identifier: firstUser.email, password })).status, "mfa_required");
      assert.equal((await auth.authenticateUser({ identifier: firstUser.email, password, code: "invalid" })).status, "invalid");
      const code = new OTPAuth.TOTP({ secret, algorithm: "SHA1", digits: 6, period: 30 }).generate();
      assert.equal((await auth.authenticateUser({ identifier: firstUser.email, password, code })).status, "ok");
      assert.equal((await auth.authenticateUser({ identifier: secondUser.email, password })).status, "ok");
    });

    await t.test("repository failures cannot expose database details or credentials", async () => {
      const database = {
        async query(): Promise<never> {
          throw Object.assign(new Error(`Rejected row: ${firstUser.passwordHash}`), {
            code: "23514", detail: password, constraint: "users_password_hashed"
          });
        }
      };
      const repository = new PostgresUserRepository(database);
      const operations = [
        () => repository.findById(firstUser.id),
        () => repository.findByEmail(firstUser.email),
        () => repository.create(firstUser),
        () => repository.update(firstUser)
      ];
      for (const operation of operations) {
        let rejectedSafely = false;
        try { await operation(); } catch (error) {
          rejectedSafely = error instanceof Error && error.message === "USER_REPOSITORY_UNAVAILABLE" && error.cause === undefined;
        }
        assert.ok(rejectedSafely, "Repository errors must omit PostgreSQL values and causes.");
      }
      await assert.rejects(userRepository.update({ ...firstUser, id: randomUUID() }), { message: "USER_NOT_FOUND" });
    });

    await t.test("signed sessions cannot change the selected account", () => {
      const session = createSession({ userId: firstUser.id, version: firstUser.sessionVersion ?? 0 });
      assert.equal(readSession(session.value)?.userId, firstUser.id);
      const [, signature] = session.value.split(".");
      const tamperedPayload = Buffer.from(JSON.stringify({ ...session.payload, userId: secondUser.id })).toString("base64url");
      assert.equal(readSession(`${tamperedPayload}.${signature}`), null);
      const expired = createSession({ userId: firstUser.id, version: firstUser.sessionVersion ?? 0 });
      assert.equal(readSession(`${expired.value}.extra`), null);
    });

    await t.test("legacy import is explicit, dry-run safe, idempotent and never overwrites conflicts", async () => {
      const legacyFile = join(scratch, "users.json");
      const existing = await userRepository.findById(firstUser.id);
      assert.ok(existing);
      const importedUser: User = { ...existing, id: randomUUID(), email: "import@example.test", name: "Imported test user" };
      const conflict: User = { ...existing, id: randomUUID(), name: "Conflicting test user" };
      const original = JSON.stringify({ users: [importedUser, conflict, { email: "invalid@example.test", passwordHash: "plain" }] });
      await writeFile(legacyFile, original, { mode: 0o600 });
      const dryRun = await importUsers(pool, legacyFile, { dryRun: true });
      assert.equal(dryRun.imported, 1);
      assert.equal(dryRun.rejected, 2);
      assert.equal(await userRepository.findById(importedUser.id), null);
      const imported = await importUsers(pool, legacyFile, { dryRun: false });
      assert.equal(imported.imported, 1);
      assert.equal(imported.rejected, 2);
      const rerun = await importUsers(pool, legacyFile, { dryRun: false });
      assert.equal(rerun.imported, 0);
      assert.equal(rerun.skipped, 1);
      assert.equal(rerun.rejected, 2);
      const after = await userRepository.findById(firstUser.id);
      assert.ok(after?.name === existing.name && after?.passwordHash === existing.passwordHash && after?.mfaSecret === existing.mfaSecret);
      const copied = await userRepository.findById(importedUser.id);
      assert.ok(copied?.mfaSecret && decryptMfaSecret(copied.mfaSecret) === mfaSecret);
      assert.ok((await readFile(legacyFile, "utf8")) === original, "Import must not alter the source file.");
    });

    await t.test("a new migration supports quoted SQL, nested comments and safe required-column defaults", async () => {
      const directory = await nextMigrationDirectory("add_column", String.raw`
        /* Outer comment /* nested comment */ COMMIT; END; */
        SELECT E'can\'t COMMIT; /* literal text */';
        SELECT 'literal ''COMMIT;''';
        SELECT $literal$COMMIT; END; ABORT; BEGIN;$literal$;
        -- Transaction keywords inside procedural bodies must remain valid.
        DO $migration$ BEGIN
          IF EXISTS (SELECT 1 FROM users) THEN
            PERFORM 1;
          END IF;
        END; $migration$;
        ALTER TABLE users ADD COLUMN test_note text NOT NULL DEFAULT 'existing safe value';
      `);
      const before = await pool.query("SELECT COUNT(*)::int AS count FROM users");
      const applied = await migrate(pool, { directory });
      assert.equal(applied.applied, 1);
      await assertReady(pool, { directory });
      const after = await pool.query("SELECT COUNT(*)::int AS count FROM users WHERE test_note = $1", ["existing safe value"]);
      assert.equal(after.rows[0].count, before.rows[0].count);
      assert.equal((await migrate(pool, { directory })).applied, 0);
    });
  } finally {
    await pool.end();
    // This exact random schema was created above by this run; no application schema is removed.
    await administration.query(`DROP SCHEMA "${schema}" CASCADE`);
    await administration.end();
    const resolvedScratch = resolve(scratch);
    assert.ok(resolvedScratch.startsWith(`${resolve(tmpdir())}${sep}`) && dirname(resolvedScratch) === resolve(tmpdir()));
    await rm(resolvedScratch, { recursive: true, force: true });
  }
});
