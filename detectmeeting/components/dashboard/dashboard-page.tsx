"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { SparkIcon } from "@/components/shared/icons";
import {
  fetchJson,
  formatDateTime,
  getErrorMessage,
  getMailStatusBadgeClass,
  getTimestamp,
  type MeetingItem,
  type ReportItem
} from "@/components/shared/monitor-admin";
import { MonitorCaptureOverlay } from "@/components/shared/monitor-capture-overlay";
import { PersonInspectorModal } from "@/components/shared/person-inspector";
import type { MonitorLogEntry, PersonDirectoryEntry } from "@/lib/types/api";

export function DashboardPage() {
  const MAX_MONITOR_RESULT_ROWS = 3;
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [monitorLogs, setMonitorLogs] = useState<MonitorLogEntry[]>([]);
  const [personDirectoryEntries, setPersonDirectoryEntries] = useState<PersonDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeReportActionId, setActiveReportActionId] = useState<string | null>(null);
  const [viewingReportId, setViewingReportId] = useState<string | null>(null);
  const [activeInspectorEntry, setActiveInspectorEntry] = useState<PersonDirectoryEntry | null>(
    null,
  );
  const [reportPreviewHeight, setReportPreviewHeight] = useState(760);
  const reportPreviewRef = useRef<HTMLIFrameElement | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    void loadDashboard();
  }, []);

  const meetingTitleMap = useMemo(() => {
    return new Map(meetings.map((meeting) => [meeting.id, meeting.title]));
  }, [meetings]);
  const meetingUrlMap = useMemo(() => {
    return new Map(meetings.map((meeting) => [meeting.id, meeting.url]));
  }, [meetings]);
  const personByIdMap = useMemo(
    () => new Map(personDirectoryEntries.map((entry) => [entry.person.personId, entry])),
    [personDirectoryEntries],
  );
  const personByNameMap = useMemo(() => {
    const map = new Map<string, PersonDirectoryEntry[]>();

    for (const entry of personDirectoryEntries) {
      const key = entry.person.name.trim();
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }

    return map;
  }, [personDirectoryEntries]);

  const activeMeetingsCount = meetings.filter((meeting) => meeting.status === "running").length;
  const latestReport = [...reports]
    .sort((left, right) => getTimestamp(right.detectedAt ?? right.createdAt) - getTimestamp(left.detectedAt ?? left.createdAt))
    .at(0);
  const latestReportStatusLabel =
    latestReport?.mailStatus === "sent"
      ? "성공"
      : latestReport?.mailStatus === "failed"
        ? "실패"
        : latestReport
          ? "대기"
          : "-";
  const latestReportStatusClass =
    latestReport?.mailStatus === "sent"
      ? "metric-value positive"
      : latestReport?.mailStatus === "failed"
        ? "metric-value negative"
        : "metric-value neutral";
  const viewingReport = reports.find((report) => report.id === viewingReportId) ?? null;
  const viewingReportMonitorLogs = viewingReport
    ? monitorLogs.filter((log) => log.reportId === viewingReport.id)
    : [];

  function resolvePersonDirectoryEntry(
    face: NonNullable<MonitorLogEntry["recognizeResult"]>["recognizedFaces"][number],
  ): PersonDirectoryEntry | null {
    if (face.predictedPersonId) {
      return personByIdMap.get(face.predictedPersonId) ?? null;
    }

    if (!face.predictedName) {
      return null;
    }

    const matches = personByNameMap.get(face.predictedName.trim()) ?? [];
    return matches.length === 1 ? matches[0] : null;
  }

  async function loadDashboard(): Promise<void> {
    setLoading(true);
    setMessage(null);

    try {
      const [meetingsResult, reportsResult, monitorLogsResult, personDirectoryResult] =
        await Promise.all([
        fetchJson<{ items: MeetingItem[] }>("/api/meetings"),
        fetchJson<{ items: ReportItem[] }>("/api/reports"),
        fetchJson<{ logs: MonitorLogEntry[] }>("/api/monitor-logs"),
        fetchJson<{ entries: PersonDirectoryEntry[] }>("/api/person-directory").catch(() => ({
          entries: [],
        })),
      ]);

      setMeetings(meetingsResult.items);
      setReports(reportsResult.items);
      setMonitorLogs(monitorLogsResult.logs);
      setPersonDirectoryEntries(personDirectoryResult.entries);
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  async function handleReportAction(reportId: string, meetingId: string): Promise<void> {
    setActiveReportActionId(`report:${reportId}`);
    setMessage(null);

    try {
      await fetchJson<Record<string, unknown>>(
        `/api/reports?id=${encodeURIComponent(reportId)}&meetingId=${encodeURIComponent(meetingId)}&target=report`,
        {
          method: "DELETE"
        }
      );

      setMessage({ type: "success", text: "리포트와 연결된 인물 모니터링 결과가 삭제되었습니다." });
      await loadDashboard();
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setActiveReportActionId(null);
    }
  }

  function openReportView(reportId: string): void {
    setViewingReportId(reportId);
    closeInspector();
    setMessage(null);
  }

  function closeReportView(): void {
    setViewingReportId(null);
    closeInspector();
  }

  function openInspector(entry: PersonDirectoryEntry): void {
    setActiveInspectorEntry((current) => (current?.person.personId === entry.person.personId ? null : entry));
  }

  function closeInspector(): void {
    setActiveInspectorEntry(null);
  }

  function resizeReportPreview(): void {
    const iframe = reportPreviewRef.current;
    
    if (!iframe) {
      return;
    }

    // 현재 설정된 iframe 높이가 scrollHeight에 영향을 주는 것을 방지하기 위해 0으로 초기화
    iframe.style.height = "0px";

    const body = iframe.contentDocument?.body;
    const html = iframe.contentDocument?.documentElement;

    if (!body || !html) {
      return;
    }

    const height = Math.max(
      200,
      body.scrollHeight,
      html.scrollHeight,
      body.offsetHeight,
      html.offsetHeight,
    );

    setReportPreviewHeight(height + 2);
  }

  function getCaptureImageUrl(capturePath: string): string {
    const normalized = capturePath.replaceAll("\\", "/");
    const fileName = normalized.split("/").pop() ?? "";
    return `/api/monitor-captures/${encodeURIComponent(fileName)}`;
  }

  function getTopMonitorFaces(log: MonitorLogEntry) {
    return [...(log.recognizeResult?.recognizedFaces ?? [])]
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, MAX_MONITOR_RESULT_ROWS);
  }

  function renderMonitorResultRows(log: MonitorLogEntry): ReactNode {
    const topFaces = getTopMonitorFaces(log);

    if (log.recognizeError) {
      return <div className="message error">{log.recognizeError}</div>;
    }

    return Array.from({ length: MAX_MONITOR_RESULT_ROWS }, (_, index) => {
      const face = topFaces[index];
      const directoryEntry = face ? resolvePersonDirectoryEntry(face) : null;

      return (
        <article
          key={`${log.id}-face-${index}`}
          className={`monitor-result-row ${face ? "" : "monitor-result-row--empty"}`}
        >
          <div className="monitor-result-row__index">{index + 1}</div>
          <div className="monitor-result-row__content">
            <div className="monitor-result-row__header-block">
              <div className="monitor-result-row__header">
                {face?.predictedName ? (
                  directoryEntry ? (
                    <button
                      type="button"
                      className="monitor-result-row__name monitor-result-row__name--interactive"
                      onClick={() => openInspector(directoryEntry)}
                    >
                      {face.predictedName}
                    </button>
                  ) : (
                    <strong className="monitor-result-row__name">{face.predictedName}</strong>
                  )
                ) : (
                  <strong>{""}</strong>
                )}

                {face ? (
                  <span
                    className={`badge ${
                      face.decision === "match"
                        ? "green"
                        : face.decision === "uncertain"
                          ? "orange"
                          : "red"
                    }`}
                  >
                    {face.decision}
                  </span>
                ) : (
                  <span className="monitor-result-row__placeholder" />
                )}
              </div>
            </div>
            <dl className="monitor-result-row__grid">
              <div>
                <dt>similarity</dt>
                <dd>{face ? face.similarity.toFixed(4) : ""}</dd>
              </div>
              <div>
                <dt>bbox</dt>
                <dd>
                  {face
                    ? `${face.faceBox.x}, ${face.faceBox.y}, ${face.faceBox.width}, ${face.faceBox.height}`
                    : ""}
                </dd>
              </div>
            </dl>
          </div>
        </article>
      );
    });
  }

  function buildReportEmailPreviewHtml(report: ReportItem, meetingTitle: string, meetingUrl: string): string {
    const keywordList =
      report.matchedKeywords.length > 0
        ? report.matchedKeywords.map((keyword) => escapeHtml(keyword)).join(", ")
        : "-";
    const bulletItems =
      report.bulletPoints && report.bulletPoints.length > 0
        ? report.bulletPoints
            .map(
              (bullet) =>
                `<li style="margin:0 0 8px 0; padding:0;">${escapeHtml(stripBulletPrefix(bullet))}</li>`,
            )
            .join("")
        : '<li style="margin:0 0 8px 0; padding:0;">요약 bullet 이 충분하지 않습니다.</li>';

    return `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Report Preview</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f3f6fb; font-family:Arial, sans-serif; color:#1f2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; margin:0; padding:0; background-color:#f3f6fb; font-family:Arial, sans-serif; color:#1f2937;">
      <tr>
        <td align="center" style="padding:20px 10px;">
          <table role="presentation" width="800" cellspacing="0" cellpadding="0" border="0" style="width:800px; max-width:800px; background-color:#ffffff; border:1px solid #e5e7eb; border-collapse:collapse; font-family:Arial, sans-serif; color:#1f2937;">
            <tr>
              <td align="center" bgcolor="#1d4ed8" style="background-color:#1d4ed8; color:#ffffff; padding:18px 20px;">
                <div style="font-size:20px; line-height:26px; font-weight:bold; margin:0;">회의 키워드 감지 리포트</div>
                <div style="font-size:13px; line-height:19px; margin-top:6px; color:#ffffff;">${escapeHtml(meetingTitle)}</div>
              </td>
            </tr>

            <tr>
              <td style="padding:18px 20px 10px 20px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; border-collapse:collapse; font-size:14px; line-height:20px; color:#374151;">
                  <tbody>
                    ${buildInfoRow("회의명", meetingTitle)}
                    ${buildInfoRow("회의 URL", meetingUrl, true)}
                    ${buildInfoRow("감지 키워드", report.detectedKeyword ?? "-")}
                    ${buildInfoRow("발언자", report.speaker ?? "미상")}
                    ${buildInfoRow("감지 문장", report.detectedText ?? "-")}
                    ${buildInfoRow("감지 시각", report.detectedAt ?? "-")}
                    ${buildInfoRow("누적 자막 수", String(report.transcriptCount ?? "-"))}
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
                        report.summary ?? "-",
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
    </table>
  </body>
</html>`;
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

  return (
    <main className="card-stack">
      {message ? <div className={`message ${message.type}`}>{message.text}</div> : null}

      <section className="toolbar">
        <div className="title-row">
          <span className="badge purple">
            <SparkIcon className="nav-icon" />
          </span>
          <strong>Dashboard</strong>
        </div>
        <div className="toolbar-spacer" />
        <div className="button-row">
          <button type="button" className="button secondary" onClick={() => void loadDashboard()} disabled={loading}>
            {loading ? "불러오는 중" : "새로고침"}
          </button>
        </div>
      </section>

      <section className="summary-strip">
        <div className="metric">
          <div className="metric-label">회의</div>
          <div className="metric-value">{meetings.length}</div>
        </div>
        <div className="metric">
          <div className="metric-label">활성 회의</div>
          <div className="metric-value positive">{activeMeetingsCount}</div>
        </div>
        <div className="metric">
          <div className="metric-label">리포트</div>
          <div className="metric-value">{reports.length}</div>
        </div>
        <div className="metric">
          <div className="metric-label">마지막 리포트 상태</div>
          <div className={latestReportStatusClass}>{latestReportStatusLabel}</div>
        </div>
      </section>

      <section id="reports" className="panel-card full-width">
        <div className="panel-header">
          <div className="panel-title">리포트 / 로그</div>
          <div className="mini-pills">
            <span className="mini-pill">총 {reports.length}건</span>
            <span className="mini-pill">활성 회의 {activeMeetingsCount}건</span>
          </div>
        </div>
        <div className="panel-body">
          {loading ? (
            <p className="empty-state">불러오는 중...</p>
          ) : reports.length === 0 ? (
            <p className="empty-state">표시할 리포트가 없습니다.</p>
          ) : (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>회의명</th>
                    <th className="data-table__center">발언자</th>
                    <th className="data-table__center">키워드</th>
                    <th className="data-table__center">발송 시각</th>
                    <th className="data-table__center">상태</th>
                    <th className="data-table__actions">동작</th>
                  </tr>
                </thead>
                <tbody>
                  {[...reports]
                    .sort((left, right) => getTimestamp(right.detectedAt ?? right.createdAt) - getTimestamp(left.detectedAt ?? left.createdAt))
                    .map((report) => (
                      <tr key={report.id}>
                        <td>
                          <strong>{meetingTitleMap.get(report.meetingId) ?? report.title}</strong>
                        </td>
                        <td className="data-table__center">
                          {report.speaker ?? "-"}
                        </td>
                        <td className="data-table__center">
                          {report.detectedKeyword ?? (report.matchedKeywords.length > 0 ? report.matchedKeywords.join(", ") : "-")}
                        </td>
                        <td className="data-table__center">{formatDateTime(report.detectedAt ?? report.createdAt)}</td>
                        <td className="data-table__center">
                          <span className={getMailStatusBadgeClass(report.mailStatus ?? "pending")}>
                            {report.mailStatus ?? "pending"}
                          </span>
                        </td>
                        <td className="data-table__actions">
                          <div className="button-row button-row--center">
                            <button
                              type="button"
                              className="button secondary"
                              onClick={() => openReportView(report.id)}
                            >
                              리포트 보기
                            </button>
                            <button
                              type="button"
                              className="button danger"
                              disabled={activeReportActionId !== null}
                              onClick={() => void handleReportAction(report.id, report.meetingId)}
                            >
                              삭제
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {viewingReport ? (
        <div className="modal-backdrop" role="presentation" onClick={closeReportView}>
          <div
            className="modal-card modal-card--wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-view-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div className="panel-title" id="report-view-title">리포트 보기</div>
              <button type="button" className="button secondary" onClick={closeReportView}>
                닫기
              </button>
            </div>
            <div className="modal-body">
              <div className="stack">
                <div className="message">
                  <strong>{meetingTitleMap.get(viewingReport.meetingId) ?? viewingReport.title}</strong>
                </div>

                <iframe
                  title="report-email-preview"
                  className="report-email-preview"
                  ref={reportPreviewRef}
                  srcDoc={buildReportEmailPreviewHtml(
                    viewingReport,
                    meetingTitleMap.get(viewingReport.meetingId) ?? viewingReport.title,
                    meetingUrlMap.get(viewingReport.meetingId) ?? "-",
                  )}
                  onLoad={resizeReportPreview}
                  style={{
                    width: "100%",
                    height: `${reportPreviewHeight}px`,
                    border: "1px solid var(--border-color, #dbe2ea)",
                    borderRadius: "12px",
                    background: "#ffffff",
                    overflow: "hidden",
                  }}
                />

                {viewingReportMonitorLogs.length > 0 ? (
                  <div className="field">
                    <div className="stack">
                      {viewingReportMonitorLogs.map((log) => (
                        <article key={log.id} className="monitor-log-entry">
                          <div className="monitor-inspect-grid">
                            <div className="monitor-capture">
                              {log.captureError ? (
                                <div className="message error">{log.captureError}</div>
                              ) : (
                                <MonitorCaptureOverlay
                                  imageUrl={getCaptureImageUrl(log.capturePath)}
                                  imageAlt={log.subtitleText}
                                  faces={getTopMonitorFaces(log)}
                                />
                              )}
                            </div>

                            <div className="monitor-result-list">
                              {renderMonitorResultRows(log)}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <PersonInspectorModal
        entry={activeInspectorEntry}
        isOpen={activeInspectorEntry !== null}
        onClose={closeInspector}
      />
    </main>
  );
}
