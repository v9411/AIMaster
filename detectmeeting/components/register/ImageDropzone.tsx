"use client";

import { useRef } from "react";

interface ImageDropzoneProps {
  disabled?: boolean;
  onFilesSelected: (files: File[]) => void;
}

export function ImageDropzone({
  disabled = false,
  onFilesSelected,
}: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  function normalizeFiles(fileList: FileList | null): File[] {
    return Array.from(fileList ?? []);
  }

  function handleBrowseClick() {
    inputRef.current?.click();
  }

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    onFilesSelected(normalizeFiles(event.target.files));
    event.target.value = "";
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (disabled) {
      return;
    }

    onFilesSelected(normalizeFiles(event.dataTransfer.files));
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
  }

  return (
    <div
      className={`register-dropzone${disabled ? " register-dropzone--disabled" : ""}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      role="button"
      tabIndex={0}
      onClick={handleBrowseClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleBrowseClick();
        }
      }}
    >
      <input
        ref={inputRef}
        hidden
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        multiple
        onChange={handleChange}
        disabled={disabled}
      />

      <div className="register-dropzone__content">
        <strong>이미지를 여기로 끌어오거나 클릭해서 선택하세요</strong>
        <p className="panel-subtitle">
          JPG, JPEG, PNG만 허용됩니다. 같은 사람의 얼굴 사진을 최대 10장까지
          등록할 수 있습니다.
        </p>
      </div>
    </div>
  );
}
