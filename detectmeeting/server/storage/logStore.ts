import { unlink } from "node:fs/promises";
import { getErrorLogPath } from "../utils/filePaths";
import {
  getLegacyMeetingLogPath,
  resolveMeetingLogPath,
} from "../utils/meetingFileNames";

export async function deleteMeetingLog(meetingId: string): Promise<boolean> {
  const targetPath = await resolveMeetingLogPath(meetingId);
  const legacyPath = getLegacyMeetingLogPath(meetingId);
  const targetDeleted = await deleteFileIfExists(targetPath);
  const legacyDeleted =
    targetPath === legacyPath ? false : await deleteFileIfExists(legacyPath);

  return targetDeleted || legacyDeleted;
}

export async function deleteErrorLog(): Promise<boolean> {
  return deleteFileIfExists(getErrorLogPath());
}

async function deleteFileIfExists(filePath: string): Promise<boolean> {
  try {
    await unlink(filePath);
    return true;
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return false;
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
