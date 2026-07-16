import type { RegisterPersonResponse } from "@/lib/types/api";

interface RegisterResultProps {
  result: RegisterPersonResponse | null;
}

export function RegisterResult({ result }: RegisterResultProps) {
  if (!result) {
    return (
      <div className="message">
        <p className="panel-subtitle">
          저장 후 성공 건수, 실패 건수, 파일별 상태가 여기에 표시됩니다.
        </p>
      </div>
    );
  }

  const successCount = result.savedImages.length;
  const failureCount = result.failedFiles.length;
  const fileStatuses = [
    ...result.savedImages.map((image) => ({
      key: image.imageId,
      fileName: image.originalFileName,
      status: "성공",
      detail: `저장 완료 · ${image.storedFileName}`,
    })),
    ...result.failedFiles.map((file) => ({
      key: `${file.fileName}-${file.reason}`,
      fileName: file.fileName,
      status: "실패",
      detail: file.reason,
    })),
  ];

  return (
    <div className="register-result-stack">
      <div className="message success">
        <strong>등록 완료</strong>
        <p className="panel-subtitle">
          성공 {successCount}건 / 실패 {failureCount}건 / personId:{" "}
          {result.person.personId}
        </p>
      </div>

      <div className="register-result-metrics">
        <div className="register-result-metric">
          <span className="register-result-metric__label">저장 이미지</span>
          <strong className="register-result-metric__value">{successCount}</strong>
        </div>
        <div className="register-result-metric">
          <span className="register-result-metric__label">저장 임베딩</span>
          <strong className="register-result-metric__value">
            {result.savedEmbeddings.length}
          </strong>
        </div>
        <div className="register-result-metric">
          <span className="register-result-metric__label">실패 파일</span>
          <strong className="register-result-metric__value">{failureCount}</strong>
        </div>
      </div>

      <div className="register-result-list">
        {fileStatuses.map((item) => (
          <article key={item.key} className="register-file-status">
            <div>
              <strong>{item.fileName}</strong>
              <p className="panel-subtitle">{item.detail}</p>
            </div>
            <span
              className={`register-file-status__badge${
                item.status === "성공"
                  ? " register-file-status__badge--success"
                  : " register-file-status__badge--error"
              }`}
            >
              {item.status}
            </span>
          </article>
        ))}
      </div>
    </div>
  );
}
