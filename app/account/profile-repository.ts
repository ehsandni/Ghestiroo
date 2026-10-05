import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { EMPTY_PROFILE, validateProfile, type Profile } from "./profile-model";

const directory = join(process.cwd(), "data", "account-profiles");
const maximumStoredBytes = 8 * 1024;

function profilePath(userId: string): string {
  if (!userId || userId.length > 200) throw new Error("INVALID_PROFILE_OWNER");
  const filename = createHash("sha256").update(userId).digest("hex");
  return join(directory, `${filename}.json`);
}

/** Development file storage, independent of the authentication repository. */
export async function getProfile(userId: string): Promise<Profile> {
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

export async function persistProfile(userId: string, input: Profile): Promise<Profile> {
  const parsed = validateProfile(input, { allowPartial: true });
  if (!parsed.success) throw new Error("INVALID_PROFILE");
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
