import { promises as fs } from "node:fs";

import type { TranscriptItem } from "../types";
import {
  getLegacyMeetingTranscriptRawPath,
  getLegacyMeetingTranscriptTextPath,
  resolveMeetingTranscriptRawPath,
  resolveMeetingTranscriptTextPath,
} from "../utils/meetingFileNames";
import {
  appendTranscriptItem as appendRawTranscriptItem,
  appendTranscriptText as appendTextTranscript,
  readTextFile,
} from "./textFileStore";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export async function appendMeetingTranscriptText(
  meetingId: string,
  transcriptText: string,
): Promise<void> {
  const targetPath = await resolveMeetingTranscriptTextPath(meetingId);
  const legacyPath = getLegacyMeetingTranscriptTextPath(meetingId);

  if (targetPath !== legacyPath) {
    const existingText = await readTextFile(targetPath);

    if (existingText === "") {
      const legacyText = await readTextFile(legacyPath);

      if (legacyText !== "") {
        await appendTextTranscript(targetPath, legacyText);
      }
    }
  }

  await appendTextTranscript(targetPath, transcriptText);
}

export async function appendMeetingTranscriptItem(
  meetingId: string,
  transcriptItem: TranscriptItem,
): Promise<TranscriptItem[]> {
  const targetPath = await resolveMeetingTranscriptRawPath(meetingId);
  const legacyPath = getLegacyMeetingTranscriptRawPath(meetingId);

  if (targetPath === legacyPath) {
    return appendRawTranscriptItem(targetPath, transcriptItem);
  }

  const existingItems = await readJsonFile<TranscriptItem[] | null>(targetPath, null);
  const baseItems =
    existingItems ?? (await readJsonFile<TranscriptItem[]>(legacyPath, []));
  const nextItems = [...baseItems, transcriptItem];

  await writeJsonFile(targetPath, nextItems);

  return nextItems;
}

export async function getMeetingTranscriptItems(meetingId: string): Promise<TranscriptItem[]> {
  const targetPath = await resolveMeetingTranscriptRawPath(meetingId);
  const items = await readJsonFile<TranscriptItem[]>(targetPath, []);

  if (items.length > 0) {
    return items;
  }

  const legacyPath = getLegacyMeetingTranscriptRawPath(meetingId);
  return targetPath === legacyPath
    ? items
    : readJsonFile<TranscriptItem[]>(legacyPath, []);
}

export async function getMeetingTranscriptText(meetingId: string): Promise<string> {
  const targetPath = await resolveMeetingTranscriptTextPath(meetingId);
  const text = await readTextFile(targetPath);

  if (text !== "") {
    return text;
  }

  const legacyPath = getLegacyMeetingTranscriptTextPath(meetingId);
  return targetPath === legacyPath ? text : readTextFile(legacyPath);
}

export async function clearMeetingTranscripts(meetingId: string): Promise<void> {
  await deleteFileIfExists(await resolveMeetingTranscriptTextPath(meetingId));
  await deleteFileIfExists(getLegacyMeetingTranscriptTextPath(meetingId));
  await deleteFileIfExists(await resolveMeetingTranscriptRawPath(meetingId));
  await deleteFileIfExists(getLegacyMeetingTranscriptRawPath(meetingId));
}

async function deleteFileIfExists(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return;
    }

    throw error;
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
