import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { getPool } from "@/lib/db";
import { registrationNames } from "@/lib/person-name";
import type { NewUser } from "@/lib/user-repository";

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

// Keep authentication behind this contract when the identity source moves to LMS.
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

type UserRow = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  password_hash: string;
  session_version: number;
  mfa_secret: string | null;
  mfa_enabled: boolean;
  created_at: Date;
  first_name?: string | null;
  last_name?: string | null;
  last_login_at?: Date | null;
};

const userColumns = "id, email, name, phone, password_hash, session_version, mfa_secret, mfa_enabled, created_at, first_name, last_name, last_login_at";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.first_name && row.last_name ? `${row.first_name} ${row.last_name}` : row.name,
    ...(row.first_name == null ? {} : { firstName: row.first_name }),
    ...(row.last_name == null ? {} : { lastName: row.last_name }),
    ...(row.last_login_at == null ? {} : { lastLoginAt: row.last_login_at.toISOString() }),
    ...(row.phone === null ? {} : { phone: row.phone }),
    passwordHash: row.password_hash,
    sessionVersion: row.session_version,
    ...(row.mfa_secret === null ? {} : { mfaSecret: row.mfa_secret }),
    mfaEnabled: row.mfa_enabled,
    createdAt: row.created_at.toISOString()
  };
}

function rethrowRepositoryError(error: unknown): never {
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505" && "constraint" in error) {
    if (error.constraint === "users_email_key") throw new Error("EMAIL_EXISTS");
    if (error.constraint === "users_phone_unique") throw new Error("PHONE_EXISTS");
  }
  if (error instanceof Error && error.message === "USER_NOT_FOUND") throw new Error("USER_NOT_FOUND");
  if (error instanceof Error && error.message === "USER_VERSION_CONFLICT") throw new Error("USER_VERSION_CONFLICT");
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
      const result = await this.pool.query<UserRow>(`SELECT ${userColumns} FROM users WHERE email = $1`, [email.trim().toLowerCase()]);
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async findByPhone(phone: string): Promise<User | null> {
    try {
      const result = await this.pool.query<UserRow>(`SELECT ${userColumns} FROM users WHERE phone = $1`, [phone]);
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async findById(id: string): Promise<User | null> {
    if (!uuidPattern.test(id)) return null;
    try {
      const result = await this.pool.query<UserRow>(`SELECT ${userColumns} FROM users WHERE id = $1`, [id]);
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async create(input: NewUser): Promise<User> {
    const user = { ...input, ...registrationNames(input) };
    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (id, email, name, phone, password_hash, session_version, mfa_secret, mfa_enabled, created_at, first_name, last_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${userColumns}`,
        [user.id, user.email.trim().toLowerCase(), user.name, user.phone ?? null, user.passwordHash, user.sessionVersion ?? 0, user.mfaSecret ?? null, user.mfaEnabled, user.createdAt, user.firstName, user.lastName]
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
        `UPDATE users SET email = $2, name = $3, phone = $4, password_hash = $5, session_version = $6, mfa_secret = $7, mfa_enabled = $8, created_at = $9
         WHERE id = $1 AND session_version = $6 RETURNING ${userColumns}`,
        [user.id, user.email.trim().toLowerCase(), user.name, user.phone ?? null, user.passwordHash, user.sessionVersion ?? 0, user.mfaSecret ?? null, user.mfaEnabled, user.createdAt]
      );
      if (!result.rows[0]) throw new Error("USER_VERSION_CONFLICT");
      return toUser(result.rows[0]);
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async recordLogin(userId: string, version: number): Promise<User | null> {
    if (!uuidPattern.test(userId)) return null;
    try {
      const result = await this.pool.query<UserRow>(
        `WITH signed_in AS (
           UPDATE users SET last_login_at = clock_timestamp()
           WHERE id = $1 AND session_version = $2 RETURNING ${userColumns}
         ), recorded AS (
           INSERT INTO website_login_events (id, user_id, occurred_at)
           SELECT $3, id, last_login_at FROM signed_in RETURNING id
         ) SELECT ${userColumns} FROM signed_in`,
        [userId, version, randomUUID()]
      );
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async updateName(userId: string, version: number, firstName: string, lastName: string) {
    const result = await this.pool.query(
      "UPDATE users SET first_name = $3, last_name = $4, name = $5 WHERE id = $1 AND session_version = $2",
      [userId, version, firstName, lastName, firstName + " " + lastName]
    );
    return result.rowCount === 1;
  }

  async updateEmailIfVersion(userId: string, version: number, email: string): Promise<User | null> {
    if (!uuidPattern.test(userId)) return null;
    try {
      const result = await this.pool.query<UserRow>(
        `UPDATE users SET email = $3, session_version = session_version + 1
         WHERE id = $1 AND session_version = $2 RETURNING ${userColumns}`,
        [userId, version, email.trim().toLowerCase()]
      );
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }

  async updatePasswordIfVersion(userId: string, version: number, passwordHash: string): Promise<User | null> {
    if (!uuidPattern.test(userId)) return null;
    try {
      const result = await this.pool.query<UserRow>(
        `UPDATE users SET password_hash = $3, session_version = session_version + 1
         WHERE id = $1 AND session_version = $2 RETURNING ${userColumns}`,
        [userId, version, passwordHash]
      );
      return result.rows[0] ? toUser(result.rows[0]) : null;
    } catch (error) {
      return rethrowRepositoryError(error);
    }
  }
}

// PostgreSQL is the only runtime store. Legacy JSON is read only by explicit import.
export const postgresUserRepository: UserRepository = new PostgresUserRepository();
