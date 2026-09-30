import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import * as OTPAuth from "otpauth";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const project = `ghestiroo-test-${randomUUID().replaceAll("-", "")}`;
const suppliedImage = process.env.GHESTIROO_TEST_IMAGE;
const image = suppliedImage || `${project}:local`;
const skipBuild = process.env.GHESTIROO_TEST_SKIP_BUILD === "true";
if (skipBuild && !suppliedImage) throw new Error("GHESTIROO_TEST_SKIP_BUILD requires GHESTIROO_TEST_IMAGE.");
const scratch = await mkdtemp(join(tmpdir(), "ghestiroo-compose-tests-"));
const password = randomBytes(32).toString("base64url");
const sessionSecret = randomBytes(48).toString("base64url");
const encryptionKey = randomBytes(32).toString("base64");
const accountPassword = `Test-password-${randomBytes(16).toString("hex")}`;
const sensitiveValues = [password, sessionSecret, encryptionKey, accountPassword];
const env = {
  ...process.env,
  COMPOSE_PROJECT_NAME: project,
  COMPOSE_PROFILES: "",
  POSTGRES_DB: "ghestiroo_test",
  POSTGRES_USER: "ghestiroo_test",
  POSTGRES_PASSWORD: password,
  SESSION_SECRET: sessionSecret,
  MFA_ENCRYPTION_KEY: encryptionKey,
  MFA_ENABLED: "true",
  APP_PORT: "0",
  NEXT_PUBLIC_APP_URL: "http://localhost",
  NEXT_PUBLIC_DASHBOARD_URL: "",
  TRAVEL_SUPPLIER_URL: "",
  SENTRY_DSN: ""
};
const emptyEnv = join(scratch, "empty.env");
const override = join(scratch, "test.compose.json");
await writeFile(emptyEnv, "# Test settings are supplied in the process environment.\n");
await writeFile(override, JSON.stringify({ services: {
  app: { image },
  migrate: { image },
  db: {
    // This test-only host connection permits the database suite to run outside Docker.
    // The committed production Compose file never publishes PostgreSQL.
    ports: [{ target: 5432, published: "0", host_ip: "127.0.0.1", protocol: "tcp" }],
    networks: ["database", "default"]
  }
} }));
const composeArgs = ["compose", "--project-name", project, "--env-file", emptyEnv, "-f", join(root, "compose.yaml"), "-f", override];
let baseUrl;
let createdResources = false;

function redact(value) {
  let output = value;
  for (const secret of sensitiveValues) output = output.replaceAll(secret, "[redacted]");
  return output.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[redacted database URL]");
}

