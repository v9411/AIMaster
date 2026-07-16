import { PersonIcon } from "@/components/shared/icons";
import { PersonDirectoryList } from "@/components/persons/PersonDirectoryList";
import { PersonRegisterModal } from "@/components/persons/PersonRegisterModal";
import type { PersonDirectoryEntry } from "@/lib/types/api";
import { createServerServices } from "@/lib/api/server";

async function loadPersonDirectory(): Promise<{
  entries: PersonDirectoryEntry[];
  totalImages: number;
}> {
  const { personRepository, personImageRepository, personAssemblyHistoryRepository } =
    createServerServices();
  const [persons, images, histories] = await Promise.all([
    personRepository.list(),
    personImageRepository.list(),
    personAssemblyHistoryRepository.list(),
  ]);

  const imageMap = new Map<string, PersonDirectoryEntry["representativeImage"]>();
  const assemblyHistoryMap = new Map<string, PersonDirectoryEntry["assemblyHistory"]>();

  for (const image of images) {
    if (!imageMap.has(image.personId)) {
      imageMap.set(image.personId, image);
    }
  }

  for (const history of histories) {
    assemblyHistoryMap.set(history.personId, history);
  }

  const entries = persons
    .slice()
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map((person) => ({
      person,
      representativeImage: imageMap.get(person.personId) ?? null,
      assemblyHistory: assemblyHistoryMap.get(person.personId) ?? null,
    }));

  return {
    entries,
    totalImages: images.length,
  };
}

export default async function PersonsPage() {
  const { entries, totalImages } = await loadPersonDirectory();
  const representativeCount = entries.filter(({ representativeImage }) => representativeImage).length;

  return (
    <main className="card-stack">
      <section className="toolbar">
        <div className="title-row">
          <span className="badge blue">
            <PersonIcon className="nav-icon" />
          </span>
          <strong>인물 등록</strong>
        </div>
        <div className="toolbar-spacer" />
        <div className="subtitle">등록된 인물과 대표 이미지를 한 화면에서 확인합니다.</div>
        <div className="toolbar-actions">
          <PersonRegisterModal />
        </div>
      </section>

      <section className="summary-strip summary-strip--three">
        <div className="metric">
          <div className="metric-label">등록 인물 수</div>
          <div className="metric-value">{entries.length}</div>
        </div>
        <div className="metric">
          <div className="metric-label">대표 이미지 보유</div>
          <div className="metric-value positive">{representativeCount}</div>
        </div>
        <div className="metric">
          <div className="metric-label">총 저장 이미지</div>
          <div className="metric-value neutral">{totalImages}</div>
        </div>
      </section>

      <section className="panel-card person-directory-panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">인물 목록</div>
            <div className="panel-subtitle">최신 등록 순으로 정렬되어 있습니다.</div>
          </div>
        </div>

        <div className="panel-body">
          <PersonDirectoryList entries={entries} />
        </div>
      </section>
    </main>
  );
}
