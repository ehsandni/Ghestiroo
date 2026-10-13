// Isolated production snapshot: no real environment, accounts, or shared database.
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { basename, delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import argon2 from "argon2";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const snapshot = join(root, ".next/standalone"), temporary = await mkdtemp(join(tmpdir(), "ghestiroo-hotels-web-"));
await cp(snapshot, temporary, { recursive: true, dereference: true, filter: source => {
  const path = relative(snapshot, source);
  // Windows standalone junctions point back into pnpm's dependency graph.
  // Use the explicit NODE_PATH below instead of recursively copying that graph.
  if (process.platform === "win32" && path === "node_modules") return false;
  return path !== "data" && !path.startsWith(`data${sep}`) && !basename(source).startsWith(".env");
} });
await cp(join(root, ".next/static"), join(temporary, ".next/static"), { recursive: true });
await cp(join(root, "public"), join(temporary, "public"), { recursive: true });
await mkdir(join(temporary, "data/account-profiles"), { recursive: true });
const id = "11111111-1111-4111-8111-111111111111";
const user = { id, email: "hotel@example.test", name: "مسافر آزمایشی", passwordHash: await argon2.hash("HotelTest123!"), sessionVersion: 0, mfaEnabled: false, createdAt: new Date().toISOString() };
await writeFile(join(temporary, "data/users.json"), JSON.stringify({ users: [user] }));
await writeFile(join(temporary, "data/account-profiles", createHash("sha256").update(id).digest("hex") + ".json"), JSON.stringify({ version: 1, profile: { address: "تهران، نشانی آزمایشی", postalCode: "0123456789", birthDate: "1375/06/15", gender: "female", nationalId: "0012345679" } }));
const require = createRequire(import.meta.url);
const runtime = [dirname(dirname(require.resolve("next/package.json"))), join(root, "node_modules/.pnpm/node_modules"), join(root, "node_modules")].join(delimiter);
const child = spawn(process.execPath, [join(temporary, "server.js")], { cwd: temporary, stdio: "inherit", env: {
  ...process.env, NODE_PATH: runtime, NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: "3158", PGHOST: "", DATABASE_URL: "",
  ADMIN_API_ORIGIN: "http://127.0.0.1:3148", ADMIN_BRIDGE_SECRET: "hotel-test-only-bridge-secret-at-least-32-characters",
  SESSION_SECRET: "hotel-test-only-session-secret-at-least-32-characters", AUTH_ALLOWED_ORIGINS: "http://127.0.0.1:3158", AUTH_SECURE_COOKIES: "false",
} });
let stopping = false;
async function stop() {
  if (stopping) return; stopping = true; child.kill();
  if (resolve(temporary).startsWith(resolve(tmpdir()) + sep) && basename(temporary).startsWith("ghestiroo-hotels-web-")) await rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  process.exit();
}
process.on("SIGTERM", stop); process.on("SIGINT", stop); child.on("exit", stop);
