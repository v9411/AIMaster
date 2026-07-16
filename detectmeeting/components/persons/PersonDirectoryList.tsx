"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { deletePerson } from "@/lib/api/client";
import { PersonInspectorModal } from "@/components/shared/person-inspector";
import type { PersonDirectoryEntry } from "@/lib/types/api";

function toPersonImageUrl(filePath: string): string {
  const normalized = filePath.replaceAll("\\", "/");
  const fileName = normalized.split("/").pop() ?? "";
  return `/api/person-images/${encodeURIComponent(fileName)}`;
}

function joinNonEmpty(values: Array<string | undefined | null>): string {
  return values.filter((value): value is string => Boolean(value && value.trim())).join(" · ");
}

export function PersonDirectoryList({
  entries,
}: Readonly<{
  entries: PersonDirectoryEntry[];
}>) {
  const router = useRouter();
  const [deletingPersonId, setDeletingPersonId] = useState<string | null>(null);
  const [viewingEntry, setViewingEntry] = useState<PersonDirectoryEntry | null>(null);

  async function handleDelete(personId: string) {
    const confirmed = window.confirm("이 인물을 삭제하시겠습니까? 관련 이미지와 임베딩도 함께 삭제됩니다.");
    if (!confirmed) {
      return;
    }

    setDeletingPersonId(personId);

    try {
      await deletePerson(personId);
      router.refresh();
    } finally {
      setDeletingPersonId(null);
    }
  }

  if (entries.length === 0) {
    return (
      <>
        <div className="status-panel">
          <div className="status">
            <strong>등록 인물 없음</strong>
            <p className="helper-text">상단의 인물 등록 팝업에서 얼굴 이미지를 저장하세요.</p>
          </div>
        </div>
        <PersonInspectorModal entry={viewingEntry} isOpen={viewingEntry !== null} onClose={() => setViewingEntry(null)} />
      </>
    );
  }

  return (
    <>
      <section className="person-directory-grid">
        {entries.map(({ person, representativeImage, assemblyHistory }) => {
          const primaryHistory = assemblyHistory?.items[0] ?? null;
          const historyMeta = primaryHistory
            ? joinNonEmpty([primaryHistory.partyName, primaryHistory.districtName, primaryHistory.committeeName])
            : "";

          return (
            <article
              key={person.personId}
              className="person-directory-card"
              role="button"
              tabIndex={0}
              onClick={() => setViewingEntry({ person, representativeImage, assemblyHistory })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setViewingEntry({ person, representativeImage, assemblyHistory });
                }
              }}
            >
              <div className="person-directory-card__media">
                {representativeImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={toPersonImageUrl(representativeImage.filePath)}
                    alt={person.name}
                    className="person-directory-card__image"
                  />
                ) : (
                  <div className="person-directory-card__empty">No Image</div>
                )}
              </div>

              <div className="person-directory-card__body">
                <div className="person-directory-card__header">
                  <strong className="person-directory-card__name">{person.name}</strong>
                </div>

                <div className="person-directory-card__meta">
                  <span>등록일 {new Date(person.createdAt).toLocaleString("ko-KR")}</span>
                  {historyMeta ? <span>{historyMeta}</span> : null}
                </div>

                <div className="button-row">
                  <button
                    type="button"
                    className="button danger"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleDelete(person.personId);
                    }}
                    disabled={deletingPersonId === person.personId}
                  >
                    {deletingPersonId === person.personId ? "삭제 중..." : "삭제"}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <PersonInspectorModal
        entry={viewingEntry}
        isOpen={viewingEntry !== null}
        onClose={() => setViewingEntry(null)}
      />
    </>
  );
}
