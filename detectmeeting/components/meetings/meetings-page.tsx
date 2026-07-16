"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import { DocumentIcon, LockIcon } from "@/components/shared/icons";
import {
  fetchJson,
  getErrorMessage,
  getModeBadgeClass,
  getStatusBadgeClass,
  initialMeetingForm,
  type MeetingFormState,
  type MeetingItem,
  type ReportItem,
  type MonitorMode,
} from "@/components/shared/monitor-admin";

type MeetingModalMode = "create" | "edit";

function cloneMeetingForm(meeting: MeetingItem): MeetingFormState {
  return {
    title: meeting.title,
    url: meeting.url,
    subtitleSelector: meeting.subtitleSelector,
    mode: meeting.mode,
    personMonitoringEnabled: meeting.personMonitoringEnabled,
    emailNotificationEnabled: meeting.emailNotificationEnabled ?? false,
    headless: meeting.headless,
  };
}

export function MeetingsPage() {
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [meetingForm, setMeetingForm] = useState<MeetingFormState>(initialMeetingForm);
  const [modalMode, setModalMode] = useState<MeetingModalMode>("create");
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingMeeting, setSubmittingMeeting] = useState(false);
  const [activeMeetingActionId, setActiveMeetingActionId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [meetingType, setMeetingType] = useState<"video" | "minutes">("video");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files).filter(f => f.name.toLowerCase().endsWith(".pdf"));
      if (files.length > 0) {
        setSelectedFiles(prev => {
          const newFiles = [...prev, ...files];
          // 중복 이름 제거
          return newFiles.filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
        });
      }
    }
  };

  useEffect(() => {
    void loadMeetings();
  }, []);

  const activeMeetingsCount = meetings.filter((meeting) => meeting.status === "running").length;

  async function loadMeetings(): Promise<void> {
    setLoading(true);
    setMessage(null);

    try {
      const meetingsResult = await fetchJson<{ items: MeetingItem[] }>("/api/meetings");

      setMeetings(meetingsResult.items);
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal(): void {
    setModalMode("create");
    setMeetingType("video");
    setEditingMeetingId(null);
    setMeetingForm(initialMeetingForm);
    setSelectedFiles([]);
    setMessage(null);
    setIsModalOpen(true);
  }

  function openEditModal(meeting: MeetingItem): void {
    setModalMode("edit");
    setEditingMeetingId(meeting.id);
    setMeetingForm(cloneMeetingForm(meeting));
    setMessage(null);
    setIsModalOpen(true);
  }

  function closeModal(): void {
    setIsModalOpen(false);
    setEditingMeetingId(null);
    setMeetingForm(initialMeetingForm);
    setSelectedFiles([]);
  }

  async function handleMeetingSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmittingMeeting(true);
    setMessage(null);

    try {
      if (meetingType === "minutes" && modalMode === "create") {
        if (selectedFiles.length === 0) {
          throw new Error("업로드할 회의록(PDF) 파일을 선택해주세요.");
        }
        
        const formData = new FormData();
        selectedFiles.forEach((file) => formData.append("files", file));
        
        const res = await fetch("/api/minutes/upload", {
          method: "POST",
          body: formData,
        });
        
        const data = await res.json();
        if (!data.success) {
          throw new Error(data.error || "파일 업로드에 실패했습니다.");
        }
        
        setMessage({ type: "success", text: "회의록이 성공적으로 업로드되었습니다. '회의록 파싱' 메뉴에서 확인하세요." });
        closeModal();
      } else {
        if (modalMode === "edit" && editingMeetingId) {
          await fetchJson<{ item: MeetingItem }>("/api/meetings", {
            method: "PATCH",
            body: JSON.stringify({
              id: editingMeetingId,
              ...meetingForm,
            }),
          });
          setMessage({ type: "success", text: "회의가 수정되었습니다." });
        } else {
          await fetchJson<{ item: MeetingItem }>("/api/meetings", {
            method: "POST",
            body: JSON.stringify(meetingForm),
          });
          setMessage({ type: "success", text: "회의가 등록되었습니다." });
        }
        await loadMeetings();
        closeModal();
      }
    } catch (error: any) {
      setMessage({ type: "error", text: error.message || getErrorMessage(error) });
    } finally {
      setSubmittingMeeting(false);
    }
  }

  async function handleMeetingDelete(id: string): Promise<void> {
    setActiveMeetingActionId(id);
    setMessage(null);

    try {
      await fetchJson<{ id: string | null }>("/api/meetings?id=" + encodeURIComponent(id), {
        method: "DELETE",
      });

      setMessage({ type: "success", text: "회의가 삭제되었습니다." });
      await loadMeetings();
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setActiveMeetingActionId(null);
    }
  }

  async function handleMonitorAction(kind: "start" | "stop", meetingId: string): Promise<void> {
    setActiveMeetingActionId(meetingId);
    setMessage(null);

    try {
      await fetchJson<Record<string, unknown>>("/api/monitor", {
        method: "POST",
        body: JSON.stringify({ meetingId, action: kind }),
      });

      setMessage({
        type: "success",
        text: kind === "start" ? "모니터 시작 요청을 보냈습니다." : "모니터 중지 요청을 보냈습니다.",
      });
      await loadMeetings();
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setActiveMeetingActionId(null);
    }
  }

  return (
    <main className="card-stack">
      {message ? <div className={`message ${message.type}`}>{message.text}</div> : null}

      <section className="toolbar">
        <div className="title-row">
          <span className="badge blue">
            <DocumentIcon className="nav-icon" />
          </span>
          <strong>회의</strong>
        </div>
        <div className="toolbar-spacer" />
        <div className="button-row">
          <button type="button" className="button secondary" onClick={() => void loadMeetings()} disabled={loading}>
            {loading ? "불러오는 중" : "새로고침"}
          </button>
        </div>
      </section>

      <section id="meetings" className="panel-card full-width">
        <div className="panel-header">
          <div className="panel-title">회의 목록</div>
          <div className="toolbar-actions">
            <button type="button" className="button primary" onClick={openCreateModal}>
              등록
            </button>
          </div>
        </div>
        <div className="panel-body">
          {loading ? (
            <p className="empty-state">불러오는 중...</p>
          ) : meetings.length === 0 ? (
            <p className="empty-state">등록된 회의가 없습니다.</p>
          ) : (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>회의명</th>
                    <th>Mode</th>
                    <th>인물 모니터링</th>
                    <th>이메일 알림</th>
                    <th>Headless</th>
                    <th>Status</th>
                    <th>동작</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.map((meeting) => (
                    <tr key={meeting.id}>
                      <td>
                        <strong>{meeting.title}</strong>
                      </td>
                      <td>
                        <span className={getModeBadgeClass(meeting.mode)}>{meeting.mode}</span>
                      </td>
                      <td>
                        <span className={meeting.personMonitoringEnabled ? "badge green" : "badge gray"}>
                          {meeting.personMonitoringEnabled ? "활성" : "비활성"}
                        </span>
                      </td>
                      <td>
                        <span className={meeting.emailNotificationEnabled ? "badge blue" : "badge gray"}>
                          {meeting.emailNotificationEnabled ? "켜짐" : "꺼짐"}
                        </span>
                      </td>
                      <td>
                        <span className={meeting.headless ? "badge green" : "badge orange"}>
                          {meeting.headless ? "켜짐" : "꺼짐"}
                        </span>
                      </td>
                      <td>
                        <span className={getStatusBadgeClass(meeting.status)}>{meeting.status}</span>
                      </td>
                      <td>
                        <div className="button-row">
                          <button
                            type="button"
                            className="button secondary"
                            disabled={activeMeetingActionId === meeting.id}
                            onClick={() => void handleMonitorAction("start", meeting.id)}
                          >
                            시작
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            disabled={activeMeetingActionId === meeting.id}
                            onClick={() => void handleMonitorAction("stop", meeting.id)}
                          >
                            중지
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            disabled={activeMeetingActionId === meeting.id}
                            onClick={() => openEditModal(meeting)}
                          >
                            수정
                          </button>
                          <button
                            type="button"
                            className="button danger"
                            disabled={activeMeetingActionId === meeting.id}
                            onClick={() => void handleMeetingDelete(meeting.id)}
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

      {isModalOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="meeting-create-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div className="panel-title" id="meeting-create-title">
                {modalMode === "edit" ? "회의 수정" : "회의 등록"}
              </div>
            </div>
            <div className="modal-body">
              <form className="form-grid" onSubmit={handleMeetingSubmit}>
                {modalMode === "create" && (
                  <div style={{ marginBottom: "20px" }}>
                    <div className="field-label" style={{ marginBottom: "10px" }}>등록 유형 선택</div>
                    <div style={{ display: "flex", gap: "20px" }}>
                      <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                        <input
                          type="radio"
                          name="meetingType"
                          value="video"
                          checked={meetingType === "video"}
                          onChange={() => setMeetingType("video")}
                        />
                        <span>영상 회의 (URL) 모니터링</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                        <input
                          type="radio"
                          name="meetingType"
                          value="minutes"
                          checked={meetingType === "minutes"}
                          onChange={() => setMeetingType("minutes")}
                        />
                        <span>회의록 (PDF) 업로드</span>
                      </label>
                    </div>
                  </div>
                )}

                {meetingType === "video" ? (
                  <>
                    <label className="field">
                  <span className="field-label">회의명</span>
                  <input
                    className="input"
                    value={meetingForm.title}
                    onChange={(event) => setMeetingForm((current) => ({ ...current, title: event.target.value }))}
                    placeholder="예: Daily Standup"
                  />
                </label>

                <label className="field">
                  <span className="field-label">회의 URL</span>
                  <input
                    className="input"
                    value={meetingForm.url}
                    onChange={(event) => setMeetingForm((current) => ({ ...current, url: event.target.value }))}
                    placeholder="https://..."
                  />
                </label>

                <label className="field">
                  <span className="field-label">Selector</span>
                  <input
                    className="input"
                    value={meetingForm.subtitleSelector}
                    onChange={(event) =>
                      setMeetingForm((current) => ({
                        ...current,
                        subtitleSelector: event.target.value,
                      }))
                    }
                    placeholder=".subtitles-box"
                  />
                </label>

                <label className="field">
                  <span className="field-label">Mode</span>
                  <select
                    className="select"
                    value={meetingForm.mode}
                    onChange={(event) =>
                      setMeetingForm((current) => {
                        const mode = event.target.value as MonitorMode;
                        const selectorIsDefault =
                          current.subtitleSelector === ".subtitles-box" || current.subtitleSelector === ".incont";

                        return {
                          ...current,
                          mode,
                          subtitleSelector: selectorIsDefault
                            ? mode === "live"
                              ? ".incont"
                              : ".subtitles-box"
                            : current.subtitleSelector,
                        };
                      })
                    }
                  >
                    <option value="test">test</option>
                    <option value="live">live</option>
                  </select>
                </label>

                <label className="field field--inline">
                  <input
                    type="checkbox"
                    checked={meetingForm.personMonitoringEnabled}
                    onChange={(event) =>
                      setMeetingForm((current) => ({
                        ...current,
                        personMonitoringEnabled: event.target.checked,
                      }))
                    }
                  />
                  <span className="field-label">키워드 감지 시 인물 모니터링 캡처를 함께 저장</span>
                </label>

                <label className="field field--inline">
                  <input
                    type="checkbox"
                    checked={meetingForm.emailNotificationEnabled}
                    onChange={(event) =>
                      setMeetingForm((current) => ({
                        ...current,
                        emailNotificationEnabled: event.target.checked,
                      }))
                    }
                  />
                  <span className="field-label">감지 시 이메일 알림 발송</span>
                </label>

                <label className="field field--inline">
                  <input
                    type="checkbox"
                    checked={meetingForm.headless}
                    onChange={(event) =>
                      setMeetingForm((current) => ({
                        ...current,
                        headless: event.target.checked,
                      }))
                    }
                  />
                  <span className="field-label">headless로 실행</span>
                </label>
                </>
                ) : (
                  <div className="field" style={{ padding: "10px", backgroundColor: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                    <h4 style={{ margin: "0 0 10px 0", color: "#111827", fontSize: "14px" }}>📄 국회 회의록 PDF 업로드 가이드</h4>
                    <ul style={{ margin: "0 0 15px 0", paddingLeft: "20px", fontSize: "13px", color: "#4b5563" }}>
                      <li>대한민국 국회 의안정보시스템 또는 국회 영상회의록 시스템에서 제공하는 정식 <b>회의록 PDF 파일</b>을 업로드해주세요.</li>
                      <li>업로드 된 파일은 <b>회의록 파싱</b> 메뉴에서 자동으로 키워드 분석에 사용됩니다.</li>
                      <li>파일 크기는 최대 50MB로 제한됩니다.</li>
                    </ul>
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => document.getElementById('pdf-upload')?.click()}
                      style={{
                        border: `2px dashed ${isDragging ? '#3b82f6' : '#d1d5db'}`,
                        backgroundColor: isDragging ? '#eff6ff' : '#ffffff',
                        padding: '30px',
                        textAlign: 'center',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        marginBottom: '10px'
                      }}
                    >
                      <input
                        id="pdf-upload"
                        type="file"
                        accept=".pdf"
                        multiple
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length > 0) {
                            setSelectedFiles(prev => {
                              const newFiles = [...prev, ...files];
                              return newFiles.filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
                            });
                          }
                          e.target.value = '';
                        }}
                        style={{ display: "none" }}
                      />
                      <div style={{ color: isDragging ? '#2563eb' : '#6b7280', fontSize: '14px', fontWeight: 500 }}>
                        📁 클릭하여 파일을 선택하거나 이곳에 PDF 파일을 드래그 앤 드롭하세요
                      </div>
                    </div>
                    {selectedFiles.length > 0 && (
                      <div style={{ marginTop: "10px", fontSize: "13px", color: "#4b5563" }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>선택된 파일: {selectedFiles.length}개</strong>
                          <button 
                            type="button" 
                            onClick={() => setSelectedFiles([])}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', textDecoration: 'underline' }}
                          >
                            전체 지우기
                          </button>
                        </div>
                        <ul style={{ paddingLeft: "20px", marginTop: "5px", listStyleType: "circle", maxHeight: "150px", overflowY: "auto" }}>
                          {selectedFiles.map(f => (
                            <li key={f.name} style={{ marginBottom: "4px" }}>
                              {f.name} <span style={{ color: '#9ca3af' }}>({(f.size / 1024 / 1024).toFixed(2)}MB)</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="button-row">
                  <button type="button" className="button secondary" onClick={closeModal}>
                    취소
                  </button>
                  <button type="submit" className="button primary" disabled={submittingMeeting}>
                    {submittingMeeting ? (modalMode === "edit" ? "수정 중..." : "추가 중...") : modalMode === "edit" ? "수정" : "추가"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
