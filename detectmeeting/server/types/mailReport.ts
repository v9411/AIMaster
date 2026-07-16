export interface MailReportRecord {
  id: string;
  reportId: string;
  meetingId: string;
  meetingTitle: string;
  reportTitle: string;
  detectedKeyword: string;
  detectedText: string;
  detectedAt: string;
  recipients: string[];
  subject: string;
  text: string;
  html: string | null;
  attachments: Array<{
    filename: string;
    path: string;
  }>;
  transcriptCount: number;
  transcriptFilePath: string;
  mailStatus: "pending" | "sent" | "failed";
  mailError: string | null;
  messageId: string | null;
  createdAt: string;
}
