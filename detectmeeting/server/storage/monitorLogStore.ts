import { promises as fs } from "node:fs";
import path from "node:path";

import { appPaths } from "@/lib/utils/paths";
import { readJsonArray, writeJsonArray } from "@/lib/storage/jsonFile";
import type { MonitorLogEntry } from "@/lib/types/api";

export async function listMonitorLogs(): Promise<MonitorLogEntry[]> {
  return (await readJsonArray<MonitorLogEntry>(appPaths.monitorLogsJson)).sort((left, right) =>
    right.triggeredAt.localeCompare(left.triggeredAt),
  );
}

export async function appendMonitorLog(entry: MonitorLogEntry): Promise<void> {
  const logs = await listMonitorLogs();
  logs.push(entry);
  await writeJsonArray(appPaths.monitorLogsJson, logs);
}

export async function clearMonitorLogs(): Promise<number> {
  const logs = await listMonitorLogs();
  await writeJsonArray(appPaths.monitorLogsJson, []);
  return logs.length;
}

export async function clearMonitorCaptures(): Promise<number> {
  try {
    const captureEntries = (await fs.readdir(appPaths.monitorCapturesDir, {
      withFileTypes: true,
    })).filter((entry) => entry.isFile());

    await Promise.all(
      captureEntries.map(async (entry) => {
        await fs.unlink(path.join(appPaths.monitorCapturesDir, entry.name));
      }),
    );

    return captureEntries.length;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return 0;
    }

    throw error;
  }
}

export async function deleteMonitorLog(logId: string): Promise<MonitorLogEntry | null> {
  const logs = await listMonitorLogs();
  const index = logs.findIndex((entry) => entry.id === logId);

  if (index < 0) {
    return null;
  }

  const [deletedLog] = logs.splice(index, 1);
  await writeJsonArray(appPaths.monitorLogsJson, logs);
  return deletedLog;
}

export async function deleteMonitorLogsByReportId(reportId: string): Promise<MonitorLogEntry[]> {
  const logs = await listMonitorLogs();
  const deletedLogs = logs.filter((entry) => entry.reportId === reportId);

  if (deletedLogs.length === 0) {
    return [];
  }

  const nextLogs = logs.filter((entry) => entry.reportId !== reportId);
  await writeJsonArray(appPaths.monitorLogsJson, nextLogs);

  return deletedLogs;
}

export async function deleteMonitorCapture(capturePath: string): Promise<boolean> {
  const fileName = path.basename(capturePath);
  const targetPath = path.join(appPaths.monitorCapturesDir, fileName);

  try {
    await fs.unlink(targetPath);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

export async function deleteMonitorCaptures(capturePaths: string[]): Promise<number> {
  let deletedCount = 0;

  for (const capturePath of capturePaths) {
    if (await deleteMonitorCapture(capturePath)) {
      deletedCount += 1;
    }
  }

  return deletedCount;
}
