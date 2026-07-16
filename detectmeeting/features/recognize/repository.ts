import { readJsonArray, writeJsonArrayAtomic } from "@/lib/storage/jsonFile";
import type { RecognitionLog } from "./types";

export class RecognitionLogRepository {
  constructor(private readonly filePath: string) {}

  list(): Promise<RecognitionLog[]> {
    return readJsonArray<RecognitionLog>(this.filePath);
  }

  async create(log: RecognitionLog): Promise<RecognitionLog> {
    const logs = await this.list();
    logs.push(log);
    await writeJsonArrayAtomic(this.filePath, logs);
    return log;
  }
}
