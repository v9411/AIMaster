import { MonitorLogDashboard } from "@/components/monitor/MonitorLogDashboard";
import { GearIcon } from "@/components/shared/icons";
import { createServerServices } from "@/lib/api/server";
import type { PersonDirectoryEntry } from "@/lib/types/api";

async function loadPersonDirectoryEntries(): Promise<PersonDirectoryEntry[]> {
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

  return persons
    .slice()
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map((person) => ({
      person,
      representativeImage: imageMap.get(person.personId) ?? null,
      assemblyHistory: historyMap.get(person.personId) ?? null,
    }));
}

export default async function MonitorPage() {
  const personDirectoryEntries = await loadPersonDirectoryEntries();

  return (
    <main className="card-stack">
      <section className="toolbar">
        <div className="title-row">
          <span className="badge green">
            <GearIcon className="nav-icon" />
          </span>
          <strong>인물 모니터링</strong>
        </div>
        <div className="toolbar-spacer" />
        <div className="subtitle">최근 모니터링과 인물 판별 결과를 확인합니다.</div>
      </section>
      <MonitorLogDashboard personDirectoryEntries={personDirectoryEntries} />
    </main>
  );
}
