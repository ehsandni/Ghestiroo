import { createDecipheriv, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { z } from "zod";

const userSchema = z.object({
  id: z.string().uuid().transform((id) => id.toLowerCase()),
  email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  name: z.string().trim().min(2).max(80),
  phone: z.string().regex(/^09[0-9]{9}$/).optional(),
  sessionVersion: z.number().int().nonnegative().optional(),
  passwordHash: z.string().max(2048).regex(/^\$argon2id\$v=19\$m=\d+,t=\d+,p=\d+\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/),
  mfaSecret: z.string().max(4096).optional(),
  mfaEnabled: z.boolean(),
  createdAt: z.string().datetime({ offset: true })
}).strict();

function encryptedMfaIsValid(value) {
  if (!value) return true;
  const parts = value.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
  const [iv, tag, ciphertext] = parts.map((part) => Buffer.from(part, "base64url"));
  if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) return false;
  let key = process.env.MFA_ENCRYPTION_KEY ? Buffer.from(process.env.MFA_ENCRYPTION_KEY, "base64") : null;
  if (!key || key.length !== 32) {
    if (process.env.NODE_ENV === "production") return false;
    key = createHash("sha256").update("development-only-mfa-encryption-key").digest();
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    return /^[A-Z2-7]{16,128}$/.test(plaintext);
  } catch {
    return false;
  }
}

function sameRecord(existing, user) {
  return existing.id === user.id && existing.email === user.email && existing.name === user.name
    && (existing.phone ?? undefined) === user.phone && existing.session_version === (user.sessionVersion ?? 0)
    && existing.password_hash === user.passwordHash && (existing.mfa_secret ?? undefined) === user.mfaSecret
    && existing.mfa_enabled === user.mfaEnabled && new Date(existing.created_at).toISOString() === new Date(user.createdAt).toISOString();
}

export async function importUsers(pool, filename, { dryRun = true } = {}) {
  const content = JSON.parse(await readFile(filename, "utf8"));
  if (!content || !Array.isArray(content.users)) throw new Error("IMPORT_FORMAT_INVALID: expected { users: [] }.");
  const summary = { dryRun, total: content.users.length, imported: 0, skipped: 0, rejected: 0, rejections: [] };
  const client = await pool.connect();
  const reject = (index, reason) => {
    summary.rejected++;
    summary.rejections.push({ index: index + 1, reason });
  };
  try {
    await client.query("BEGIN");
    for (const [index, raw] of content.users.entries()) {
      const parsed = userSchema.safeParse(raw);
      if (!parsed.success) { reject(index, "INVALID_RECORD"); continue; }
      const user = parsed.data;
      if ((user.mfaEnabled && !user.mfaSecret) || !encryptedMfaIsValid(user.mfaSecret)) {
        reject(index, "INVALID_MFA_CIPHERTEXT_OR_KEY"); continue;
      }
      // Even dry-run inserts within a rolled-back transaction, so duplicate input and
      // actual database constraints are checked identically without changing stored data.
      await client.query("SAVEPOINT import_record");
      try {
        const inserted = await client.query(`INSERT INTO users
          (id, email, name, phone, password_hash, session_version, mfa_secret, mfa_enabled, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING id`,
          [user.id, user.email, user.name, user.phone ?? null, user.passwordHash, user.sessionVersion ?? 0, user.mfaSecret ?? null, user.mfaEnabled, user.createdAt]);
        if (inserted.rowCount === 1) summary.imported++;
        else {
          const existing = await client.query("SELECT * FROM users WHERE id = $1 OR email = $2 OR ($3::text IS NOT NULL AND phone = $3)", [user.id, user.email, user.phone ?? null]);
          if (existing.rows.length === 1 && sameRecord(existing.rows[0], user)) summary.skipped++;
          else reject(index, "ID_OR_EMAIL_CONFLICT");
        }
        await client.query("RELEASE SAVEPOINT import_record");
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT import_record");
        await client.query("RELEASE SAVEPOINT import_record");
        // Recover only rejected input/constraints; connection failures must abort safely.
        if (typeof error?.code === "string" && /^(22|23)/.test(error.code)) reject(index, "DATABASE_CONSTRAINT_REJECTED");
        else throw error;
      }
    }
    await client.query(dryRun ? "ROLLBACK" : "COMMIT");
    return summary;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
