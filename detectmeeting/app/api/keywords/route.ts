import type { NextRequest } from "next/server";
import {
  createKeyword,
  deleteKeyword,
  listKeywords,
  updateKeyword,
} from "../../../server/storage/jsonStorage";
import { errorResponse, successResponse } from "../../../server/utils/api";

export async function GET(): Promise<Response> {
  try {
    const keywords = await listKeywords();
    return successResponse({ items: keywords });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = await request.json();
    const keyword = await createKeyword(body);
    return successResponse({ item: keyword }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest): Promise<Response> {
  try {
    const body = await request.json();
    const keyword = await updateKeyword(body);
    return successResponse({ item: keyword });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest): Promise<Response> {
  try {
    const id = request.nextUrl.searchParams.get("id");
    await deleteKeyword(id ?? "");
    return successResponse({ id });
  } catch (error) {
    return errorResponse(error);
  }
}
