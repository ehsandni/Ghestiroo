import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

// Explicit local setup only. Never overwrite an existing configuration or print keys.
try {
  let content = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  const password = randomBytes(32).toString("base64url");
  const values = {
    NEXT_PUBLIC_APP_URL: "http://localhost:3003",
    POSTGRES_PASSWORD: password,
    PGPASSWORD: password,
    SESSION_SECRET: randomBytes(48).toString("base64url"),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString("base64")
  };
  for (const [name, value] of Object.entries(values)) content = content.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`);
  await writeFile(new URL("../.env.compose.local", import.meta.url), content, { flag: "wx", mode: 0o600 });
  console.log("Created ignored .env.compose.local with random local keys. Keep it and your PostgreSQL volume together; no secrets were printed.");
} catch (error) {
  console.error(error?.code === "EEXIST" ? ".env.compose.local already exists and was preserved." : "Could not create local Compose configuration.");
  process.exitCode = 1;
}
