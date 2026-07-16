import type { RecognizedFace } from "@/lib/types/face";

interface RecognitionResultCardProps {
  face: RecognizedFace;
  index: number;
}

function decisionText(decision: RecognizedFace["decision"]) {
  switch (decision) {
    case "match":
      return "일치";
    case "uncertain":
      return "불확실";
    case "unknown":
      return "미등록 가능";
    default:
      return decision;
  }
}

function bboxText(face: RecognizedFace) {
  const { x, y, width, height } = face.faceBox;
  return `x: ${x}, y: ${y}, w: ${width}, h: ${height}`;
}

export function RecognitionResultCard({
  face,
  index,
}: RecognitionResultCardProps) {
  return (
    <article className="result-card recognition-result-card">
      <div className="recognition-result-card__header">
        <strong>얼굴 {index + 1}</strong>
        <span className={`decision-badge decision-badge--${face.decision}`}>
          {decisionText(face.decision)}
        </span>
      </div>

      <dl className="recognition-result-card__grid">
        <div>
          <dt>예측 이름</dt>
          <dd>{face.predictedName ?? "미등록 또는 판별 불가"}</dd>
        </div>
        <div>
          <dt>similarity</dt>
          <dd>{face.similarity.toFixed(4)}</dd>
        </div>
        <div>
          <dt>decision</dt>
          <dd>{decisionText(face.decision)}</dd>
        </div>
        <div>
          <dt>bbox</dt>
          <dd>{bboxText(face)}</dd>
        </div>
      </dl>
    </article>
  );
}