function run(command, args, options = {}) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { cwd: root, env: options.env ?? env, shell: false, windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${options.label ?? command} timed out.`));
    }, options.timeout ?? 120_000);
    child.stdout.on("data", (chunk) => { stdout = (stdout + chunk).slice(-1_000_000); });
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-1_000_000); });
    child.on("error", (error) => { clearTimeout(timer); reject(new Error(`${command} could not start (${error.code ?? "unknown"}).`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolveRun(stdout);
      else reject(new Error(`${options.label ?? command} failed (${code}).\n${redact((stderr || stdout).slice(-12_000))}`));
    });
  });
}

const compose = (args, options) => run("docker", [...composeArgs, ...args], options);
const delay = (milliseconds) => new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));

function endpoint(port) {
  const match = /^127\.0\.0\.1:(\d+)$/m.exec(port.trim());
  assert.ok(match, "The isolated test port must bind only to localhost.");
  return match[1];
}

async function waitForApp() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch { /* Retry while the explicitly migrated app starts. */ }
    await delay(1000);
  }
  throw new Error("The isolated application did not become healthy.");
}

async function request(path, { method = "GET", body, cookie, status = 200 } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "manual",
    signal: AbortSignal.timeout(15_000)
  });
  assert.equal(response.status, status, `${method} ${path} status`);
  return response;
}

function assertPublicUser(value, expectedEmail) {
  assert.ok(value.user && value.user.email === expectedEmail);
  assert.deepEqual(Object.keys(value.user).sort(), ["email", "id", "name"]);
}

function sessionCookie(response) {
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.ok(/\bHttpOnly\b/i.test(setCookie));
  assert.ok(/\bSecure\b/i.test(setCookie));
  assert.ok(/SameSite=Lax/i.test(setCookie));
  const match = /^ghestiroo_session=([^;]+)/.exec(setCookie);
  assert.ok(match, "Registration and login must return a signed session cookie.");
  sensitiveValues.push(match[1]);
  return `ghestiroo_session=${match[1]}`;
}

function totpCode(secret) {
  return new OTPAuth.TOTP({ secret, algorithm: "SHA1", digits: 6, period: 30 }).generate();
}

async function assertDashboard(cookie, expectedName, otherName, query = "") {
  const response = await request(`/dashboard${query}`, { cookie });
  const html = await response.text();
  assert.ok(html.includes(expectedName), "The dashboard must render the session user's name.");
  assert.ok(!html.includes(otherName), "The dashboard must not render another account's name.");
  assert.ok(!html.includes("$argon2id$") && !html.includes("passwordHash") && !html.includes("mfaSecret"));
  for (const secret of sensitiveValues) assert.ok(!html.includes(secret), "Stored credentials must not be rendered in dashboard HTML.");
}

try {
  console.log("Validating isolated Compose test configuration.");
  await compose(["config", "--quiet"]);
  const configuration = JSON.parse(await compose(["config", "--format", "json"]));
  const dataVolume = configuration.volumes.postgres_data.name;
  assert.equal(dataVolume, `${project}_postgres_data`, "The test must own its unique PostgreSQL volume.");
  assert.ok(configuration.services.db.ports.every((port) => port.host_ip === "127.0.0.1"));

  console.log("Building the test app image and starting its fresh PostgreSQL volume.");
  createdResources = true;
  if (!skipBuild) await compose(["build", "app"], { timeout: 900_000, label: "Compose app build" });
  await compose(["up", "-d", "--wait", "db"], { timeout: 180_000, label: "Test PostgreSQL startup" });
  const databasePort = endpoint(await compose(["port", "db", "5432"]));
  const testDatabaseUrl = `postgresql://ghestiroo_test:${password}@127.0.0.1:${databasePort}/ghestiroo_test`;
  sensitiveValues.push(testDatabaseUrl);
  console.log("Running schema, authentication, email uniqueness and legacy import tests in a random test schema.");
  const testOutput = await run(process.execPath, ["--conditions=react-server", "--import", "tsx", "--test", "tests/database.test.ts"], {
    env: { ...env, TEST_DATABASE_URL: testDatabaseUrl }, timeout: 120_000, label: "PostgreSQL database tests"
  });
  console.log(redact(testOutput).trim());

  await assert.rejects(compose(["run", "--rm", "--no-deps", "app", "node", "scripts/db.mjs", "ready"]));
  console.log("Applying migrations explicitly, then starting the app.");
  await compose(["run", "--rm", "--no-deps", "migrate"], { label: "Explicit test migrations" });
  await compose(["up", "-d", "--no-build", "--wait", "app"], { timeout: 180_000, label: "Test application startup" });
  baseUrl = `http://127.0.0.1:${endpoint(await compose(["port", "app", "3000"]))}`;
  await waitForApp();

  const first = { name: "IsolatedFirstAccount", email: "first@example.test", password: accountPassword };
  const second = { name: "IsolatedSecondAccount", email: "second@example.test", password: accountPassword };
  const registration = await request("/api/auth/register", { method: "POST", body: { ...first, email: " FIRST@EXAMPLE.TEST " }, status: 201 });
  const firstCookie = sessionCookie(registration);
  const firstResponse = await registration.json();
  assertPublicUser(firstResponse, first.email);
  const otherRegistration = await request("/api/auth/register", { method: "POST", body: second, status: 201 });
  const secondCookie = sessionCookie(otherRegistration);
  const secondResponse = await otherRegistration.json();
  assertPublicUser(secondResponse, second.email);
  assert.ok(firstResponse.user.id !== secondResponse.user.id);
  await request("/api/auth/register", { method: "POST", body: { ...first, email: first.email.toUpperCase() }, status: 409 });
  await request("/api/auth/login", { method: "POST", body: { email: first.email, password: "incorrect-password" }, status: 401 });
  const login = await request("/api/auth/login", { method: "POST", body: { email: first.email.toUpperCase(), password: accountPassword } });
  assertPublicUser(await login.json(), first.email);
  sessionCookie(login);

  console.log("Checking session isolation, rejected cookie tampering and MFA ownership over HTTP.");
  await assertDashboard(firstCookie, first.name, second.name, `?userId=${secondResponse.user.id}`);
  await assertDashboard(secondCookie, second.name, first.name, `?userId=${firstResponse.user.id}`);
  const unauthenticated = await request("/dashboard", { status: 307 });
  assert.ok(unauthenticated.headers.get("location")?.endsWith("/login"));
  await request("/dashboard/security", { status: 307 });
  await request("/api/auth/mfa/enroll", { method: "POST", status: 401 });
  await request("/api/auth/mfa/confirm", { method: "POST", body: { secret: "ABCDEFGHIJKLMNOP", code: "000000" }, status: 401 });
  await request("/api/process/pdf", { method: "POST", body: { title: "test", lines: [] }, status: 401 });
  const [encoded, signature] = firstCookie.split("=")[1].split(".");
  const forgedPayload = { ...JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")), userId: secondResponse.user.id };
  const forgedCookie = `ghestiroo_session=${Buffer.from(JSON.stringify(forgedPayload)).toString("base64url")}.${signature}`;
  await request("/dashboard", { cookie: forgedCookie, status: 307 });

  // A NEW setup secret is intentionally returned only to the authenticated enrollee.
  const enrollment = await request(`/api/auth/mfa/enroll?userId=${secondResponse.user.id}`, { method: "POST", cookie: firstCookie });
  assert.ok(enrollment.headers.get("cache-control")?.includes("no-store"));
  const setup = await enrollment.json();
  assert.ok(typeof setup.secret === "string" && typeof setup.otpauthUrl === "string");
  sensitiveValues.push(setup.secret, setup.otpauthUrl);
  assert.ok(decodeURIComponent(setup.otpauthUrl).includes(first.email));
  assert.ok(!decodeURIComponent(setup.otpauthUrl).includes(second.email));
  const confirmed = await request(`/api/auth/mfa/confirm?userId=${secondResponse.user.id}`, {
    method: "POST", cookie: firstCookie, body: { secret: setup.secret, code: totpCode(setup.secret) }
  });
  const confirmation = await confirmed.json();
  assert.ok(confirmation.ok === true && Object.keys(confirmation).length === 1);
  const needsMfa = await request("/api/auth/login", { method: "POST", body: { email: first.email, password: accountPassword }, status: 401 });
  assert.ok((await needsMfa.json()).mfaRequired === true);
  const mfaLogin = await request("/api/auth/login", { method: "POST", body: { email: first.email, password: accountPassword, code: totpCode(setup.secret) } });
  assertPublicUser(await mfaLogin.json(), first.email);
  await request("/api/auth/login", { method: "POST", body: { email: second.email, password: accountPassword } });

  console.log("Recreating app and PostgreSQL containers while preserving the same test volume.");
  await compose(["up", "-d", "--no-build", "--no-deps", "--force-recreate", "--wait", "app"], { timeout: 180_000, label: "Test app recreation" });
  baseUrl = `http://127.0.0.1:${endpoint(await compose(["port", "app", "3000"]))}`;
  await waitForApp();
  await assertDashboard(firstCookie, first.name, second.name);
  await compose(["stop", "app"]);
  await compose(["up", "-d", "--no-deps", "--force-recreate", "--wait", "db"], { timeout: 180_000, label: "Test PostgreSQL recreation" });
  await compose(["up", "-d", "--no-build", "--wait", "app"], { timeout: 180_000, label: "Test app restart" });
  baseUrl = `http://127.0.0.1:${endpoint(await compose(["port", "app", "3000"]))}`;
  await waitForApp();
  await assertDashboard(firstCookie, first.name, second.name);
  await assertDashboard(secondCookie, second.name, first.name);
  await request("/api/auth/login", { method: "POST", body: { email: first.email, password: accountPassword }, status: 401 });
  await request("/api/auth/login", { method: "POST", body: { email: first.email, password: accountPassword, code: totpCode(setup.secret) } });
  await request("/api/auth/login", { method: "POST", body: { email: second.email, password: accountPassword } });

  const legacyFile = join(root, "data", "users.json");
  // No test reads or imports the actual legacy file. Verify the fixture project is still isolated.
  assert.ok(!configuration.services.app.volumes?.some((volume) => volume.source === legacyFile));
  console.log("Compose tests passed: registration, login, email uniqueness, private dashboards, MFA and persistent container recreation.");
} catch (error) {
  console.error(redact(error instanceof Error ? error.message : "Compose integration tests failed."));
  process.exitCode = 1;
} finally {
  if (createdResources) {
    try {
      // Only this run's exact unique project and its verified test-owned named volume are removed.
      await compose(["down", "--volumes", "--remove-orphans"], { timeout: 120_000, label: "Isolated test cleanup" });
      if (!suppliedImage) await run("docker", ["image", "rm", image], { label: "Isolated test image cleanup" });
    } catch (error) {
      console.error(redact(error instanceof Error ? error.message : "Isolated test cleanup failed."));
      process.exitCode = 1;
    }
  }
  const resolvedScratch = resolve(scratch);
  assert.ok(resolvedScratch.startsWith(`${resolve(tmpdir())}${sep}`) && dirname(resolvedScratch) === resolve(tmpdir()));
  await rm(resolvedScratch, { recursive: true, force: true });
}
