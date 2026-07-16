import { createServerServices } from "@/lib/api/server";
import { errorResponse, successResponse } from "@/lib/api/responses";
import type { AssemblyMemberHistoryResponse } from "@/lib/types/assembly";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const personId = formData.get("personId");
    const imageEntries = formData.getAll("images");
    const assemblyHistoryValue = formData.get("assemblyHistory");

    if (typeof personId !== "string" || !personId.trim()) {
      throw new Error("personId가 필요합니다.");
    }

    const files = imageEntries.filter((entry): entry is File => entry instanceof File);
    const assemblyHistory =
      typeof assemblyHistoryValue === "string" && assemblyHistoryValue.trim()
        ? (JSON.parse(assemblyHistoryValue) as AssemblyMemberHistoryResponse)
        : null;
    const { registerPersonService } = createServerServices();
    const result = await registerPersonService.uploadPersonImages({
      personId,
      files,
      assemblyHistory,
    });

    return successResponse(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
