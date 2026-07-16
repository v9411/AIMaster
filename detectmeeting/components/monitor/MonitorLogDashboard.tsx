"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { MonitorCaptureOverlay } from "@/components/shared/monitor-capture-overlay";
import { PersonInspectorModal } from "@/components/shared/person-inspector";
import type {
  DeleteMonitorLogResponse,
  MonitorLogEntry,
  MonitorLogsResponse,
  PersonDirectoryEntry,
} from "@/lib/types/api";

type LoadState =
  | { kind: "loading" }
  | { kind: "success"; logs: MonitorLogEntry[] }
  | { kind: "error"; message: string };

async function fetchMonitorLogs(): Promise<MonitorLogEntry[]> {
  const response = await fetch("/api/monitor-logs", {
    method: "GET",
    cache: "no-store",
  });

  const payload = (await response.json()) as
    | { success: true; data: MonitorLogsResponse }
    | { success: false; error: { message: string } };

  if (!response.ok || !payload.success) {
    throw new Error(
      payload.success ? "모니터 로그를 불러오지 못했습니다." : payload.error.message,
    );
  }

  return payload.data.logs;
}

function getLogSourceLabel(log: MonitorLogEntry): string {
  return log.source === "meeting" ? "회의 모니터링" : "자막 모니터링";
}

function toCaptureImageUrl(capturePath: string): string {
  const normalized = capturePath.replaceAll("\\", "/");
  const fileName = normalized.split("/").pop() ?? "";
  return `/api/monitor-captures/${encodeURIComponent(fileName)}`;
}

function getTopRecognizedFaces(
  log: MonitorLogEntry,
): NonNullable<MonitorLogEntry["recognizeResult"]>["recognizedFaces"] {
  return [...(log.recognizeResult?.recognizedFaces ?? [])]
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, 3);
}

