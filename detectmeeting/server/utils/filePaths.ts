import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const TRANSCRIPTS_DIR = path.join(DATA_DIR, "transcripts");
const LOGS_DIR = path.join(DATA_DIR, "logs");

export const dataFilePaths = {
  meetings: path.join(DATA_DIR, "meetings.json"),
  keywords: path.join(DATA_DIR, "keywords.json"),
  reports: path.join(DATA_DIR, "reports.json"),
  mailReports: path.join(DATA_DIR, "mail-reports.json"),
  states: path.join(DATA_DIR, "states.json"),
  transcriptsDir: TRANSCRIPTS_DIR,
  logsDir: LOGS_DIR,
} as const;

export function getDataDirPath(): string {
  return DATA_DIR;
}

export function getTranscriptsDirPath(): string {
  return TRANSCRIPTS_DIR;
}

export function getLogsDirPath(): string {
  return LOGS_DIR;
}

export function getMeetingTranscriptTextPath(meetingId: string): string {
  return path.join(TRANSCRIPTS_DIR, `${meetingId}.txt`);
}

export function getMeetingTranscriptRawPath(meetingId: string): string {
  return path.join(TRANSCRIPTS_DIR, `${meetingId}.raw.json`);
}

export function getMeetingLogPath(meetingId: string): string {
  return path.join(LOGS_DIR, `${meetingId}.log`);
}

export function getErrorLogPath(): string {
  return path.join(LOGS_DIR, "error.log");
}

export function getReportsFilePath(): string {
  return dataFilePaths.reports;
}

export function getMailReportsFilePath(): string {
  return dataFilePaths.mailReports;
}

export function getStatesFilePath(): string {
  return dataFilePaths.states;
}

export function getKeywordsFilePath(): string {
  return dataFilePaths.keywords;
}

export function getMeetingsFilePath(): string {
  return dataFilePaths.meetings;
}
