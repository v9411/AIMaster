import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api/responses";
import { appPaths } from "@/lib/utils/paths";

export const runtime = "nodejs";

function getContentType(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) {
    return "image/png";
  }
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "image/jpeg";
  }
  return "application/octet-stream";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileName: string }> },
) {
  try {
    const { fileName } = await context.params;
    const normalized = path.basename(fileName);
    const targetPath = path.join(appPaths.storageDir, "monitor-captures", normalized);
    const file = await fs.readFile(targetPath);

    return new NextResponse(file, {
      headers: {
        "Content-Type": getContentType(normalized),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return errorResponse(new Error("캡처 이미지를 찾을 수 없습니다."), 404);
  }
}
