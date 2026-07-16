import type { NextRequest } from "next/server";
import {
  createMeeting,
  deleteMeeting,
  listMeetings,
  updateMeeting,
} from "../../../server/storage/jsonStorage";
import { errorResponse, successResponse } from "../../../server/utils/api";

export async function GET(): Promise<Response> {
  try {
    const meetings = await listMeetings();
    return successResponse({ items: meetings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = await request.json();
    const meeting = await createMeeting(body);
    return successResponse({ item: meeting }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest): Promise<Response> {
  try {
    const body = await request.json();
    const meeting = await updateMeeting(body);
    return successResponse({ item: meeting });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest): Promise<Response> {
  try {
    const id = request.nextUrl.searchParams.get("id");
    await deleteMeeting(id ?? "");
    return successResponse({ id });
  } catch (error) {
    return errorResponse(error);
  }
}
