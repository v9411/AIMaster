import path from "node:path";
import { createId } from "@/lib/storage/id";
import { FileStorage } from "@/lib/storage/fileStorage";
import { cosineSimilarity } from "@/lib/utils/cosineSimilarity";
import type { EmbeddingRepository, PersonRepository } from "@/features/persons";
import type {
  DecisionType,
  FaceEngine,
  RecognizeResult,
  RecognizedFace,
  RecognitionLog,
} from "./types";
import { RecognitionLogRepository } from "./repository";

interface RecognizePersonServiceDependencies {
  personRepository: PersonRepository;
  embeddingRepository: EmbeddingRepository;
  recognitionLogRepository: RecognitionLogRepository;
  fileStorage: FileStorage;
  faceEngine: FaceEngine;
  uploadsDirectoryPath: string;
}

function toDecisionType(similarity: number): DecisionType {
  if (similarity >= 0.75) {
    return "match";
  }

  if (similarity >= 0.6) {
    return "uncertain";
  }

  return "unknown";
}

export class RecognizePersonService {
  constructor(private readonly dependencies: RecognizePersonServiceDependencies) {}

  async execute(
    file: File,
    options?: { persistLog?: boolean; cleanupUpload?: boolean },
  ): Promise<RecognizeResult> {
    if (!file) {
      throw new Error("판별할 이미지를 업로드하세요.");
    }

    const persistLog = options?.persistLog ?? true;
    const cleanupUpload = options?.cleanupUpload ?? false;
    const logId = createId("recognition_log");

    const extension = path.extname(file.name) || ".bin";
    const uploadFileName = `${createId("upload")}${extension}`;
    const uploadPath = await this.dependencies.fileStorage.saveFile({
      directoryPath: this.dependencies.uploadsDirectoryPath,
      fileName: uploadFileName,
      file,
    });

    try {
      const detectedFaces = await this.dependencies.faceEngine.recognizeFaces({
        imagePath: uploadPath,
      });

      const persons = await this.dependencies.personRepository.list();
      const embeddings = await this.dependencies.embeddingRepository.list();

      const recognizedFaces: RecognizedFace[] = detectedFaces.map((face) => {
        let bestSimilarity = -1;
        let bestPersonId: string | null = null;

        for (const embedding of embeddings) {
          const similarity = cosineSimilarity(face.embedding, embedding.vector);
          if (similarity > bestSimilarity) {
            bestSimilarity = similarity;
            bestPersonId = embedding.personId;
          }
        }

        const matchedPerson = persons.find((person) => person.personId === bestPersonId) ?? null;
        const finalSimilarity = bestSimilarity < 0 ? 0 : bestSimilarity;
        const decision = toDecisionType(finalSimilarity);

        return {
          faceId: createId("recognized_face"),
          predictedPersonId: decision === "unknown" ? null : matchedPerson?.personId ?? null,
          predictedName: decision === "unknown" ? null : matchedPerson?.name ?? null,
          similarity: finalSimilarity,
          decision,
          faceBox: face.faceBox,
        };
      });

      if (persistLog) {
        const log: RecognitionLog = {
          logId,
          uploadFileName,
          uploadPath,
          recognizedFaces,
          createdAt: new Date().toISOString(),
        };

        await this.dependencies.recognitionLogRepository.create(log);
      }

      return {
        logId,
        uploadFileName,
        uploadPath,
        recognizedFaces,
      };
    } finally {
      if (cleanupUpload) {
        await this.dependencies.fileStorage.deleteFile(uploadPath);
      }
    }
  }
}
