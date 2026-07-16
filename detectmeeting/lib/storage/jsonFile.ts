import { promises as fs } from "node:fs";
import path from "node:path";
import { createId } from "@/lib/storage/id";

async function ensureArrayFile(filePath: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });

  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, "[]\n", "utf8");
  }
}

export async function readJsonArray<T>(filePath: string): Promise<T[]> {
  await ensureArrayFile(filePath);
  const raw = await fs.readFile(filePath, "utf8");

  if (!raw.trim()) {
    return [];
  }

  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error(`JSON 저장소 형식이 올바르지 않습니다: ${filePath}`);
  }

  return parsed as T[];
}

export async function writeJsonArrayAtomic<T>(filePath: string, items: T[]): Promise<void> {
  await ensureArrayFile(filePath);
  const tempPath = `${filePath}.${createId("tmp")}.tmp`;
  const payload = `${JSON.stringify(items, null, 2)}\n`;

  await fs.writeFile(tempPath, payload, "utf8");
  await fs.rename(tempPath, filePath);
}

export async function writeJsonArray<T>(filePath: string, items: T[]): Promise<void> {
  await ensureArrayFile(filePath);
  const payload = `${JSON.stringify(items, null, 2)}\n`;
  await fs.writeFile(filePath, payload, "utf8");
}
