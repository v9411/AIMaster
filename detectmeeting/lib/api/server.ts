import { appPaths } from "@/lib/utils/paths";
import { PythonBridgeFaceEngine } from "@/lib/face/faceEngine";
import { FileStorage } from "@/lib/storage/fileStorage";
import {
  EmbeddingRepository,
  PersonAssemblyHistoryRepository,
  PersonImageRepository,
  PersonRepository,
  RegisterPersonService,
} from "@/features/persons";
import { RecognitionLogRepository, RecognizePersonService } from "@/features/recognize";

export function createServerServices() {
  const personRepository = new PersonRepository(appPaths.personsJson);
  const personImageRepository = new PersonImageRepository(appPaths.personImagesJson);
  const embeddingRepository = new EmbeddingRepository(appPaths.faceEmbeddingsJson);
  const personAssemblyHistoryRepository = new PersonAssemblyHistoryRepository(
    appPaths.personAssemblyHistoriesJson,
  );
  const recognitionLogRepository = new RecognitionLogRepository(appPaths.recognitionLogsJson);
  const fileStorage = new FileStorage();
  const faceEngine = new PythonBridgeFaceEngine();

  return {
    personRepository,
    personImageRepository,
    embeddingRepository,
    personAssemblyHistoryRepository,
    recognitionLogRepository,
    registerPersonService: new RegisterPersonService({
      personRepository,
      personImageRepository,
      embeddingRepository,
      personAssemblyHistoryRepository,
      fileStorage,
      faceEngine,
      personsDirectoryPath: appPaths.personsDir,
    }),
    recognizePersonService: new RecognizePersonService({
      personRepository,
      embeddingRepository,
      recognitionLogRepository,
      fileStorage,
      faceEngine,
      uploadsDirectoryPath: appPaths.uploadsDir,
    }),
  };
}
