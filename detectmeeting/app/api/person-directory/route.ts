import { createServerServices } from "@/lib/api/server";
import { errorResponse, successResponse } from "@/lib/api/responses";
import type { PersonDirectoryEntry, PersonDirectoryResponse } from "@/lib/types/api";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { personRepository, personImageRepository, personAssemblyHistoryRepository } =
      createServerServices();
    const [persons, images, histories] = await Promise.all([
      personRepository.list(),
      personImageRepository.list(),
      personAssemblyHistoryRepository.list(),
    ]);

    const imageMap = new Map<string, PersonDirectoryEntry["representativeImage"]>();
    const historyMap = new Map<string, PersonDirectoryEntry["assemblyHistory"]>();

    for (const image of images) {
      if (!imageMap.has(image.personId)) {
        imageMap.set(image.personId, image);
      }
    }

    for (const history of histories) {
      historyMap.set(history.personId, history);
    }

    const entries: PersonDirectoryEntry[] = persons
      .slice()
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((person) => ({
        person,
        representativeImage: imageMap.get(person.personId) ?? null,
        assemblyHistory: historyMap.get(person.personId) ?? null,
      }));

    const payload: PersonDirectoryResponse = { entries };
    return successResponse(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
