import type { Meeting } from "../types";
import { getMeetingsFilePath } from "../utils/filePaths";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export async function getMeetings(): Promise<Meeting[]> {
  return readJsonFile<Meeting[]>(getMeetingsFilePath(), []);
}

export async function saveMeetings(meetings: Meeting[]): Promise<void> {
  await writeJsonFile(getMeetingsFilePath(), meetings);
}
