import type { NextRequest } from "next/server";
import { startMonitor } from "../../../../server/monitor/meetingMonitor";
import {
  StorageValidationError,
  listMeetings,
} from "../../../../server/storage/jsonStorage";
import { errorResponse, successResponse } from "../../../../server/utils/api";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as { meetingId?: string };
    const meetingId = typeof body.meetingId === "string" ? body.meetingId.trim() : "";

    if (!meetingId) {
      throw new StorageValidationError("meetingId must not be empty.", 400, "INVALID_INPUT");
    }

    const meetings = await listMeetings();
    const meeting = meetings.find((item) => item.id === meetingId);

    if (!meeting) {
      throw new StorageValidationError("Meeting not found.", 404, "MEETING_NOT_FOUND");
    }

    await startMonitor(meeting);

    return successResponse({
      item: {
        meetingId: meeting.id,
        mode: meeting.mode,
        status: "running",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("already running")) {
      return errorResponse(
        new StorageValidationError(error.message, 409, "MONITOR_ALREADY_RUNNING"),
      );
    }

    return errorResponse(error);
  }
}
