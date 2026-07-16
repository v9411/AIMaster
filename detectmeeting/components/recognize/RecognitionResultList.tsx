import type { RecognizedFace } from "@/lib/types/face";
import { RecognitionResultCard } from "@/components/recognize/RecognitionResultCard";

interface RecognitionResultListProps {
  faces: RecognizedFace[];
}

export function RecognitionResultList({ faces }: RecognitionResultListProps) {
  return (
    <div className="stack">
      <div>
        <h2>얼굴별 판별 결과</h2>
        <p className="helper-text">
          검출된 모든 얼굴에 대해 predicted name, similarity, decision, bbox를
          표시합니다.
        </p>
      </div>

      <div className="result-grid">
        {faces.map((face, index) => (
          <RecognitionResultCard key={face.faceId} face={face} index={index} />
        ))}
      </div>
    </div>
  );
}
