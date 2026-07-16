import { errorResponse, successResponse } from "@/lib/api/responses";
import type { DeleteMonitorLogResponse } from "@/lib/types/api";
import {
  deleteMonitorCaptures,
  deleteMonitorLog,
} from "../../../../server/storage/monitorLogStore";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const deletedLog = await deleteMonitorLog(id);

    if (!deletedLog) {
      return errorResponse(new Error("모니터 로그를 찾을 수 없습니다."), 404);
    }

    const capturePaths = Array.from(
      new Set([
        deletedLog.capturePath,
        ...(deletedLog.captureAttempts?.map((attempt) => attempt.capturePath) ?? []),
      ]),
    );
    const deletedCaptureCount = await deleteMonitorCaptures(capturePaths);

    const payload: DeleteMonitorLogResponse = {
      deletedLog,
      deletedCapture: deletedCaptureCount > 0,
    };

    return successResponse(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
