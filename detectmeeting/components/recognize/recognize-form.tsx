"use client";

import { useEffect, useMemo, useState } from "react";
import { recognizeImage } from "@/lib/api/client";
import type { RecognizeResponse } from "@/lib/types/api";
import { FaceBoxViewer } from "@/components/recognize/FaceBoxViewer";
import { RecognitionResultList } from "@/components/recognize/RecognitionResultList";
import { RecognitionUpload } from "@/components/recognize/RecognitionUpload";

type RequestState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; data: RecognizeResponse }
  | { kind: "no-face"; data: RecognizeResponse }
  | { kind: "no-result"; data: RecognizeResponse }
  | { kind: "error"; message: string };

export function RecognizeForm() {
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<RequestState>({ kind: "idle" });

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const recognizedFaces =
    state.kind === "success" || state.kind === "no-face" || state.kind === "no-result"
      ? state.data.recognizedFaces
      : [];
  const isSubmitting = state.kind === "loading";

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file) {
      setState({ kind: "error", message: "분석할 이미지 파일을 선택하세요." });
      return;
    }

    setState({ kind: "loading" });

    try {
      const data = await recognizeImage(file);

      if (data.recognizedFaces.length === 0) {
        setState({ kind: "no-face", data });
        return;
      }

      const hasMatch = data.recognizedFaces.some(
        (face) => face.decision === "match" || face.decision === "uncertain",
      );

      if (!hasMatch) {
        setState({ kind: "no-result", data });
        return;
      }

      setState({ kind: "success", data });
    } catch (error) {
      setState({
        kind: "error",
        message:
          error instanceof Error ? error.message : "인물 판별 요청에 실패했습니다.",
      });
    }
  }

  return (
    <div className="card-grid">
      <section className="panel">
        <form className="stack" onSubmit={handleSubmit}>
          <RecognitionUpload
            file={file}
            disabled={isSubmitting}
            onFileChange={(nextFile) => {
              setFile(nextFile);
              setState({ kind: "idle" });
            }}
          />

          <button className="button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "분석 중..." : "분석 실행"}
          </button>
        </form>

        {state.kind === "loading" ? (
          <div className="status" style={{ marginTop: 20 }}>
            <strong>분석 중</strong>
            <p className="helper-text">
              업로드 이미지 저장 후 얼굴 검출과 등록 인물 비교를 진행하고 있습니다.
            </p>
          </div>
        ) : null}

        {state.kind === "error" ? (
          <div className="status status--error" style={{ marginTop: 20 }}>
            <strong>오류</strong>
            <p className="helper-text">{state.message}</p>
          </div>
        ) : null}

        {state.kind === "no-face" ? (
          <div className="status" style={{ marginTop: 20 }}>
            <strong>얼굴 없음</strong>
            <p className="helper-text">로그 ID: {state.data.logId}</p>
            <p className="helper-text">
              업로드는 완료됐지만 검출된 얼굴이 없습니다.
            </p>
          </div>
        ) : null}

        {state.kind === "no-result" ? (
          <div className="stack" style={{ marginTop: 20 }}>
            <div className="status">
              <strong>결과 없음</strong>
              <p className="helper-text">로그 ID: {state.data.logId}</p>
              <p className="helper-text">
                얼굴은 검출됐지만 등록된 인물과 일치하는 결과가 없습니다.
              </p>
            </div>
            <RecognitionResultList faces={state.data.recognizedFaces} />
          </div>
        ) : null}

        {state.kind === "success" ? (
          <div className="stack" style={{ marginTop: 20 }}>
            <div className="status status--success">
              <strong>분석 완료</strong>
              <p className="helper-text">업로드 경로: {state.data.uploadPath}</p>
              <p className="helper-text">로그 ID: {state.data.logId}</p>
            </div>
            <RecognitionResultList faces={state.data.recognizedFaces} />
          </div>
        ) : null}
      </section>

      <section className="panel panel--subtle stack">
        <div>
          <h2>이미지와 얼굴 위치</h2>
          <p className="helper-text">
            원본 이미지 위에 얼굴 박스를 단순한 오버레이로 표시합니다.
          </p>
        </div>

        <FaceBoxViewer
          imageUrl={previewUrl}
          imageAlt={file?.name ?? "업로드 미리보기"}
          faces={recognizedFaces}
        />

        {file ? (
          <div className="preview-card__meta preview-card__meta--inline">
            <span>{file.name}</span>
            <span>검출 얼굴 수: {recognizedFaces.length}</span>
          </div>
        ) : null}
      </section>
    </div>
  );
}
