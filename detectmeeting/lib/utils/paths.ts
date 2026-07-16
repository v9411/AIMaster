import path from "node:path";

const rootDir = process.cwd();

export const appPaths = {
  rootDir,
  dataDir: path.join(rootDir, "data"),
  storageDir: path.join(rootDir, "storage"),
  monitorLogsJson: path.join(rootDir, "data", "assembly-monitor-logs.json"),
  monitorCapturesDir: path.join(rootDir, "storage", "monitor-captures"),
  personsDir: path.join(rootDir, "storage", "persons"),
  uploadsDir: path.join(rootDir, "storage", "uploads"),
  personsJson: path.join(rootDir, "data", "persons.json"),
  personImagesJson: path.join(rootDir, "data", "person-images.json"),
  faceEmbeddingsJson: path.join(rootDir, "data", "face-embeddings.json"),
  personAssemblyHistoriesJson: path.join(rootDir, "data", "person-assembly-histories.json"),
  recognitionLogsJson: path.join(rootDir, "data", "recognition-logs.json"),
};
