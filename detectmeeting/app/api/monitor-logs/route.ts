import { errorResponse, successResponse } from "@/lib/api/responses";
import type {
  ClearMonitorLogsResponse,
  MonitorLogEntry,
  MonitorLogsResponse,
} from "@/lib/types/api";
import { clearMonitorCaptures, clearMonitorLogs, listMonitorLogs } from "../../../server/storage/monitorLogStore";

export const runtime = "nodejs";

export async function GET() {
  try {
    const logs = await listMonitorLogs();

    const sorted = [...logs].sort((left, right) =>
      right.triggeredAt.localeCompare(left.triggeredAt),
    );

    const payload: MonitorLogsResponse = {
      logs: sorted,
    };

    return successResponse(payload);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    const deletedLogCount = await clearMonitorLogs();
    const deletedCaptureCount = await clearMonitorCaptures();

    const payload: ClearMonitorLogsResponse = {
      deletedLogCount,
      deletedCaptureCount,
    };

    return successResponse(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
