"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { registerPersonWithImages } from "@/lib/api/client";
import type { RegisterPersonResponse } from "@/lib/types/api";
import { ImageDropzone } from "@/components/register/ImageDropzone";
import { PreviewGrid } from "@/components/register/PreviewGrid";
import { RegisterResult } from "@/components/register/RegisterResult";

type FormState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "success"; result: RegisterPersonResponse }
  | { kind: "error"; message: string; result: RegisterPersonResponse | null };

interface SelectedImage {
  id: string;
  file: File;
  previewUrl: string;
}

type PersonRegisterFormProps = {
  onRegistered?: () => void;
  compact?: boolean;
};

const MAX_FILES = 10;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png"]);

function formatFileSize(bytes: number): string {
  const sizeInMb = bytes / (1024 * 1024);
  return `${sizeInMb.toFixed(sizeInMb >= 1 ? 1 : 2)} MB`;
}

function isAllowedFile(file: File): boolean {
  if (ALLOWED_TYPES.has(file.type)) {
    return true;
  }

  const lowerName = file.name.toLowerCase();
  return (
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png")
  );
}

export function PersonRegisterForm({
  onRegistered,
  compact = false
}: Readonly<PersonRegisterFormProps>) {
  const [name, setName] = useState("");
  const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [state, setState] = useState<FormState>({ kind: "idle" });
  const notifiedSuccessRef = useRef(false);

  useEffect(() => {
    return () => {
      selectedImages.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [selectedImages]);

  useEffect(() => {
    if (state.kind === "success") {
      if (!notifiedSuccessRef.current) {
        notifiedSuccessRef.current = true;
        onRegistered?.();
      }
      return;
    }

    notifiedSuccessRef.current = false;
  }, [onRegistered, state.kind]);

  const previewItems = useMemo(
    () =>
      selectedImages.map((item) => ({
        id: item.id,
        name: item.file.name,
        sizeLabel: formatFileSize(item.file.size),
        previewUrl: item.previewUrl,
      })),
    [selectedImages],
  );

  const canSubmit =
    name.trim().length > 0 &&
    selectedImages.length > 0 &&
    selectedImages.length <= MAX_FILES &&
    state.kind !== "submitting";

  function applyFiles(files: File[]) {
    setErrorMessage(null);

    const invalidFile = files.find((file) => !isAllowedFile(file));
    if (invalidFile) {
      setErrorMessage("JPG, JPEG, PNG 파일만 업로드할 수 있습니다.");
      return;
    }

    setSelectedImages((previous) => {
      const existingKeys = new Set(
        previous.map((item) => `${item.file.name}-${item.file.size}`),
      );

      const nextItems = [...previous];

      for (const file of files) {
        const fileKey = `${file.name}-${file.size}`;
        if (existingKeys.has(fileKey)) {
          continue;
        }

        if (nextItems.length >= MAX_FILES) {
          setErrorMessage("이미지는 최대 10장까지 업로드할 수 있습니다.");
          break;
        }

        existingKeys.add(fileKey);
        nextItems.push({
          id: crypto.randomUUID(),
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }

      return nextItems;
    });
  }

  function removeImage(id: string) {
    setSelectedImages((previous) => {
      const target = previous.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }

      return previous.filter((item) => item.id !== id);
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!name.trim()) {
      setErrorMessage("사람 이름을 입력하세요.");
      return;
    }

    if (selectedImages.length === 0) {
      setErrorMessage("최소 1장의 얼굴 이미지를 선택하세요.");
      return;
    }

    setErrorMessage(null);
    setState({ kind: "submitting" });

    try {
      const result = await registerPersonWithImages({
        name: name.trim(),
        files: selectedImages.map((item) => item.file),
      });

      setState({ kind: "success", result });
    } catch (error) {
      setState({
        kind: "error",
        message:
          error instanceof Error ? error.message : "등록 처리 중 오류가 발생했습니다.",
        result: null,
      });
    }
  }

  if (compact) {
    return (
      <div className="stack-gap register-form-compact">
        <div className="mini-pills">
          <span className="mini-pill">
            현재 선택 {selectedImages.length} / 최대 {MAX_FILES}
          </span>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <label className="field" htmlFor="person-name">
            <span className="field-label">사람 이름</span>
            <input
              id="person-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="예: Hong Gil Dong"
            />
            <span className="panel-subtitle">같은 사람의 얼굴 사진만 등록하세요.</span>
          </label>

          <div className="stack-gap">
            <div className="panel-title">얼굴 이미지 업로드</div>

            <ImageDropzone
              disabled={state.kind === "submitting"}
              onFilesSelected={applyFiles}
            />
            <PreviewGrid items={previewItems} onRemove={removeImage} />
          </div>

          {errorMessage ? (
            <div className="message error">
              <strong>입력 확인 필요</strong>
              <p className="panel-subtitle">{errorMessage}</p>
            </div>
          ) : null}

          {state.kind === "error" ? (
            <div className="message error">
              <strong>등록 실패</strong>
              <p className="panel-subtitle">{state.message}</p>
            </div>
          ) : null}

          {state.kind === "success" ? (
            <div className="message success">
              <strong>등록 완료</strong>
              <p className="panel-subtitle">
                {state.result.person.name} 인물 등록이 완료되었습니다.
              </p>
            </div>
          ) : null}

          <div className="button-row">
            <button className="button primary" type="submit" disabled={!canSubmit}>
              {state.kind === "submitting" ? "저장 중..." : "저장"}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="section-grid register-grid">
      <section className="panel-card register-panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">등록 정보</div>
            <div className="panel-subtitle">이름과 얼굴 이미지가 모두 있어야 저장됩니다.</div>
          </div>
          <span className="mini-pill">현재 선택 {selectedImages.length} / 최대 {MAX_FILES}</span>
        </div>

        <div className="panel-body">
          <form className="form-grid" onSubmit={handleSubmit}>
            <label className="field" htmlFor="person-name">
              <span className="field-label">사람 이름</span>
              <input
                id="person-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="예: Hong Gil Dong"
              />
              <span className="panel-subtitle">같은 사람의 얼굴 사진만 등록하세요.</span>
            </label>

            <div className="stack-gap">
              <div className="panel-title">얼굴 이미지 업로드</div>

              <ImageDropzone
                disabled={state.kind === "submitting"}
                onFilesSelected={applyFiles}
              />
              <PreviewGrid items={previewItems} onRemove={removeImage} />
            </div>

            {errorMessage ? (
              <div className="message error">
                <strong>입력 확인 필요</strong>
                <p className="panel-subtitle">{errorMessage}</p>
              </div>
            ) : null}

            {state.kind === "error" ? (
              <div className="message error">
                <strong>등록 실패</strong>
                <p className="panel-subtitle">{state.message}</p>
              </div>
            ) : null}

            <div className="button-row">
              <button className="button primary" type="submit" disabled={!canSubmit}>
                {state.kind === "submitting" ? "저장 중..." : "저장"}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="panel-card register-panel register-panel--result">
        <div className="panel-header">
          <div>
            <div className="panel-title">등록 결과</div>
            <div className="panel-subtitle">저장 결과와 파일별 상태를 확인합니다.</div>
          </div>
        </div>

        <div className="panel-body">
          <RegisterResult
            result={
              state.kind === "success"
                ? state.result
                : state.kind === "error"
                  ? state.result
                  : null
            }
          />
        </div>
      </section>
    </div>
  );
}
