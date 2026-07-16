"use client";

interface RecognitionUploadProps {
  file: File | null;
  disabled?: boolean;
  onFileChange: (file: File | null) => void;
}

export function RecognitionUpload({
  file,
  disabled = false,
  onFileChange,
}: RecognitionUploadProps) {
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="recognize-image">단일 이미지 업로드</label>
        <input
          id="recognize-image"
          className="file-input"
          type="file"
          accept="image/*"
          disabled={disabled}
          onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
        />
        <p className="helper-text">
          분석 이미지는 실제로 `/api/recognize`로 전송되며 서버에서
          `storage/uploads/`에 저장됩니다.
        </p>
      </div>

      {file ? (
        <div className="recognition-file-meta">
          <span>{file.name}</span>
          <span>{Math.max(file.size / 1024, 1).toFixed(1)} KB</span>
        </div>
      ) : null}
    </div>
  );
}
