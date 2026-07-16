import { createServerServices } from "@/lib/api/server";
import { errorResponse, successResponse } from "@/lib/api/responses";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File)) {
      throw new Error("이미지 파일이 필요합니다.");
    }

    const { recognizePersonService } = createServerServices();
    const result = await recognizePersonService.execute(image);
    return successResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
