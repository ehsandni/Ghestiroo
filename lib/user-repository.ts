import "server-only";
import { randomUUID } from "node:crypto";
import { postgresUserRepository } from "@/lib/postgres-user-repository";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { registrationNames } from "@/lib/person-name";

export type User = {
  id: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  lastLoginAt?: string;
  phone?: string;
  passwordHash: string;
  sessionVersion?: number;
  mfaSecret?: string;
  mfaEnabled: boolean;
  createdAt: string;
};

type UserStore = { users: User[]; loginEvents?: { id: string; userId: string; occurredAt: string }[] };
export type NewUser = Omit<User, "name" | "firstName" | "lastName" | "lastLoginAt"> & { firstName: string; lastName: string };

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findByPhone(phone: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(user: NewUser): Promise<User>;
  update(user: User): Promise<User>;
  updatePasswordIfVersion(userId: string, version: number, passwordHash: string): Promise<User | null>;
  updateName(userId: string, version: number, firstName: string, lastName: string): Promise<boolean>;
  updateEmailIfVersion(userId: string, version: number, email: string): Promise<User | null>;
  recordLogin(userId: string, version: number): Promise<User | null>;
}

const storePath = join(process.cwd(), "data", "users.json");
let writeQueue = Promise.resolve();

async function readStore(): Promise<UserStore> {
  try {
    return JSON.parse(await readFile(storePath, "utf8")) as UserStore;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { users: [] };
    throw error;
  }
}

async function writeStore(store: UserStore): Promise<void> {
  if (store.loginEvents) {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    store.loginEvents = store.loginEvents.filter(event => Date.parse(event.occurredAt) >= cutoff);
  }
  await mkdir(dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(store, null, 2), { encoding: "utf8", mode: 0o600 });
  await rename(temporaryPath, storePath);
}

function enqueueWrite<T>(operation: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(operation, operation);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

const jsonUserRepository: UserRepository = {
  async findByEmail(email) {
    const store = await readStore();
    return store.users.find((user) => user.email === email.toLowerCase()) ?? null;
  },
  async findByPhone(phone) {
    const store = await readStore();
    return store.users.find((user) => user.phone === phone) ?? null;
  },
  async findById(id) {
    const store = await readStore();
    return store.users.find((user) => user.id === id) ?? null;
  },
  create(input) {
    return enqueueWrite(async () => {
      const user: User = { ...input, ...registrationNames(input) };
      const store = await readStore();
      if (store.users.some((existing) => existing.email === user.email)) throw new Error("EMAIL_EXISTS");
      if (user.phone && store.users.some((existing) => existing.phone === user.phone)) throw new Error("PHONE_EXISTS");
      store.users.push(user);
      await writeStore(store);
      return user;
    });
  },
  update(user) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const index = store.users.findIndex((existing) => existing.id === user.id);
      if (index === -1) throw new Error("USER_NOT_FOUND");
      // A stale MFA/profile snapshot must never restore an old password or session.
      if ((store.users[index].sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) throw new Error("USER_VERSION_CONFLICT");
      // Login metadata belongs to recordLogin, never to a stale MFA snapshot.
      store.users[index] = { ...user, lastLoginAt: store.users[index].lastLoginAt };
      await writeStore(store);
      return store.users[index];
    });
  },
  recordLogin(userId, version) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const user = store.users.find((item) => item.id === userId);
      if (!user || (user.sessionVersion ?? 0) !== version) return null;
      user.lastLoginAt = new Date().toISOString();
      (store.loginEvents ??= []).push({ id: randomUUID(), userId, occurredAt: user.lastLoginAt });
      await writeStore(store);
      return user;
    });
  },
  updateName(userId, version, firstName, lastName) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const user = store.users.find(item => item.id === userId);
      if (!user || (user.sessionVersion ?? 0) !== version) return false;
      Object.assign(user, registrationNames({ firstName, lastName }));
      await writeStore(store);
      return true;
    });
  },
  updateEmailIfVersion(userId, version, email) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const index = store.users.findIndex((user) => user.id === userId);
      const user = store.users[index];
      if (!user || (user.sessionVersion ?? 0) !== version) return null;
      const normalizedEmail = email.trim().toLowerCase();
      if (store.users.some((other) => other.id !== userId && other.email.toLowerCase() === normalizedEmail)) throw new Error("EMAIL_EXISTS");
      const updated = { ...user, email: normalizedEmail, sessionVersion: version + 1 };
      store.users[index] = updated;
      await writeStore(store);
      return updated;
    });
  },
  updatePasswordIfVersion(userId, version, passwordHash) {
    return enqueueWrite(async () => {
      const store = await readStore();
      const index = store.users.findIndex((user) => user.id === userId);
      const user = store.users[index];
      if (!user || (user.sessionVersion ?? 0) !== version) return null;
      const updated = { ...user, passwordHash, sessionVersion: version + 1 };
      store.users[index] = updated;
      await writeStore(store);
      return updated;
    });
  }
};

// Use the configured database for every authentication flow, not just login.
export const fileUserRepository: UserRepository = process.env.PGHOST || process.env.DATABASE_URL
  ? postgresUserRepository
  : jsonUserRepository;
