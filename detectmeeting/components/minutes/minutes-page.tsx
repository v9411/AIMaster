"use client";

import { useState } from "react";
import { DocumentIcon } from "@/components/shared/icons";

interface ParseResult {
  file: string;
  matchedCount?: number;
  matchedKeywords?: string[];
  keywordSentences?: Record<string, string[]>;
  error?: string;
}

export function MinutesPage() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ParseResult[] | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleParse() {
    setLoading(true);
    setMessage(null);
    setResults(null);

    try {
      const res = await fetch("/api/minutes/parse");
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.message || data.error || "파싱에 실패했습니다.");
      }
      
      setResults(data.results);
      setMessage({ type: "success", text: `총 ${data.keywordsScanned}개의 키워드로 스캔을 완료했습니다.` });
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="card-stack">
      {message ? <div className={`message ${message.type}`}>{message.text}</div> : null}

      <section className="toolbar">
        <div className="title-row">
          <span className="badge orange">
            <DocumentIcon className="nav-icon" />
          </span>
          <strong>회의록 파싱</strong>
        </div>
        <div className="toolbar-spacer" />
        <div className="button-row">
          <button type="button" className="button primary" onClick={handleParse} disabled={loading}>
            {loading ? "파싱 중..." : "회의록 파싱 시작"}
          </button>
        </div>
      </section>

      <section className="panel-card full-width">
        <div className="panel-header">
          <div className="panel-title">분석 결과</div>
        </div>
        <div className="panel-body">
          {!results ? (
            <p className="empty-state">버튼을 눌러 회의록 파싱을 시작하세요.</p>
          ) : results.length === 0 ? (
            <p className="empty-state">처리할 회의록 파일이 없습니다.</p>
          ) : (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>파일명</th>
                    <th>매칭 키워드 수</th>
                    <th>매칭된 키워드</th>
                    <th>상세 내용</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((res, i) => (
                    <tr key={i}>
                      <td><strong>{res.file}</strong></td>
                      {res.error ? (
                        <td colSpan={3} style={{ color: 'red' }}>{res.error}</td>
                      ) : (
                        <>
                          <td>{res.matchedCount}개</td>
                          <td>
                            {res.matchedKeywords?.map(kw => (
                              <span key={kw} className="badge blue" style={{ marginRight: '4px', marginBottom: '4px', display: 'inline-block' }}>
                                {kw}
                              </span>
                            ))}
                          </td>
                          <td>
                            <div style={{ maxHeight: '150px', overflowY: 'auto', fontSize: '0.85em', color: '#555' }}>
                              {res.keywordSentences && Object.entries(res.keywordSentences).map(([kw, sentences]) => (
                                <div key={kw} style={{ marginBottom: '8px' }}>
                                  <strong style={{ color: '#000' }}>[{kw}]</strong>
                                  <ul style={{ paddingLeft: '20px', marginTop: '4px' }}>
                                    {sentences.map((s, idx) => <li key={idx}>{s.trim()}</li>)}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
