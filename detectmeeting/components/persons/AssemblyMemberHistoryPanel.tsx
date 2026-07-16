"use client";

import type { AssemblyMemberHistoryItem } from "@/lib/types/api";

function joinNonEmpty(values: Array<string | undefined | null>): string {
  return values.filter((value): value is string => Boolean(value && value.trim())).join(" · ");
}

function trimParagraph(value: string, maxLength = 220): string {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, maxLength).trimEnd()}...`;
}

export function AssemblyMemberHistoryPanel({
  query,
  loading,
  error,
  items,
}: Readonly<{
  query: string;
  loading: boolean;
  error: string | null;
  items: AssemblyMemberHistoryItem[];
}>) {
  const hasQuery = query.trim().length > 0;

  return (
    <section className="panel-card assembly-history-panel">
      <div className="panel-header">
        <div>
          <div className="panel-title">국회의원 이력</div>
          <div className="panel-subtitle">
            {hasQuery ? `${query.trim()} 검색 결과` : "이름을 입력하면 공식 이력을 함께 확인할 수 있습니다."}
          </div>
        </div>
        {hasQuery ? <span className="mini-pill">{items.length}건</span> : null}
      </div>

      <div className="panel-body">
        {loading ? (
          <p className="empty-state">국회의원 이력을 조회 중...</p>
        ) : error ? (
          <div className="message error">
            <strong>조회 실패</strong>
            <p className="panel-subtitle">{error}</p>
          </div>
        ) : items.length === 0 ? (
          <p className="empty-state">
            {hasQuery ? "조회 결과가 없습니다." : "검색 후 이력이 표시됩니다."}
          </p>
        ) : (
          <div className="assembly-history-list">
            {items.map((item) => {
              const summary = joinNonEmpty([item.positionName, item.partyName, item.districtName]);
              const meta = joinNonEmpty([item.electedTerms, item.reelectionType, item.officeRoom]);

              return (
                <article key={item.memberCode} className="assembly-history-card">
                  <div className="assembly-history-card__body">
                    <div className="assembly-history-card__header">
                      <strong className="assembly-history-card__name">
                        {item.name}
                        {item.chineseName ? <span className="assembly-history-card__subname"> {item.chineseName}</span> : null}
                      </strong>
                    </div>

                    {summary ? <p className="assembly-history-card__summary">{summary}</p> : null}

                    <div className="assembly-history-card__chips">
                      {item.positionName ? <span className="mini-pill">{item.positionName}</span> : null}
                      {item.electedTerms ? <span className="mini-pill">{item.electedTerms}</span> : null}
                      {item.reelectionType ? <span className="mini-pill">{item.reelectionType}</span> : null}
                      {item.officeRoom ? <span className="mini-pill">{item.officeRoom}</span> : null}
                    </div>

                    <div className="assembly-history-card__meta">
                      {item.committeeName ? <span>위원회 {item.committeeName}</span> : null}
                      {item.affiliatedCommitteeName && item.affiliatedCommitteeName !== item.committeeName ? (
                        <span>소속 {item.affiliatedCommitteeName}</span>
                      ) : null}
                      {item.phoneNumber ? <span>전화 {item.phoneNumber}</span> : null}
                      {item.emailAddress ? <span>이메일 {item.emailAddress}</span> : null}
                      {item.homepageUrl ? <span>홈페이지 {item.homepageUrl}</span> : null}
                      {item.gender ? <span>성별 {item.gender}</span> : null}
                      {item.birthDate ? <span>생년월일 {item.birthDate}</span> : null}
                    </div>

                    {meta ? <p className="assembly-history-card__note">{meta}</p> : null}

                    {item.history ? (
                      <p className="assembly-history-card__history">{trimParagraph(item.history)}</p>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
