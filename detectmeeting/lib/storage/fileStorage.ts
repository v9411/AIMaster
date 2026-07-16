import { promises as fs } from "node:fs";
import path from "node:path";

export class FileStorage {
  async saveFile(input: {
    directoryPath: string;
    fileName: string;
    file: File;
  }): Promise<string> {
    await fs.mkdir(input.directoryPath, { recursive: true });

    const targetPath = path.join(input.directoryPath, input.fileName);
    const buffer = Buffer.from(await input.file.arrayBuffer());
    await fs.writeFile(targetPath, buffer);

    return targetPath;
  }

  async deleteFile(filePath: string): Promise<void> {
    await fs.rm(filePath, { force: true });
  }

  async deleteDirectory(directoryPath: string): Promise<void> {
    await fs.rm(directoryPath, { recursive: true, force: true });
  }
}
