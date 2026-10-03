import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { sessionSecret } from "@/lib/config";

type Entry = { key: string; failures: number; since: number; lockedUntil: number };
const path = join(process.cwd(), "data", "auth-throttle.json");
let queue = Promise.resolve();
function locked<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation, operation);
  queue = result.then(() => undefined, () => undefined);
  return result;
}
function keyFor(identifier: string): string {
  return createHmac("sha256", sessionSecret()).update(identifier.toLowerCase()).digest("hex");
}
async function read(): Promise<Entry[]> {
  try { return JSON.parse(await readFile(path, "utf8")) as Entry[]; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
async function write(entries: Entry[]): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(entries), { mode: 0o600 });
  await rename(temporary, path);
}
export async function isLoginBlocked(identifier: string): Promise<boolean> {
  return locked(async () => (await read()).some((entry) => entry.key === keyFor(identifier) && entry.lockedUntil > Date.now()));
}
export async function noteLoginFailure(identifier: string): Promise<void> {
  await locked(async () => {
    const now = Date.now();
    const entries = (await read()).filter((entry) => now - entry.since < 60 * 60_000);
    const key = keyFor(identifier);
    let entry = entries.find((item) => item.key === key);
    if (!entry || now - entry.since > 15 * 60_000) {
      entry = { key, failures: 0, since: now, lockedUntil: 0 };
      entries.push(entry);
    }
    entry.failures += 1;
    if (entry.failures >= 5) entry.lockedUntil = now + 15 * 60_000;
    await write(entries);
  });
}
export async function clearLoginFailures(identifier: string): Promise<void> {
  await locked(async () => write((await read()).filter((entry) => entry.key !== keyFor(identifier))));
}
