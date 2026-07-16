import type { NextRequest } from "next/server";
import { listReports, StorageValidationError } from "../../../server/storage/jsonStorage";
import { deleteMeetingLog } from "../../../server/storage/logStore";
import { deleteReport } from "../../../server/storage/reportStore";
import {
  deleteMonitorCaptures,
  deleteMonitorLogsByReportId,
} from "../../../server/storage/monitorLogStore";
import { errorResponse, successResponse } from "../../../server/utils/api";

export async function GET(): Promise<Response> {
  try {
    const reports = await listReports();
    return successResponse({ items: reports });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest): Promise<Response> {
  try {
    const searchParams = request.nextUrl.searchParams;
    const reportId = searchParams.get("id")?.trim() ?? "";
    const meetingId = searchParams.get("meetingId")?.trim() ?? "";
    const target = searchParams.get("target")?.trim() ?? "report";

    if (target !== "report" && target !== "log" && target !== "both") {
      throw new StorageValidationError(
        "target must be one of: report, log, both.",
        400,
        "INVALID_INPUT",
      );
    }

    if ((target === "report" || target === "both") && !reportId) {
      throw new StorageValidationError("id must not be empty.", 400, "INVALID_INPUT");
    }

    if ((target === "log" || target === "both") && !meetingId) {
      throw new StorageValidationError("meetingId must not be empty.", 400, "INVALID_INPUT");
    }

    let reportDeleted = false;
    let logDeleted = false;
    let monitorLogDeletedCount = 0;
    let monitorCaptureDeletedCount = 0;

    if (target === "report" || target === "both") {
      reportDeleted = await deleteReport(reportId);

      if (!reportDeleted) {
        throw new StorageValidationError("Report not found.", 404, "REPORT_NOT_FOUND");
      }

      const deletedMonitorLogs = await deleteMonitorLogsByReportId(reportId);
      monitorLogDeletedCount = deletedMonitorLogs.length;
      for (const monitorLog of deletedMonitorLogs) {
        const capturePaths = Array.from(
          new Set([
            monitorLog.capturePath,
            ...(monitorLog.captureAttempts?.map((attempt) => attempt.capturePath) ?? []),
          ]),
        );
        monitorCaptureDeletedCount += await deleteMonitorCaptures(capturePaths);
      }
    }

    if (target === "log" || target === "both") {
      logDeleted = await deleteMeetingLog(meetingId);

      if (!logDeleted) {
        throw new StorageValidationError("Meeting log not found.", 404, "LOG_NOT_FOUND");
      }
    }

    return successResponse({
      item: {
        reportId: reportId || null,
        meetingId: meetingId || null,
        target,
        reportDeleted,
        logDeleted,
        monitorLogDeletedCount,
        monitorCaptureDeletedCount,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
