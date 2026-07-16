import type { NextRequest } from "next/server";
import {
  getMonitorRegistry,
  cleanupTestRunData,
  startMonitor,
  stopMonitor,
} from "../../../server/monitor/meetingMonitor";
import {
  StorageValidationError,
  listMeetings,
  updateMeeting,
} from "../../../server/storage/jsonStorage";
import { getStates, upsertMeetingState } from "../../../server/storage/stateStore";
import { successResponse } from "../../../server/utils/api";
import { errorResponse } from "../../../server/utils/api";

export async function GET(): Promise<Response> {
  const items = Array.from(getMonitorRegistry().values()).map((entry) => ({
    meetingId: entry.meetingId,
    mode: entry.mode,
    startedAt: entry.startedAt,
    stopRequested: entry.stopRequested,
  }));

  return successResponse({ items });
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as {
      meetingId?: string;
      action?: "start" | "stop";
    };
    const meetingId = typeof body.meetingId === "string" ? body.meetingId.trim() : "";
    const action = body.action;

    if (!meetingId) {
      throw new StorageValidationError("meetingId must not be empty.", 400, "INVALID_INPUT");
    }

    if (action !== "start" && action !== "stop") {
      throw new StorageValidationError(
        "action must be either 'start' or 'stop'.",
        400,
        "INVALID_INPUT",
      );
    }

    if (action === "start") {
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
    }

    const stopped = await stopMonitor(meetingId);
    const meetings = await listMeetings();
    const meeting = meetings.find((item) => item.id === meetingId);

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

    if (!stopped && !meeting) {
      throw new StorageValidationError(
        "Monitor is not running for this meeting.",
        404,
        "MONITOR_NOT_FOUND",
      );
    }

    return successResponse({
      item: {
        meetingId,
        stopRequested: stopped,
        status: "stopped",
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
