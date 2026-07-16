import type { NextRequest } from "next/server";
import { cleanupTestRunData, stopMonitor } from "../../../../server/monitor/meetingMonitor";
import {
  StorageValidationError,
  listMeetings,
  updateMeeting,
} from "../../../../server/storage/jsonStorage";
import { getStates, upsertMeetingState } from "../../../../server/storage/stateStore";
import { errorResponse, successResponse } from "../../../../server/utils/api";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as { meetingId?: string };
    const meetingId = typeof body.meetingId === "string" ? body.meetingId.trim() : "";

    if (!meetingId) {
      throw new StorageValidationError("meetingId must not be empty.", 400, "INVALID_INPUT");
    }

    const stopped = await stopMonitor(meetingId);
    const meetings = await listMeetings();
    const meeting = meetings.find((item) => item.id === meetingId);

    if (!stopped && !meeting) {
      throw new StorageValidationError(
        "Monitor is not running for this meeting.",
        404,
        "MONITOR_NOT_FOUND",
      );
    }

    if (meeting) {
      await updateMeeting({
        id: meeting.id,
        status: "stopped",
      });

      const states = await getStates();
      const state = states[meeting.id];

      if (state) {
        await upsertMeetingState({
          ...state,
          status: "stopped",
          updatedAt: new Date().toISOString(),
        });
      }

      if (!stopped && meeting.mode === "test") {
        await cleanupTestRunData(meeting);
      }
    }

    return successResponse({
      item: {
        meetingId,
        stopRequested: stopped,
        status: "stopped",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
