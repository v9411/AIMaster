import path from "node:path";
import { createId } from "@/lib/storage/id";
import { FileStorage } from "@/lib/storage/fileStorage";
import type {
  PersonAssemblyHistoryRecord,
  AssemblyMemberHistoryResponse,
  StoredAssemblyMemberHistoryItem,
} from "@/lib/types/assembly";
import type {
  FaceEngine,
  FaceEmbedding,
  Person,
  PersonImage,
  RegisterPersonRequest,
  RegisterPersonResult,
} from "./types";
import {
  EmbeddingRepository,
  PersonAssemblyHistoryRepository,
  PersonImageRepository,
  PersonRepository,
} from "./repository";

interface RegisterPersonServiceDependencies {
  personRepository: PersonRepository;
  personImageRepository: PersonImageRepository;
  embeddingRepository: EmbeddingRepository;
  personAssemblyHistoryRepository: PersonAssemblyHistoryRepository;
  fileStorage: FileStorage;
  faceEngine: FaceEngine;
  personsDirectoryPath: string;
}

export class RegisterPersonService {
  constructor(private readonly dependencies: RegisterPersonServiceDependencies) {}

  async createPerson(input: { name: string; specialNote?: string }): Promise<Person> {
    const trimmedName = input.name.trim();
    const trimmedSpecialNote = input.specialNote?.trim();
    if (!trimmedName) {
      throw new Error("사람 이름을 입력하세요.");
    }

    const person: Person = {
      personId: createId("person"),
      name: trimmedName,
      ...(trimmedSpecialNote ? { specialNote: trimmedSpecialNote } : {}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return this.dependencies.personRepository.create(person);
  }

  async uploadPersonImages(request: RegisterPersonRequest): Promise<RegisterPersonResult> {
    const person = await this.dependencies.personRepository.findById(request.personId);
    if (!person) {
      throw new Error("등록할 인물을 먼저 생성하세요.");
    }

    if (request.files.length === 0) {
      throw new Error("최소 1장의 얼굴 이미지를 업로드하세요.");
    }

    if (request.files.length > 10) {
      throw new Error("얼굴 이미지는 최대 10장까지 업로드할 수 있습니다.");
    }

    const savedImages: PersonImage[] = [];
    const savedEmbeddings: FaceEmbedding[] = [];
    const failedFiles: RegisterPersonResult["failedFiles"] = [];

    for (const file of request.files) {
      let filePath: string | null = null;

      try {
        const imageId = createId("image");
        const extension = path.extname(file.name) || ".bin";
        const storedFileName = `${imageId}${extension}`;
        filePath = await this.dependencies.fileStorage.saveFile({
          directoryPath: path.join(this.dependencies.personsDirectoryPath, person.personId),
          fileName: storedFileName,
          file,
        });

        const image: PersonImage = {
          imageId,
          personId: person.personId,
          originalFileName: file.name,
          storedFileName,
          filePath,
          mimeType: file.type || "application/octet-stream",
          fileSize: file.size,
          createdAt: new Date().toISOString(),
        };

        const enrollment = await this.dependencies.faceEngine.extractForEnrollment({
          imagePath: filePath,
        });

        const embedding: FaceEmbedding = {
          embeddingId: createId("embedding"),
          personId: person.personId,
          imageId,
          vector: enrollment.embedding,
          modelName: enrollment.modelName,
          faceBox: enrollment.faceBox,
          createdAt: new Date().toISOString(),
        };

        savedImages.push(image);
        savedEmbeddings.push(embedding);
      } catch (error) {
        if (filePath) {
          await this.dependencies.fileStorage.deleteFile(filePath);
        }

        failedFiles.push({
          fileName: file.name,
          reason:
            error instanceof Error ? error.message : "이미지 처리 중 오류가 발생했습니다.",
        });
      }
    }

    if (savedImages.length > 0) {
      await this.dependencies.personImageRepository.createMany(savedImages);
      await this.dependencies.embeddingRepository.createMany(savedEmbeddings);

      if (request.assemblyHistory) {
        await this.saveAssemblyHistory(person.personId, request.assemblyHistory);
      }
    }

    return {
      person,
      savedImages,
      savedEmbeddings,
      failedFiles,
    };
  }

  async deletePerson(personId: string): Promise<{ personId: string }> {
    const trimmedPersonId = personId.trim();
    if (!trimmedPersonId) {
      throw new Error("personId가 필요합니다.");
    }

    const removedPerson = await this.dependencies.personRepository.deleteById(trimmedPersonId);
    if (!removedPerson) {
      throw new Error("삭제할 인물을 찾을 수 없습니다.");
    }

    const removedImages = await this.dependencies.personImageRepository.deleteByPersonId(
      trimmedPersonId,
    );
    await this.dependencies.embeddingRepository.deleteByPersonId(trimmedPersonId);

    for (const image of removedImages) {
      await this.dependencies.fileStorage.deleteFile(image.filePath);
    }

    await this.dependencies.fileStorage.deleteDirectory(
      path.join(this.dependencies.personsDirectoryPath, trimmedPersonId),
    );
    await this.dependencies.personAssemblyHistoryRepository.deleteByPersonId(trimmedPersonId);

    return {
      personId: removedPerson.personId,
    };
  }

  private async saveAssemblyHistory(
    personId: string,
    assemblyHistory: AssemblyMemberHistoryResponse,
  ): Promise<PersonAssemblyHistoryRecord> {
    const now = new Date().toISOString();
    const items: StoredAssemblyMemberHistoryItem[] = assemblyHistory.items.map(
      ({ photoUrl: _photoUrl, ...item }) => item,
    );

    return this.dependencies.personAssemblyHistoryRepository.upsert({
      personId,
      query: assemblyHistory.query,
      total: assemblyHistory.total,
      items,
      createdAt: now,
      updatedAt: now,
    });
  }
}
