import { RecognizeForm } from "@/components/recognize/recognize-form";

export default function RecognizePage() {
  return (
    <div className="stack">
      <header className="page-header">
        <h1>인물 판별</h1>
        <p>
          단일 이미지를 업로드하고 얼굴별 판별 결과를 조회합니다. bounding box
          확장 구조를 유지합니다.
        </p>
      </header>
      <RecognizeForm />
    </div>
  );
}
