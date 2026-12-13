import { readFile,writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect } from "@playwright/test";

const logPath = resolve("e2e-web-server.log");

export async function smsCode(purpose: "register" | "login" | "reset" | "passenger", phone: string): Promise<string> {
  let latest = "";
  await expect.poll(async () => {
    const log = await readFile(logPath, "utf8").catch(() => "");
    const matches = [...log.matchAll(/\[SMS_TEST\] purpose=(register|login|reset|passenger) phone=(\d{11}) code=(\d{6})/g)];
    latest = matches.filter((match) => match[1] === purpose && match[2] === phone).at(-1)?.[3] ?? "";
    return latest;
  }, { timeout: 10_000 }).toMatch(/^\d{6}$/);
  return latest;
}

export async function elapseOtpCooldown(phone:string) {
  const path="data/auth-challenges.json"; const store=JSON.parse(await readFile(path,"utf8"));
  for(const challenge of store.challenges) if(challenge.phone===phone) challenge.createdAt-=120_001;
  await writeFile(path,JSON.stringify(store));
}
