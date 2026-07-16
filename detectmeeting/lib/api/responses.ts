import { NextResponse } from "next/server";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "알 수 없는 오류가 발생했습니다.";
}

export function successResponse<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ success: true, data }, init);
}

export function errorResponse(error: unknown, status = 400) {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "REQUEST_FAILED",
        message: getErrorMessage(error),
      },
    },
    { status },
  );
}
