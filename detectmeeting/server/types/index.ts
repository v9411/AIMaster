export interface MailPayload {
  from?: string;
  to: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: Array<{
    filename: string;
    path: string;
  }>;
}

export type { KeywordRule } from "./keyword";
export type { MailReportRecord } from "./mailReport";
export type { Meeting, MonitorMode, MonitorStatus } from "./meeting";
export type { ReportRecord } from "./report";
export type { MeetingState, TranscriptItem } from "./state";
