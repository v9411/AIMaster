import { promises as fs } from "node:fs";
import { dirname } from "node:path";

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const content = await fs.readFile(filePath, "utf-8");
    const normalizedContent = content.replace(/^\uFEFF/, "");

    if (normalizedContent.trim() === "") {
      return fallback;
    }

    return JSON.parse(normalizedContent) as T;
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return fallback;
    }

    throw new Error(`Failed to read JSON file: ${filePath}`, {
      cause: error,
    });
  }
}

export async function writeJsonFile<T>(filePath: string, data: T): Promise<void> {
  try {
    await ensureDir(dirname(filePath));
    const serialized = `${JSON.stringify(data, null, 2)}\n`;
    await fs.writeFile(filePath, serialized, "utf-8");
  } catch (error) {
    throw new Error(`Failed to write JSON file: ${filePath}`, {
      cause: error,
    });
  }
}

function isFileNotFoundError(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
