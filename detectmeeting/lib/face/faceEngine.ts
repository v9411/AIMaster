import type { EnrollmentFace, FaceBox, FaceEngine, RecognitionFace } from "@/lib/types/face";
import { runPythonFaceCli } from "@/lib/face/pythonBridge";

function fromBbox(bbox: [number, number, number, number]): FaceBox {
  const [x1, y1, x2, y2] = bbox;
  return {
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
  };
}

export class PythonBridgeFaceEngine implements FaceEngine {
  async extractForEnrollment(input: { imagePath: string }): Promise<EnrollmentFace> {
    const result = await runPythonFaceCli({
      mode: "enroll",
      imagePath: input.imagePath,
    });

    if (!result.ok || !result.face) {
      throw new Error("등록용 얼굴 분석 결과가 비어 있습니다.");
    }

    return {
      embedding: result.face.embedding,
      faceBox: fromBbox(result.face.bbox),
      modelName: "opencv_sface",
    };
  }

  async recognizeFaces(input: { imagePath: string }): Promise<RecognitionFace[]> {
    const result = await runPythonFaceCli({
      mode: "recognize",
      imagePath: input.imagePath,
    });

    if (!result.ok) {
      throw new Error("판별용 얼굴 분석 결과가 비어 있습니다.");
    }

    return (result.faces ?? []).map((face) => ({
      embedding: face.embedding,
      faceBox: fromBbox(face.bbox),
      modelName: "opencv_sface",
    }));
  }
}
