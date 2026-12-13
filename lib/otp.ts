import "server-only";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { sessionSecret } from "@/lib/config";
import { sendVerificationSms, type SmsPurpose } from "@/lib/sms";

type PendingRegistration = { firstName: string; lastName: string; email: string; phone: string; passwordHash: string };
export type OtpChallenge = {
  id: string;
  purpose: SmsPurpose;
  phone: string;
  codeHash: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  consumed?: boolean;
  userId?: string;
  registration?: PendingRegistration;
};
type Store = { challenges: OtpChallenge[] };

const path = join(process.cwd(), "data", "auth-challenges.json");
const codeLifetimeMs = 120_000;
const sendLimitWindowMs = 15 * 60_000;
let queue = Promise.resolve();

function locked<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation, operation);
  queue = result.then(() => undefined, () => undefined);
  return result;
}

async function readStore(): Promise<Store> {
  try { return JSON.parse(await readFile(path, "utf8")) as Store; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { challenges: [] };
    throw error;
  }
}

async function writeStore(store: Store): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(store), { mode: 0o600 });
  await rename(temporary, path);
}

function digest(id: string, code: string): string {
  return createHmac("sha256", sessionSecret()).update(`${id}:${code}`).digest("hex");
}

export async function issueOtp(
  purpose: SmsPurpose,
  phone: string,
  data: { userId?: string; registration?: PendingRegistration } = {}
): Promise<{ id: string; expiresIn: number }> {
  return locked(async () => issueInStore(await readStore(), purpose, phone, data));
}

async function issueInStore(store: Store, purpose: SmsPurpose, phone: string, data: { userId?: string; registration?: PendingRegistration }) {
  const now = Date.now();
  store.challenges = store.challenges.filter(challenge => now - challenge.createdAt < 60 * 60_000);
  const recent = store.challenges.filter(challenge => challenge.phone === phone && now - challenge.createdAt < sendLimitWindowMs);
  if (recent.some(challenge => now - challenge.createdAt < codeLifetimeMs)) throw new Error("OTP_COOLDOWN");
  if (recent.length >= 3 || store.challenges.length >= 100) throw new Error("OTP_LIMIT");

  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = digest(id, code);
  await sendVerificationSms(phone, code, purpose);
  const sentAt = Date.now();
  store.challenges.push({ id, purpose, phone, codeHash, createdAt: sentAt,
    expiresAt: sentAt + codeLifetimeMs, attempts: 0, ...data });
  await writeStore(store);
  return { id, expiresIn: codeLifetimeMs / 1000 };
}

export async function verifyOtp(id: string, code: string, purpose: SmsPurpose): Promise<OtpChallenge> {
  return locked(async () => {
    const store = await readStore();
    const challenge = store.challenges.find((item) => item.id === id && item.purpose === purpose);
    if (!challenge || challenge.consumed || challenge.expiresAt <= Date.now()) throw new Error("OTP_EXPIRED");
    const latest = store.challenges.filter((item) => item.phone === challenge.phone && item.purpose === purpose).at(-1);
    if (latest?.id !== id) throw new Error("OTP_EXPIRED");
    if (challenge.attempts >= 5) throw new Error("OTP_LIMIT");
    const actual = Buffer.from(digest(id, code), "hex");
    const expected = Buffer.from(challenge.codeHash, "hex");
    if (!timingSafeEqual(actual, expected)) {
      challenge.attempts += 1;
      await writeStore(store);
      throw new Error(challenge.attempts >= 5 ? "OTP_LIMIT" : "OTP_INVALID");
    }
    // Keep the send timestamp for the cooldown, without retaining the pending registration.
    store.challenges = store.challenges.map(item => item.id === id
      ? { ...item, codeHash: "", consumed: true, userId: undefined, registration: undefined }
      : item);
    await writeStore(store);
    return challenge;
  });
}

export async function resendRegistrationOtp(id: string): Promise<{ id: string; expiresIn: number }> {
  return locked(async () => {
    const store = await readStore();
    const challenge = store.challenges.find(item => item.id === id && item.purpose === "register");
    if (!challenge?.registration || challenge.consumed || Date.now() - challenge.createdAt >= sendLimitWindowMs) {
      throw new Error("OTP_EXPIRED");
    }
    const latest = store.challenges.filter(item => item.phone === challenge.phone && item.purpose === "register").at(-1);
    if (latest?.id !== id) throw new Error("OTP_EXPIRED");
    return issueInStore(store, "register", challenge.phone, { registration: challenge.registration });
  });
}
