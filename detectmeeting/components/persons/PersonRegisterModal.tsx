"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  downloadRemoteImageAsFile,
  searchAssemblyMemberHistory,
  registerPersonWithImages,
  searchNaverImageCandidates,
} from "@/lib/api/client";
import { AssemblyMemberHistoryPanel } from "@/components/persons/AssemblyMemberHistoryPanel";
import type { AssemblyMemberHistoryResponse, NaverImageSearchItem } from "@/lib/types/api";

const MAX_SELECTION = 10;
const MAX_RESULTS = 20;

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, "");
}

function buildFileName(url: string, index: number): string {
  try {
    const parsed = new URL(url);
    const rawName = parsed.pathname.split("/").pop()?.trim();
    if (rawName) {
      return decodeURIComponent(rawName);
    }
  } catch {
    // fall back below
  }

  return `naver-image-${index + 1}.jpg`;
}

export function PersonRegisterModal() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [personName, setPersonName] = useState("");
  const [specialNote, setSpecialNote] = useState("");
  const [searching, setSearching] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [assemblyError, setAssemblyError] = useState<string | null>(null);
  const [registerMessage, setRegisterMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [results, setResults] = useState<NaverImageSearchItem[]>([]);
  const [selectedLinks, setSelectedLinks] = useState<string[]>([]);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [assemblyHistory, setAssemblyHistory] = useState<AssemblyMemberHistoryResponse | null>(null);

  const selectedCount = selectedLinks.length;
  const selectedSet = useMemo(() => new Set(selectedLinks), [selectedLinks]);
  const selectedResults = useMemo(
    () => results.filter((item) => selectedSet.has(item.link)),
    [results, selectedSet],
  );

  function resetModalState() {
    setPersonName("");
    setSpecialNote("");
    setSearchError(null);
    setAssemblyError(null);
    setRegisterMessage(null);
    setResults([]);
    setSelectedLinks([]);
    setSearchedQuery("");
    setAssemblyHistory(null);
  }

  function closeModal() {
    resetModalState();
    setIsOpen(false);
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = personName.trim();

    if (!query) {
      setSearchError("검색할 이름을 입력하세요.");
      return;
    }

    setSearching(true);
    setSearchError(null);
    setAssemblyError(null);
    setRegisterMessage(null);
    setResults([]);
    setSelectedLinks([]);
    setSearchedQuery(query);
    setAssemblyHistory(null);

    try {
      const [imageResult, assemblyResult] = await Promise.allSettled([
        searchNaverImageCandidates(query),
        searchAssemblyMemberHistory(query),
      ]);

      if (imageResult.status === "fulfilled") {
        setResults(imageResult.value.items.slice(0, MAX_RESULTS));

        if (imageResult.value.items.length === 0) {
          setSearchError("검색 결과가 없습니다.");
        }
      } else {
        setSearchError(
          imageResult.reason instanceof Error
            ? imageResult.reason.message
            : "이미지 검색 중 오류가 발생했습니다.",
        );
      }

      if (assemblyResult.status === "fulfilled") {
        setAssemblyHistory(assemblyResult.value);

        if (assemblyResult.value.items.length === 0) {
          setAssemblyError("조회 결과가 없습니다.");
        }
      } else {
        setAssemblyError(
          assemblyResult.reason instanceof Error
            ? assemblyResult.reason.message
            : "국회의원 이력 조회 중 오류가 발생했습니다.",
        );
      }
    } finally {
      setSearching(false);
    }
  }

  function toggleSelection(item: NaverImageSearchItem) {
    setRegisterMessage(null);

    setSelectedLinks((current) => {
      if (current.includes(item.link)) {
        return current.filter((link) => link !== item.link);
      }

      if (current.length >= MAX_SELECTION) {
        setRegisterMessage({
          type: "error",
          text: `이미지는 최대 ${MAX_SELECTION}장까지 선택할 수 있습니다.`,
        });
        return current;
      }

      return [...current, item.link];
    });
  }

  async function handleRegister() {
    const query = personName.trim();
    if (!query) {
      setRegisterMessage({ type: "error", text: "이름을 입력하세요." });
      return;
    }

    if (selectedResults.length === 0) {
      setRegisterMessage({ type: "error", text: "선택한 이미지가 없습니다." });
      return;
    }

    setRegistering(true);
    setRegisterMessage(null);

    try {
      const downloads = await Promise.all(
        selectedResults.map(async (item, index) => {
          try {
            const file = await downloadRemoteImageAsFile({
              url: item.link,
              fileName: buildFileName(item.link, index),
            });

            return { ok: true as const, file };
          } catch (error) {
            return {
              ok: false as const,
              reason: error instanceof Error ? error.message : "이미지 다운로드 실패",
            };
          }
        }),
      );

      const files = downloads
        .filter((item): item is { ok: true; file: File } => item.ok)
        .map((item) => item.file);
      const failedCount = downloads.length - files.length;

      if (files.length === 0) {
        throw new Error("선택한 이미지를 다운로드하지 못했습니다.");
      }

      await registerPersonWithImages({
        name: query,
        specialNote: specialNote.trim() || undefined,
        files,
        assemblyHistory,
      });

      if (failedCount > 0) {
        setRegisterMessage({
          type: "success",
          text: `등록 완료. 일부 이미지(${failedCount}장)는 다운로드하지 못했습니다.`,
        });
      } else {
        setRegisterMessage({
          type: "success",
          text: "등록 완료되었습니다.",
        });
      }

      router.refresh();
      closeModal();
    } catch (error) {
      setRegisterMessage({
        type: "error",
        text: error instanceof Error ? error.message : "등록 처리 중 오류가 발생했습니다.",
      });
    } finally {
      setRegistering(false);
    }
  }

  return (
    <>
      <button type="button" className="button primary" onClick={() => setIsOpen(true)}>
        인물 등록
      </button>

      {isOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal-card modal-card--wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="person-register-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <div className="panel-title" id="person-register-title">인물 등록</div>
                <div className="panel-subtitle">
                  이름으로 검색한 후보 이미지 20개 중 최대 10장을 골라 등록합니다.
                </div>
              </div>

              <div className="button-row">
                <button type="button" className="button secondary" onClick={closeModal}>
                  닫기
                </button>
              </div>
            </div>

            <div className="modal-body">
              <div className="person-register-modal">
                <form className="person-register-search" onSubmit={handleSearch}>
                  <label className="field" htmlFor="person-search-name">
                    <span className="field-label">검색할 이름</span>
                    <input
                      id="person-search-name"
                      className="input"
                      value={personName}
                      onChange={(event) => setPersonName(event.target.value)}
                      placeholder="예: 홍길동"
                    />
                  </label>

                  <div className="button-row">
                    <button type="submit" className="button primary" disabled={searching}>
                      {searching ? "검색 중..." : "이미지 검색"}
                    </button>
                    <button type="button" className="button secondary" onClick={resetModalState} disabled={searching || registering}>
                      초기화
                    </button>
                  </div>
                </form>

                {searchError ? (
                  <div className="message error">
                    <strong>검색 실패</strong>
                    <p className="panel-subtitle">{searchError}</p>
                  </div>
                ) : null}

                {registerMessage ? (
                  <div className={`message ${registerMessage.type}`}>
                    <strong>{registerMessage.type === "success" ? "등록 완료" : "등록 실패"}</strong>
                    <p className="panel-subtitle">{registerMessage.text}</p>
                  </div>
                ) : null}

                <section className="panel-card person-register-results">
                  <div className="panel-header">
                    <div>
                      <div className="panel-title">이미지 후보</div>
                      <div className="panel-subtitle">
                        상위 {MAX_RESULTS}개 후보 중 사람이 가장 잘 보이는 이미지를 선택하세요.
                      </div>
                    </div>
                    <span className="mini-pill">
                      선택 {selectedCount} / {MAX_SELECTION}
                    </span>
                  </div>

                  <div className="panel-body">
                    {searching ? (
                      <p className="empty-state">검색 중...</p>
                    ) : results.length === 0 ? (
                      <p className="empty-state">이름을 입력하고 이미지를 검색하세요.</p>
                    ) : (
                      <div className="person-search-grid">
                        {results.map((item) => {
                          const isSelected = selectedSet.has(item.link);
                          return (
                            <button
                              key={item.link}
                              type="button"
                              className={`person-search-card${isSelected ? " person-search-card--selected" : ""}`}
                              onClick={() => toggleSelection(item)}
                            >
                              <span className="person-search-card__check">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  readOnly
                                  aria-label="선택"
                                />
                              </span>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.thumbnail}
                                alt={stripTags(item.title)}
                                className="person-search-card__image"
                              />
                              <span className="person-search-card__title">
                                {stripTags(item.title) || "제목 없음"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>

                <AssemblyMemberHistoryPanel
                  query={searchedQuery}
                  loading={searching}
                  error={assemblyError}
                  items={assemblyHistory?.items ?? []}
                />

                <label className="field person-register-note" htmlFor="person-special-note">
                  <span className="field-label">특이사항</span>
                  <textarea
                    id="person-special-note"
                    className="input person-register-note__textarea"
                    value={specialNote}
                    onChange={(event) => setSpecialNote(event.target.value)}
                    rows={4}
                  />
                </label>

                <div className="person-register-summary">
                  <div className="panel-subtitle">
                    선택된 이미지 {selectedCount}장. 최대 10장까지 등록할 수 있습니다.
                  </div>

                  <div className="button-row">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setSelectedLinks([])}
                      disabled={selectedLinks.length === 0 || registering}
                    >
                      선택 해제
                    </button>
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => void handleRegister()}
                      disabled={registering || selectedCount === 0}
                    >
                      {registering ? "등록 중..." : "선택 이미지로 등록"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
