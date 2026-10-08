import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { EMPTY_PROFILE, validateProfile, type Profile } from "./profile-model";
import { getPool } from "@/lib/db";

const directory = join(process.cwd(), "data", "account-profiles");
const maximumStoredBytes = 8 * 1024;

function profilePath(userId: string): string {
  if (!userId || userId.length > 200) throw new Error("INVALID_PROFILE_OWNER");
  const filename = createHash("sha256").update(userId).digest("hex");
  return join(directory, `${filename}.json`);
}

/** Retained for development and the non-destructive legacy import. */
async function getFileProfile(userId: string): Promise<Profile> {
  const path = profilePath(userId);
  let handle;
  try {
    handle = await open(path, "r");
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...EMPTY_PROFILE };
    throw new Error("PROFILE_READ_FAILED");
  }

  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > maximumStoredBytes) throw new Error("INVALID_PROFILE_STORE");
    const stored: unknown = JSON.parse(await handle.readFile("utf8"));
    if (!stored || typeof stored !== "object" || Array.isArray(stored) || !("version" in stored) || stored.version !== 1 || !("profile" in stored)) {
      throw new Error("INVALID_PROFILE_STORE");
    }
    // Previously saved "other" is now an unselected gender, preserving all
    // remaining fields so the owner can choose one of the two current options.
    const legacy = stored.profile;
    const input = legacy && typeof legacy === "object" && !Array.isArray(legacy) && "gender" in legacy && legacy.gender === "other" ? { ...legacy, gender: "" } : legacy;
    const result = validateProfile(input, { allowPartial: true });
    if (!result.success) throw new Error("INVALID_PROFILE_STORE");
    return result.profile;
  } catch {
    // No account fields or filesystem details are included in surfaced errors.
    throw new Error("PROFILE_READ_FAILED");
  } finally {
    await handle.close();
  }
}

export async function getProfile(userId: string): Promise<Profile> {
  if (!process.env.PGHOST && !process.env.DATABASE_URL) return getFileProfile(userId);
  try {
    const result = await getPool().query<{ profile_data: Profile | null }>("SELECT profile_data FROM users WHERE id = $1", [userId]);
    if (!result.rows[0]) throw new Error("PROFILE_OWNER_NOT_FOUND");
    let profile = result.rows[0].profile_data;
    if (profile === null) {
      const legacy = await getFileProfile(userId);
      // COALESCE prevents an import racing with a profile edit from undoing it.
      const imported = await getPool().query<{ profile_data: Profile }>(
        "UPDATE users SET profile_data = COALESCE(profile_data, $2::json) WHERE id = $1 RETURNING profile_data",
        [userId, JSON.stringify(legacy)]
      );
      profile = imported.rows[0]?.profile_data;
    }
    const validated = validateProfile(profile, { allowPartial: true });
    if (!validated.success) throw new Error("INVALID_PROFILE_STORE");
    return validated.profile;
  } catch {
    throw new Error("PROFILE_READ_FAILED");
  }
}

export async function persistProfile(userId: string, input: Profile): Promise<Profile> {
  const parsed = validateProfile(input, { allowPartial: true });
  if (!parsed.success) throw new Error("INVALID_PROFILE");
  if (process.env.PGHOST || process.env.DATABASE_URL) {
    try {
      const result = await getPool().query("UPDATE users SET profile_data = $2::json WHERE id = $1 RETURNING id", [userId, JSON.stringify(parsed.profile)]);
      if (!result.rows.length) throw new Error("PROFILE_OWNER_NOT_FOUND");
      return parsed.profile;
    } catch {
      throw new Error("PROFILE_WRITE_FAILED");
    }
  }
  const path = profilePath(userId);
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  const contents = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), profile: parsed.profile });
  if (Buffer.byteLength(contents, "utf8") > maximumStoredBytes) throw new Error("PROFILE_TOO_LARGE");

  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    await writeFile(temporaryPath, contents, { encoding: "utf8", mode: 0o600, flag: "wx" });
    await rename(temporaryPath, path);
  } finally {
    // Only this write's random temporary file is eligible for cleanup.
    await unlink(temporaryPath).catch(() => undefined);
  }
  return parsed.profile;
}
