"use client";

import type { PersonDirectoryEntry } from "@/lib/types/api";

function joinNonEmpty(values: Array<string | undefined | null>): string {
  return values.filter((value): value is string => Boolean(value && value.trim())).join(" · ");
}

function toPersonImageUrl(filePath: string): string {
  const normalized = filePath.replaceAll("\\", "/");
  const fileName = normalized.split("/").pop() ?? "";
  return `/api/person-images/${encodeURIComponent(fileName)}`;
}

export function PersonInspectorModal({
  entry,
  isOpen,
  onClose,
}: Readonly<{
  entry: PersonDirectoryEntry | null;
  isOpen: boolean;
  onClose: () => void;
}>) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="modal-backdrop person-inspector-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card modal-card--wide person-inspector-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-inspector-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div className="panel-title" id="person-inspector-title">
            인물 정보
          </div>
          <button type="button" className="button secondary" onClick={onClose}>
            닫기
          </button>
        </div>

        <div className="modal-body person-inspector-modal-body">
          {!entry ? (
            <div className="message error">등록된 인물 정보를 찾을 수 없습니다.</div>
          ) : (
            <div className="person-inspector-modal__layout">
              <section className="person-inspector-modal__profile panel-card">
                <div className="person-inspector-modal__profile-top">
                  <div className="person-inspector-modal__profile-title">
                    <strong className="person-inspector-modal__name">{entry.person.name}</strong>
                    <span className="person-inspector-modal__subtitle">
                      등록일 {new Date(entry.person.createdAt).toLocaleString("ko-KR")}
                    </span>
                  </div>

                  {entry.representativeImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={toPersonImageUrl(entry.representativeImage.filePath)}
                      alt={entry.person.name}
                      className="person-inspector-modal__image"
                    />
                  ) : (
                    <div className="person-inspector-modal__image person-inspector-modal__image--empty">
                      No Image
                    </div>
                  )}
                </div>

                <div className="person-inspector-modal__profile-meta">
                  {entry.person.specialNote ? (
                    <div className="person-inspector-modal__note">
                      <strong>특이사항</strong>
                      <p>{entry.person.specialNote}</p>
                    </div>
                  ) : (
                    <div className="person-inspector-modal__empty-inline">특이사항이 없습니다.</div>
                  )}

                  {entry.assemblyHistory ? null : (
                    <div className="person-inspector-modal__empty-inline">국회의원 이력이 없습니다.</div>
                  )}

                  {entry.assemblyHistory ? (
                    entry.assemblyHistory.items.length > 0 ? (
                      <div className="person-inspector-modal__history-list">
                        {entry.assemblyHistory.items.map((item, index) => (
                          <article key={`${item.memberCode}-${index}`} className="person-inspector-modal__history-card">
                            <dl className="person-inspector-modal__history-grid">
                              <div>
                                <dt>정당</dt>
                                <dd>{item.partyName ?? "-"}</dd>
                              </div>
                              <div>
                                <dt>선거구</dt>
                                <dd>{item.districtName ?? "-"}</dd>
                              </div>
                              <div>
                                <dt>위원회</dt>
                                <dd>{item.committeeName ?? item.affiliatedCommitteeName ?? "-"}</dd>
                              </div>
                              <div>
                                <dt>대수</dt>
                                <dd>{item.electedTerms ?? "-"}</dd>
                              </div>
                              <div>
                                <dt>직책</dt>
                                <dd>{item.positionName ?? "-"}</dd>
                              </div>
                              <div>
                                <dt>재선</dt>
                                <dd>{item.reelectionType ?? "-"}</dd>
                              </div>
                            </dl>

                            {item.history ? (
                              <p className="person-inspector-modal__history-text">{item.history}</p>
                            ) : null}
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="person-inspector-modal__empty-inline">
                        저장된 국회의원 이력 항목이 없습니다.
                      </div>
                    )
                  ) : null}

                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
