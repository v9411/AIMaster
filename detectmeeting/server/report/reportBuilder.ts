import { randomUUID } from "node:crypto";
import { nowIsoString } from "../utils/time";
import { getReadableMeetingTranscriptTextPath } from "../utils/meetingFileNames";
import type { KeywordRule, Meeting, ReportRecord, TranscriptItem } from "../types";
import { summarizeTranscript } from "./summarizer";

export interface BuildReportInput {
  meeting: Meeting;
  transcriptItems: TranscriptItem[];
  matchedRules: KeywordRule[];
  detectedKeyword: string;
  detectedText: string;
  detectedAt: string;
  monitorRunId?: string;
}

export async function buildReport(input: BuildReportInput): Promise<ReportRecord> {
  const summary = await summarizeTranscript(input.transcriptItems);

  return {
    id: randomUUID(),
    monitorRunId: input.monitorRunId,
    meetingId: input.meeting.id,
    title: summary.title,
    summary: summary.summary,
    matchedKeywords: [input.detectedKeyword],
    detectedKeyword: input.detectedKeyword,
    detectedText: input.detectedText,
    detectedAt: input.detectedAt,
    meetingUrl: input.meeting.url,
    transcriptCount: input.transcriptItems.length,
    transcriptFilePath: getReadableMeetingTranscriptTextPath(input.meeting),
    bulletPoints: summary.bulletPoints,
    mailStatus: "pending",
    mailError: null,
    createdAt: nowIsoString(),
  };
}

export function buildReportMailSubject(report: ReportRecord, meeting: Meeting): string {
  return `[Meeting Alert] ${meeting.title} - ${report.detectedKeyword}`;
}

export function buildReportMailBody(report: ReportRecord, meeting: Meeting): string {
  const bulletSection =
    report.bulletPoints.length > 0
      ? report.bulletPoints.join("\n")
      : "- 요약 bullet 이 충분하지 않습니다.";

  return [
    `회의명: ${meeting.title}`,
    `회의 URL: ${report.meetingUrl}`,
    `감지 키워드: ${report.detectedKeyword}`,
    `감지 문장: ${report.detectedText}`,
    `감지 시각: ${report.detectedAt}`,
    `누적 자막 수: ${report.transcriptCount}`,
    `주요 키워드 목록: ${report.matchedKeywords.join(", ") || "-"}`,
    "",
    "정리된 회의내용:",
    report.summary,
    "",
    "핵심 bullet:",
    bulletSection,
  ].join("\n");
}

export function buildReportMailHtml(report: ReportRecord, meeting: Meeting): string {
  const bulletItems =
    report.bulletPoints.length > 0
      ? report.bulletPoints
          .map(
            (bullet) =>
              `<li style="margin:0 0 8px 0; padding:0;">${escapeHtml(stripBulletPrefix(bullet))}</li>`,
          )
          .join("")
      : '<li style="margin:0 0 8px 0; padding:0;">요약 bullet 이 충분하지 않습니다.</li>';

  const keywordList =
    report.matchedKeywords.length > 0
      ? report.matchedKeywords.map((keyword) => escapeHtml(keyword)).join(", ")
      : "-";

  return `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; margin:0; padding:0; background-color:#f3f6fb; font-family:Arial, sans-serif; color:#1f2937;">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table role="presentation" width="800" cellspacing="0" cellpadding="0" border="0" style="width:800px; max-width:800px; background-color:#ffffff; border:1px solid #e5e7eb; border-collapse:collapse; font-family:Arial, sans-serif; color:#1f2937;">
          <tr>
            <td align="center" bgcolor="#1d4ed8" style="background-color:#1d4ed8; color:#ffffff; padding:18px 20px;">
              <div style="font-size:20px; line-height:26px; font-weight:bold; margin:0;">회의 키워드 감지 리포트</div>
              <div style="font-size:13px; line-height:19px; margin-top:6px; color:#ffffff;">${escapeHtml(
                meeting.title,
              )}</div>
            </td>
          </tr>

          <tr>
            <td style="padding:18px 20px 10px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; border-collapse:collapse; font-size:14px; line-height:20px; color:#374151;">
                <tbody>
                  ${buildInfoRow("회의명", meeting.title)}
                  ${buildInfoRow("회의 URL", report.meetingUrl, true)}
                  ${buildInfoRow("감지 키워드", report.detectedKeyword)}
                  ${buildInfoRow("감지 문장", report.detectedText)}
                  ${buildInfoRow("감지 시각", report.detectedAt)}
                  ${buildInfoRow("누적 자막 수", String(report.transcriptCount))}
                  ${buildInfoRow("주요 키워드", keywordList)}
                </tbody>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:8px 20px 0 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; border-collapse:collapse; background-color:#eff6ff; border:1px solid #dbeafe;">
                <tr>
                  <td style="padding:12px 14px;">
                    <div style="font-size:13px; line-height:18px; font-weight:bold; color:#1d4ed8; margin:0 0 8px 0;">정리된 회의내용</div>
                    <div style="font-size:14px; line-height:24px; color:#111827; margin:0;">${escapeHtmlWithLineBreaks(
                      report.summary,
                    )}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 20px 4px 20px;">
              <div style="font-size:13px; line-height:18px; font-weight:bold; color:#111827; margin:0 0 10px 0;">핵심 bullet</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; border-collapse:collapse; background-color:#fafafa; border:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:14px 16px;">
                    <ul style="margin:0; padding:0 0 0 18px; font-size:14px; line-height:22px; color:#111827;">
                      ${bulletItems}
                    </ul>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:14px 20px; font-size:12px; line-height:18px; color:#6b7280; border-top:1px solid #e5e7eb;">
              생성 시각: ${escapeHtml(report.createdAt)}<br>
              첨부된 txt 파일에서 전체 누적 자막을 확인하실 수 있습니다.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;
}

function buildInfoRow(label: string, value: string, isLink: boolean = false): string {
  const safeLabel = escapeHtml(label);
  const safeValue = escapeHtml(value);
  const renderedValue = isLink
    ? `<a href="${safeValue}" style="color:#1d4ed8; text-decoration:none;">${safeValue}</a>`
    : safeValue;

  return `<tr>
    <th style="width:140px; padding:10px 12px; text-align:left; border:1px solid #e5e7eb; background:#f9fafb; font-weight:600; color:#111827;">${safeLabel}</th>
    <td style="padding:10px 12px; text-align:left; border:1px solid #e5e7eb; color:#374151;">${renderedValue}</td>
  </tr>`;
}

function escapeHtmlWithLineBreaks(value: string): string {
  return escapeHtml(value).replaceAll("\n", "<br>");
}

function stripBulletPrefix(value: string): string {
  return value.replace(/^\s*-\s*/, "").trim();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
