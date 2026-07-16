export type DecisionType = "match" | "uncertain" | "unknown";

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Person {
  personId: string;
  name: string;
  specialNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonImage {
  imageId: string;
  personId: string;
  originalFileName: string;
  storedFileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface FaceEmbedding {
  embeddingId: string;
  personId: string;
  imageId: string;
  vector: number[];
  modelName: string;
  faceBox: FaceBox;
  createdAt: string;
}

export interface RecognizedFace {
  faceId: string;
  predictedPersonId: string | null;
  predictedName: string | null;
  similarity: number;
  decision: DecisionType;
  faceBox: FaceBox;
}

export interface RecognitionLog {
  logId: string;
  uploadFileName: string;
  uploadPath: string;
  recognizedFaces: RecognizedFace[];
  createdAt: string;
}

export interface RegisterPersonRequest {
  personId: string;
  files: File[];
  assemblyHistory?: import("./assembly").AssemblyMemberHistoryResponse | null;
}

export interface RegisterPersonResult {
  person: Person;
  savedImages: PersonImage[];
  savedEmbeddings: FaceEmbedding[];
  failedFiles: Array<{
    fileName: string;
    reason: string;
  }>;
}

export interface RecognizeResult {
  logId: string;
  uploadFileName: string;
  uploadPath: string;
  recognizedFaces: RecognizedFace[];
}

export interface EnrollmentFace {
  embedding: number[];
  faceBox: FaceBox;
  modelName: string;
}

export interface RecognitionFace {
  embedding: number[];
  faceBox: FaceBox;
  modelName: string;
}

export interface FaceEngine {
  extractForEnrollment(input: { imagePath: string }): Promise<EnrollmentFace>;
  recognizeFaces(input: { imagePath: string }): Promise<RecognitionFace[]>;
}
