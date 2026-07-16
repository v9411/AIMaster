import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

interface PythonBridgeSuccessPayload {
  ok: true;
  faceCount: number;
  face?: {
    bbox: [number, number, number, number];
    embedding: number[];
  };
  faces?: Array<{
    bbox: [number, number, number, number];
    embedding: number[];
  }>;
}

interface PythonBridgeFailurePayload {
  ok: false;
  faceCount?: number;
  error: string;
}

export type PythonBridgePayload =
  | PythonBridgeSuccessPayload
  | PythonBridgeFailurePayload;

async function ensureScriptExists(scriptPath: string): Promise<void> {
  try {
    await fs.access(scriptPath);
  } catch {
    throw new Error(`Python 얼굴 엔진 스크립트를 찾을 수 없습니다: ${scriptPath}`);
  }
}

function getScriptPath(): string {
  return (
    process.env.FACE_ENGINE_SCRIPT_PATH ||
    path.join(process.cwd(), "python", "main.py")
  );
}

function getPythonBin(): string {
  return process.env.FACE_ENGINE_PYTHON_BIN || "python";
}

export async function runPythonFaceCli(input: {
  mode: "enroll" | "recognize";
  imagePath: string;
}): Promise<PythonBridgePayload> {
  const scriptPath = getScriptPath();
  await ensureScriptExists(scriptPath);

  return new Promise<PythonBridgePayload>((resolve, reject) => {
    const child = spawn(getPythonBin(), [scriptPath, input.mode, "--image", input.imagePath], {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      reject(new Error(`Python 프로세스 실행에 실패했습니다: ${error.message}`));
    });

    child.on("close", (code) => {
      if (!stdout.trim()) {
        reject(
          new Error(
            `Python 얼굴 엔진이 JSON을 반환하지 않았습니다. ${stderr.trim() || `exit code ${code}`}`,
          ),
        );
        return;
      }

      let parsed: PythonBridgePayload | null = null;

      try {
        parsed = JSON.parse(stdout) as PythonBridgePayload;
      } catch (error) {
        reject(
          new Error(
            error instanceof Error
              ? `Python stdout JSON 파싱에 실패했습니다: ${error.message}`
              : "Python stdout JSON 파싱에 실패했습니다.",
          ),
        );
        return;
      }

      if (code !== 0 || !parsed.ok) {
        reject(
          new Error(
            parsed.ok
              ? `Python 얼굴 엔진이 실패했습니다: ${stderr.trim() || `exit code ${code}`}`
              : parsed.error || stderr.trim() || "Python 얼굴 엔진이 실패했습니다.",
          ),
        );
        return;
      }

      resolve(parsed);
    });
  });
}
