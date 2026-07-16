import { createServerServices } from "@/lib/api/server";
import { errorResponse, successResponse } from "@/lib/api/responses";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { personRepository } = createServerServices();
    const persons = await personRepository.list();
    return successResponse({ persons });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { name?: string; specialNote?: string };
    const { registerPersonService } = createServerServices();
    const person = await registerPersonService.createPerson({
      name: body.name ?? "",
      specialNote: body.specialNote,
    });

    return successResponse({ person }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const personId = url.searchParams.get("personId") ?? "";
    const { registerPersonService } = createServerServices();
    const result = await registerPersonService.deletePerson(personId);

    return successResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
