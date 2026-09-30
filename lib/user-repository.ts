import "server-only";
import type { Pool } from "pg";
import { getPool } from "@/lib/db";

export type User = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  mfaSecret?: string;
  mfaEnabled: boolean;
  createdAt: string;
};

// Keep authentication behind this contract when the identity source moves to LMS.
export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(user: User): Promise<User>;
  update(user: User): Promise<User>;
}

type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  mfa_secret: string | null;
  mfa_enabled: boolean;
  created_at: Date;
};

const userColumns = "id, email, name, password_hash, mfa_secret, mfa_enabled, created_at";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    ...(row.mfa_secret === null ? {} : { mfaSecret: row.mfa_secret }),
    mfaEnabled: row.mfa_enabled,
    createdAt: row.created_at.toISOString()
  };
}

function rethrowRepositoryError(error: unknown): never {
  if (
    typeof error === "object" && error !== null &&
    "code" in error && error.code === "23505" &&
    "constraint" in error && error.constraint === "users_email_key"
  ) {
    throw new Error("EMAIL_EXISTS");
  }
  if (error instanceof Error && error.message === "USER_NOT_FOUND") throw new Error("USER_NOT_FOUND");
  // PostgreSQL error details may contain rejected rows, hashes or encrypted secrets.
  throw new Error("USER_REPOSITORY_UNAVAILABLE");
}

export class PostgresUserRepository implements UserRepository {
  constructor(private readonly database?: Pick<Pool, "query">) {}

  private get pool(): Pick<Pool, "query"> {
    return this.database ?? getPool();
  }

  async findByEmail(email: string): Promise<User | null> {
    try {
      const result = await this.pool.query<UserRow>(
        `SELECT ${userColumns} FROM users WHERE email = $1`,
        [email.trim().toLowerCase()]
      );
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async findById(id: string): Promise<User | null> {
    // A malformed signed session must not turn a user lookup into a SQL error.
    if (!uuidPattern.test(id)) return null;
    try {
      const result = await this.pool.query<UserRow>(
        `SELECT ${userColumns} FROM users WHERE id = $1`,
        [id]
      );
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async create(user: User): Promise<User> {
    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (${userColumns}) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${userColumns}`,
        [user.id, user.email.trim().toLowerCase(), user.name, user.passwordHash, user.mfaSecret ?? null, user.mfaEnabled, user.createdAt]
      );
      return toUser(result.rows[0]);
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async update(user: User): Promise<User> {
    if (!uuidPattern.test(user.id)) throw new Error("USER_NOT_FOUND");
    try {
      const result = await this.pool.query<UserRow>(
        `UPDATE users SET email = $2, name = $3, password_hash = $4, mfa_secret = $5, mfa_enabled = $6, created_at = $7 WHERE id = $1 RETURNING ${userColumns}`,
        [user.id, user.email.trim().toLowerCase(), user.name, user.passwordHash, user.mfaSecret ?? null, user.mfaEnabled, user.createdAt]
      );
      if (!result.rows[0]) throw new Error("USER_NOT_FOUND");
      return toUser(result.rows[0]);
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }
}

// PostgreSQL is the only runtime store. Legacy JSON is read only by explicit import.
export const userRepository: UserRepository = new PostgresUserRepository();
