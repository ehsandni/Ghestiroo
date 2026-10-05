import "server-only";
import { postgresUserRepository } from "@/lib/postgres-user-repository";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type User = {
  id: string;
  email: string;
  name: string;
  phone?: string;
  passwordHash: string;
  sessionVersion?: number;
  mfaSecret?: string;
  mfaEnabled: boolean;
  createdAt: string;
};

type UserStore = { users: User[] };

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findByPhone(phone: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(user: User): Promise<User>;
  update(user: User): Promise<User>;
  updatePasswordIfVersion(userId: string, version: number, passwordHash: string): Promise<User | null>;
  updateEmailIfVersion(userId: string, version: number, email: string): Promise<User | null>;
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
  create(user) {
    return enqueueWrite(async () => {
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
      store.users[index] = user;
      await writeStore(store);
      return user;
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
