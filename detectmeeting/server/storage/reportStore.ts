import type { ReportRecord } from "../types";
import { getReportsFilePath } from "../utils/filePaths";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export async function getReports(): Promise<ReportRecord[]> {
  return (await readJsonFile<ReportRecord[]>(getReportsFilePath(), [])).sort((left, right) =>
    getReportSortTimestamp(right).localeCompare(getReportSortTimestamp(left)),
  );
}

export async function saveReports(reports: ReportRecord[]): Promise<void> {
  await writeJsonFile(getReportsFilePath(), reports);
}

export async function deleteReport(reportId: string): Promise<boolean> {
  const reports = await getReports();
  const nextReports = reports.filter((report) => report.id !== reportId);

  if (nextReports.length === reports.length) {
    return false;
  }

  await saveReports(nextReports);
  return true;
}

export async function deleteReportsByMonitorRunId(monitorRunId: string): Promise<ReportRecord[]> {
  const reports = await getReports();
  const deletedReports = reports.filter((report) => report.monitorRunId === monitorRunId);

  if (deletedReports.length === 0) {
    return [];
  }

  const nextReports = reports.filter((report) => report.monitorRunId !== monitorRunId);
  await saveReports(nextReports);
  return deletedReports;
}

export async function deleteReportsByMeetingId(meetingId: string): Promise<ReportRecord[]> {
  const reports = await getReports();
  const deletedReports = reports.filter((report) => report.meetingId === meetingId);

  if (deletedReports.length === 0) {
    return [];
  }

  const nextReports = reports.filter((report) => report.meetingId !== meetingId);
  await saveReports(nextReports);
  return deletedReports;
}

function getReportSortTimestamp(report: ReportRecord): string {
  return report.detectedAt ?? report.createdAt;
}
