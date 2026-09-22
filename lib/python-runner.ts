import "server-only";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { pythonBinary } from "@/lib/config";

const processorScript = join(process.cwd(), "services", "processor.py");

function configuredPythonPackages() {
  const path = process.env.GHESTIROO_PYTHON_PACKAGES;
  return path ? resolve(/* turbopackIgnore: true */ process.cwd(), path) : undefined;
}

export class ProcessorError extends Error {
  constructor(message: string, public readonly status = 500) {
    super(message);
  }
}

export async function runProcessor(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonBinary(), [processorScript, ...args], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PYTHONPATH: [configuredPythonPackages(), process.env.PYTHONPATH].filter(Boolean).join(delimiter)
      },
      windowsHide: true
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", () => reject(new ProcessorError("سرویس پردازش پایتون در دسترس نیست. PYTHON_BIN را تنظیم کنید.")));
    child.on("close", (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new ProcessorError(stderr.trim() || "پردازش فایل ناموفق بود.", 422));
    });
  });
}

export async function withTemporaryFile<T>(
  extension: string,
  contents: Uint8Array | string,
  callback: (filePath: string, workingDirectory: string) => Promise<T>
): Promise<T> {
  const base = join(tmpdir(), "ghestiroo-");
  await mkdir(tmpdir(), { recursive: true });
  const directory = await mkdtemp(base);
  const filePath = join(directory, `input.${extension.replace(/^\./, "")}`);
  try {
    await writeFile(filePath, contents);
    return await callback(filePath, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function readOutput(path: string): Promise<Buffer> {
  return readFile(path);
}
