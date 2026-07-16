export interface ReportRecord {
  id: string;
  monitorRunId?: string;
  meetingId: string;
  title: string;
  summary: string;
  speaker?: string;
  matchedKeywords: string[];
  detectedKeyword: string;
  detectedText: string;
  detectedAt: string;
  meetingUrl: string;
  transcriptCount: number;
  transcriptFilePath: string;
  bulletPoints: string[];
  mailStatus: "pending" | "sent" | "failed";
  mailError: string | null;
  createdAt: string;
}
