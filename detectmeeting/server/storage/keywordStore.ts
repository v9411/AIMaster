import type { KeywordRule } from "../types";
import { getKeywordsFilePath } from "../utils/filePaths";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export async function getKeywords(): Promise<KeywordRule[]> {
  return (await readJsonFile<KeywordRule[]>(getKeywordsFilePath(), [])).sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
}

export async function saveKeywords(keywords: KeywordRule[]): Promise<void> {
  await writeJsonFile(getKeywordsFilePath(), keywords);
}
