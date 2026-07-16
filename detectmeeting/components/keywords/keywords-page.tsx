"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import { LockIcon } from "@/components/shared/icons";
import {
  fetchJson,
  getErrorMessage,
  initialKeywordForm,
  type KeywordFormState,
  type KeywordItem
} from "@/components/shared/monitor-admin";

export function KeywordsPage() {
  const [keywords, setKeywords] = useState<KeywordItem[]>([]);
  const [keywordForm, setKeywordForm] = useState<KeywordFormState>(initialKeywordForm);
  const [loading, setLoading] = useState(true);
  const [submittingKeyword, setSubmittingKeyword] = useState(false);
  const [activeKeywordActionId, setActiveKeywordActionId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    void loadKeywords();
  }, []);

  const enabledCount = keywords.filter((keyword) => keyword.enabled).length;
  const duplicateAllowedCount = keywords.filter((keyword) => keyword.allowDuplicatePerMeeting).length;

  async function loadKeywords(): Promise<void> {
    setLoading(true);
    setMessage(null);

    try {
      const result = await fetchJson<{ items: KeywordItem[] }>("/api/keywords");
      setKeywords(result.items);
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  async function handleKeywordSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmittingKeyword(true);
    setMessage(null);

    try {
      await fetchJson<{ item: KeywordItem }>("/api/keywords", {
        method: "POST",
        body: JSON.stringify(keywordForm)
      });

      setKeywordForm(initialKeywordForm);
      setIsCreateModalOpen(false);
      setMessage({ type: "success", text: "키워드가 등록되었습니다." });
      await loadKeywords();
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setSubmittingKeyword(false);
    }
  }

  async function handleKeywordDelete(id: string): Promise<void> {
    setActiveKeywordActionId(id);
    setMessage(null);

    try {
      await fetchJson<{ id: string | null }>("/api/keywords?id=" + encodeURIComponent(id), {
        method: "DELETE"
      });

      setMessage({ type: "success", text: "키워드가 삭제되었습니다." });
      await loadKeywords();
    } catch (error) {
      setMessage({ type: "error", text: getErrorMessage(error) });
    } finally {
      setActiveKeywordActionId(null);
    }
  }

  return (
    <main className="card-stack">
      {message ? <div className={`message ${message.type}`}>{message.text}</div> : null}

      <section className="toolbar">
        <div className="title-row">
          <span className="badge orange">
            <LockIcon className="nav-icon" />
          </span>
          <strong>키워드</strong>
        </div>
        <div className="toolbar-spacer" />
        <div className="button-row">
          <button type="button" className="button secondary" onClick={() => void loadKeywords()} disabled={loading}>
            {loading ? "불러오는 중" : "새로고침"}
          </button>
        </div>
      </section>

      <section id="keywords" className="panel-card full-width">
        <div className="panel-header">
          <div className="panel-title">키워드 목록</div>
          <div className="toolbar-actions">
            <button type="button" className="button primary" onClick={() => setIsCreateModalOpen(true)}>
              등록
            </button>
          </div>
        </div>
        <div className="panel-body">
          {loading ? (
            <p className="empty-state">불러오는 중...</p>
          ) : keywords.length === 0 ? (
            <p className="empty-state">등록된 키워드가 없습니다.</p>
          ) : (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>키워드</th>
                    <th>Enabled</th>
                    <th>중복 허용</th>
                    <th>동작</th>
                  </tr>
                </thead>
                <tbody>
                  {keywords.map((keyword) => (
                    <tr key={keyword.id}>
                      <td>
                        <strong>{keyword.text}</strong>
                      </td>
                      <td>{keyword.enabled ? <span className="badge green">ON</span> : <span className="badge gray">OFF</span>}</td>
                      <td>{keyword.allowDuplicatePerMeeting ? "허용" : "비허용"}</td>
                      <td>
                        <button
                          type="button"
                          className="button danger"
                          disabled={activeKeywordActionId === keyword.id}
                          onClick={() => void handleKeywordDelete(keyword.id)}
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {isCreateModalOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="keyword-create-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div className="panel-title" id="keyword-create-title">키워드 등록</div>
            </div>
            <div className="modal-body">
              <form className="form-grid" onSubmit={handleKeywordSubmit}>
                <label className="field">
                  <span className="field-label">키워드</span>
                  <input
                    className="input"
                    value={keywordForm.text}
                    onChange={(event) => setKeywordForm((current) => ({ ...current, text: event.target.value }))}
                    placeholder="예: 장애, 긴급"
                  />
                </label>

                <label className="toggle-row">
                  <span>Enabled</span>
                  <input
                    type="checkbox"
                    checked={keywordForm.enabled}
                    onChange={(event) => setKeywordForm((current) => ({ ...current, enabled: event.target.checked }))}
                  />
                </label>

                <label className="toggle-row">
                  <span>allowDuplicatePerMeeting</span>
                  <input
                    type="checkbox"
                    checked={keywordForm.allowDuplicatePerMeeting}
                    onChange={(event) =>
                      setKeywordForm((current) => ({
                        ...current,
                        allowDuplicatePerMeeting: event.target.checked
                      }))
                    }
                  />
                </label>

                <div className="button-row">
                  <button type="button" className="button secondary" onClick={() => setIsCreateModalOpen(false)}>
                    취소
                  </button>
                  <button type="submit" className="button primary" disabled={submittingKeyword}>
                    {submittingKeyword ? "추가 중..." : "추가"}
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