function renderRecognizeRows(
  log: MonitorLogEntry,
  options: {
    onOpenInspector: (
      entry: PersonDirectoryEntry,
    ) => void;
    resolvePersonDirectoryEntry: (
      face: NonNullable<MonitorLogEntry["recognizeResult"]>["recognizedFaces"][number],
    ) => PersonDirectoryEntry | null;
  },
): ReactNode {
  const topFaces = getTopRecognizedFaces(log);

  if (log.recognizeError) {
    return <div className="message error">{log.recognizeError}</div>;
  }

  return Array.from({ length: 3 }, (_, index) => {
    const face = topFaces[index];
    const directoryEntry = face ? options.resolvePersonDirectoryEntry(face) : null;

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
                    onClick={() => options.onOpenInspector(directoryEntry)}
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

export function MonitorLogDashboard({
  personDirectoryEntries,
}: Readonly<{
  personDirectoryEntries: PersonDirectoryEntry[];
}>) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [isClearing, setIsClearing] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [activeInspectorEntry, setActiveInspectorEntry] = useState<PersonDirectoryEntry | null>(
    null,
  );
  const [actionState, setActionState] = useState<
    | { kind: "success"; message: string }
    | { kind: "error"; message: string }
    | null
  >(null);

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

  function handleOpenInspector(entry: PersonDirectoryEntry): void {
    setActiveInspectorEntry((current) => (current?.person.personId === entry.person.personId ? null : entry));
  }

  function closeInspector(): void {
    setActiveInspectorEntry(null);
  }

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const logs = await fetchMonitorLogs();
        if (!active) {
          return;
        }

        setState({ kind: "success", logs });
      } catch (error) {
        if (!active) {
          return;
        }

        setState({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "모니터 로그 조회 중 오류가 발생했습니다.",
        });
      }
    }

    load();
    const interval = window.setInterval(() => {
      if (!isClearing && !deletingLogId) {
        void load();
      }
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isClearing, deletingLogId]);

  async function handleClearLogs() {
    if (isClearing || deletingLogId || state.kind !== "success" || state.logs.length === 0) {
      return;
    }

    setIsClearing(true);
    setActionState(null);

    try {
      const response = await fetch("/api/monitor-logs", {
        method: "DELETE",
      });

      const payload = (await response.json()) as
        | { success: true; data: { deletedLogCount: number; deletedCaptureCount: number } }
        | { success: false; error: { message: string } };

      if (!response.ok || !payload.success) {
        throw new Error(
          payload.success ? "모니터 로그를 삭제하지 못했습니다." : payload.error.message,
        );
      }

      setState({ kind: "success", logs: [] });
      setActionState({
        kind: "success",
        message: `이전 로그 ${payload.data.deletedLogCount}건과 캡처 ${payload.data.deletedCaptureCount}건을 삭제했습니다.`,
      });
      closeInspector();
    } catch (error) {
      setActionState({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "모니터 로그 삭제 중 오류가 발생했습니다.",
      });
    } finally {
      setIsClearing(false);
    }
  }

  async function handleDeleteLog(logId: string) {
    if (isClearing || deletingLogId) {
      return;
    }

    setDeletingLogId(logId);
    setActionState(null);

    try {
      const response = await fetch(`/api/monitor-logs/${encodeURIComponent(logId)}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as
        | { success: true; data: DeleteMonitorLogResponse }
        | { success: false; error: { message: string } };

      if (!response.ok || !payload.success) {
        throw new Error(
          payload.success ? "모니터 로그를 삭제하지 못했습니다." : payload.error.message,
        );
      }

      setState((current) => {
        if (current.kind !== "success") {
          return current;
        }

        return {
          ...current,
          logs: current.logs.filter((log) => log.id !== logId),
        };
      });

      setActionState({
        kind: "success",
        message: payload.data.deletedCapture
          ? "기록 1건과 캡처 이미지를 삭제했습니다."
          : "기록 1건을 삭제했습니다. 캡처 이미지는 이미 없었습니다.",
      });
      closeInspector();
    } catch (error) {
      setActionState({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "모니터 기록 삭제 중 오류가 발생했습니다.",
      });
    } finally {
      setDeletingLogId(null);
    }
  }

  if (state.kind === "loading") {
    return (
      <section className="panel-card full-width">
        <div className="panel-body">
          <p className="empty-state">로그를 불러오는 중...</p>
        </div>
      </section>
    );
  }

  if (state.kind === "error") {
    return (
      <section className="panel-card full-width">
        <div className="panel-body">
          <div className="message error">{state.message}</div>
        </div>
      </section>
    );
  }

  if (state.logs.length === 0) {
    return (
      <section className="panel-card full-width">
        <div className="panel-header">
          <div className="panel-title">모니터 로그</div>
          <button className="button secondary" type="button" disabled>
            이전 데이터 삭제
          </button>
        </div>

        <div className="panel-body stack">
          {actionState ? (
            <div className={`message ${actionState.kind === "error" ? "error" : "success"}`}>
              {actionState.message}
            </div>
          ) : null}
          <div className="empty-state">아직 기록된 로그가 없습니다.</div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel-card full-width">
      <div className="panel-header">
        <div className="panel-title">모니터 로그</div>
        <button
          className="button secondary"
          type="button"
          onClick={handleClearLogs}
          disabled={isClearing || deletingLogId !== null}
        >
          {isClearing ? "삭제 중..." : "이전 데이터 삭제"}
        </button>
      </div>

      <div className="panel-body stack">
        {actionState ? (
          <div className={`message ${actionState.kind === "error" ? "error" : "success"}`}>
            {actionState.message}
          </div>
        ) : null}

        <div className="monitor-log-list">
          {state.logs.map((log) => (
            <article key={log.id} className="monitor-log-entry">
              <div className="monitor-log-entry__header">
                <div>
                  <strong>{new Date(log.triggeredAt).toLocaleString("ko-KR")}</strong>
                  <p className="helper-text">{log.subtitleText}</p>
                  <p className="helper-text">
                    {getLogSourceLabel(log)}
                    {log.meetingTitle ? ` · ${log.meetingTitle}` : ""}
                  </p>
                  {log.reportId ? <p className="helper-text">리포트 ID: {log.reportId}</p> : null}
                  {log.triggerKeywords && log.triggerKeywords.length > 0 ? (
                    <p className="helper-text">키워드: {log.triggerKeywords.join(", ")}</p>
                  ) : null}
                </div>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => {
                    void handleDeleteLog(log.id);
                  }}
                  disabled={deletingLogId === log.id || isClearing}
                >
                  {deletingLogId === log.id ? "삭제 중..." : "삭제"}
                </button>
              </div>

              <div className="monitor-inspect-grid">
                <div className="monitor-capture">
                  {log.captureError ? (
                    <div className="message error">{log.captureError}</div>
                  ) : (
                    <MonitorCaptureOverlay
                      imageUrl={toCaptureImageUrl(log.capturePath)}
                      imageAlt={log.subtitleText}
                      faces={getTopRecognizedFaces(log)}
                    />
                  )}
                </div>

                <div className="monitor-result-list">
                  {renderRecognizeRows(log, {
                    onOpenInspector: handleOpenInspector,
                    resolvePersonDirectoryEntry,
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <PersonInspectorModal entry={activeInspectorEntry} isOpen={activeInspectorEntry !== null} onClose={closeInspector} />
    </section>
  );
}
