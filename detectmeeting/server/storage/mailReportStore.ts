import { randomUUID } from "node:crypto";

import type { MailReportRecord } from "../types";
import { getMailReportsFilePath } from "../utils/filePaths";
import { nowIsoString } from "../utils/time";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export async function listMailReports(): Promise<MailReportRecord[]> {
  return (await readJsonFile<MailReportRecord[]>(getMailReportsFilePath(), [])).sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
}

export async function appendMailReport(
  report: Omit<MailReportRecord, "id" | "createdAt"> & Partial<Pick<MailReportRecord, "id" | "createdAt">>,
): Promise<MailReportRecord> {
  const mailReports = await listMailReports();
  const nextReport: MailReportRecord = {
    id: report.id ?? randomUUID(),
    createdAt: report.createdAt ?? nowIsoString(),
    reportId: report.reportId,
    meetingId: report.meetingId,
    meetingTitle: report.meetingTitle,
    reportTitle: report.reportTitle,
    detectedKeyword: report.detectedKeyword,
    detectedText: report.detectedText,
    detectedAt: report.detectedAt,
    recipients: [...report.recipients],
    subject: report.subject,
    text: report.text,
    html: report.html,
    attachments: report.attachments.map((attachment) => ({ ...attachment })),
    transcriptCount: report.transcriptCount,
    transcriptFilePath: report.transcriptFilePath,
    mailStatus: report.mailStatus,
    mailError: report.mailError,
    messageId: report.messageId,
  };

  await writeJsonFile(getMailReportsFilePath(), [...mailReports, nextReport]);
  return nextReport;
}

export async function deleteMailReportsByReportIds(reportIds: string[]): Promise<number> {
  if (reportIds.length === 0) {
    return 0;
  }

  const reportIdSet = new Set(reportIds);
  const mailReports = await listMailReports();
  const nextMailReports = mailReports.filter((report) => !reportIdSet.has(report.reportId));

  const deletedCount = mailReports.length - nextMailReports.length;
  if (deletedCount === 0) {
    return 0;
  }

  await writeJsonFile(getMailReportsFilePath(), nextMailReports);
  return deletedCount;
}

export async function deleteMailReportsByMeetingId(meetingId: string): Promise<number> {
  const mailReports = await listMailReports();
  const nextMailReports = mailReports.filter((report) => report.meetingId !== meetingId);

  const deletedCount = mailReports.length - nextMailReports.length;
  if (deletedCount === 0) {
    return 0;
  }

  await writeJsonFile(getMailReportsFilePath(), nextMailReports);
  return deletedCount;
}
