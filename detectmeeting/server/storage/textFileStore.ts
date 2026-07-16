import { promises as fs } from "node:fs";
import { dirname } from "node:path";
import type { TranscriptItem } from "../types";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export async function readTextFile(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return "";
    }

    throw new Error(`Failed to read text file: ${filePath}`, {
      cause: error,
    });
  }
}

export async function appendTextFile(filePath: string, content: string): Promise<void> {
  try {
    await fs.mkdir(dirname(filePath), { recursive: true });
    await fs.appendFile(filePath, content, "utf-8");
  } catch (error) {
    throw new Error(`Failed to append text file: ${filePath}`, {
      cause: error,
    });
  }
}

export async function appendTranscriptText(
  filePath: string,
  transcriptText: string,
): Promise<void> {
  const content = transcriptText.endsWith("\n") ? transcriptText : `${transcriptText}\n`;
  await appendTextFile(filePath, content);
}

export async function appendTranscriptItem(
  filePath: string,
  transcriptItem: TranscriptItem,
): Promise<TranscriptItem[]> {
  const existingItems = await readJsonFile<TranscriptItem[]>(filePath, []);
  const nextItems = [...existingItems, transcriptItem];

  await writeJsonFile(filePath, nextItems);

  return nextItems;
}

function isFileNotFoundError(error: unknown): error is NodeJS.ErrnoException {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
