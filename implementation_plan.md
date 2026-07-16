# SK이노베이션 대외 커뮤니케이션 전략 AI Agent 통합 구현 계획

본 계획서는 현재 구축된 국회 모니터링(`detectmeeting`)과 대외 정보 크롤러(`crawlService`)의 데이터를 통합하여, SK이노베이션 계열의 비즈니스 영향도를 측정하고 선제적 커뮤니케이션 전략을 수립하는 **지능형 AI Agent**를 구현하기 위한 상세 아키텍처 및 시나리오입니다.

---

## 1. 고도화된 핵심 시나리오 (Advanced Scenarios)

사용자께서 제시한 기본 1~5단계를 바탕으로, 실제 대관/홍보 업무에 즉시 투입 가능한 수준으로 시나리오를 고도화했습니다.

### SC-01: 실시간 입법/규제 리스크 대응 (Event-Driven)
1. **상황**: `detectmeeting`이 국회 본회의 중 특정 키워드("배터리", "탄소배출", "세무조사" 등)를 감지함.
2. **데이터화**: 감지된 회의의 앞뒤 발언 컨텍스트(STT), 인물 정보(OpenCV 매칭)가 실시간으로 **LLM Wiki(이슈 리포트 형태의 Markdown/Vector)**로 자동 정제되어 저장됨.
3. **Agent 개입**: AI Agent가 즉시 해당 위키를 스캔하여 SK이노베이션에 미칠 예상 파급력(Risk Score)을 분석함.
4. **결과**: 홍보팀/대관팀 담당자에게 [상황 요약 + 최초 대응 논리(Holding Statement) 초안]을 메신저나 대시보드로 Push 알림.

### SC-02: 대내외 정책/언론 동향 기반 정기 브리핑 및 전략 수립 (Batch/On-Demand)
1. **상황**: 매일 오전 8시 배치(Batch) 작업뿐만 아니라, **사용자의 실시간 온디맨드(On-Demand) 요청**(*"가장 최근 기후부 공시 자료를 확인해줘"*)에 의해서도 `crawlService`가 대상 사이트의 최신 보도자료를 즉각 수집함.
2. **데이터화**: 수집된 Raw 데이터(PDF, HTML)의 텍스트가 **LLM Wiki(주제별 동향 폴더)**로 분류/요약되어 적재됨.
3. **사용자 요청**: 사용자가 Agent에게 *"수집된 기후에너지부와 EU 정책을 종합해서, 다음 주 SK온 보도자료 배포 시 강조할 커뮤니케이션 소구점을 제안해 줘."* 라고 요청.
4. **결과**: Agent가 기존 Wiki를 검색(RAG)하거나, **필요 시 즉시 크롤러를 구동해 최신 데이터를 확보**한 뒤 내부 Playbook(기존 자사 기조)을 참조하여 전략 기획서를 생성함.

### SC-03: 대화형 딥다이브 Q&A (Interactive)
1. **상황**: 사용자가 특정 이슈에 대해 추가적인 팩트체크나 과거 히스토리가 궁금함.
2. **사용자 요청**: *"작년 3월 중국 산업정보부에서 발표한 전기차 배터리 규제 내용과 이번 주 국무회의 발언의 차이점이 뭐야?"*
3. **결과**: Agent가 `crawlService`의 과거 Wiki 내역과 `detectmeeting`의 최신 회의록 Wiki를 크로스체크하여 비교 분석표를 브리핑함.

---

## 2. LLM Wiki 체계 구성 아키텍처

AI Agent가 빠르고 정확하게 데이터를 이해할 수 있도록(Machine Readable), 기존 모듈들의 출력물을 정제하는 중간 파이프라인(LLM Wiki)을 구축합니다.

### 2.1. LLM Wiki 구조
Wiki는 Agent의 Tool(Skill)이 쉽게 읽을 수 있도록 **Markdown 기반의 파일 시스템**과 **Vector DB(ChromaDB 등)**를 병행하여 구성합니다.
*   **저장 포맷**: 
    *   Metadata (날짜, 출처, 관련 인물, 키워드, 중요도)
    *   Summary (해당 문서/발언의 3줄 요약)
    *   Full Text (원문 데이터)
*   **디렉토리 구조 (예시)**:
    *   `wiki/assembly/2026/06/` : 국회 감지 리포트
    *   `wiki/global_policy/eu/` : EU 관련 크롤링 데이터
    *   `wiki/domestic_policy/motie/` : 산업부 크롤링 데이터

### 2.2. 자동화 파이프라인 (Data Ingestion)
1.  **detectmeeting 연동**: `data/reports/` 및 `data/transcripts/` 에 새 JSON이 생성될 때마다 Watcher가 이를 감지해 Wiki Markdown 포맷으로 변환 및 Vector DB 임베딩.
2.  **crawlService 연동**: 크롤링 배치 완료 후(`crawl_results.jsonl`), 결과를 파싱하여 사이트 그룹(Config) 단위로 폴더화 및 요약 임베딩.

---

## 3. AI Agent 구조 설계 (LangGraph 기반)

단일 LLM 호출이 아닌, 다중 에이전트(Multi-Agent) 아키텍처를 도입하여 답변의 질을 높입니다.

1.  **Supervisor Agent (라우팅 및 의도 파악)**: 사용자의 질의를 분석하여 어떤 하위 Agent에게 작업을 지시할지 결정.
2.  **Research Agent (정보 탐색 전문가)**:
    *   `Tool 1 (search_wiki_vector)`: 질문과 유사한 의미를 가진 Wiki 문서를 Vector DB에서 검색.
    *   `Tool 2 (read_wiki_document)`: 특정 날짜나 Config 조건에 맞는 Markdown 원문을 직접 읽어옴.
    *   `Tool 3 (trigger_crawler)`: [NEW] 사용자가 최신 자료를 원하거나 DB에 정보가 없을 경우, 동적으로 `crawlService`의 특정 Config를 실행하여 실시간 데이터를 수집 및 Wiki로 변환함.
3.  **Strategy Agent (전략 기획 전문가)**: Research Agent가 넘겨준 팩트(Fact)를 바탕으로, SK이노베이션의 비즈니스 컨텍스트(강점, 약점, 과거 톤앤매너)에 맞춰 최종 커뮤니케이션 전략서나 보도자료 초안을 작성.

---

## 4. 시스템 결합 설계 및 무결성(Add-On) 구조

사용자의 요청에 따라, 기존 구축된 **`detectmeeting`과 `crawlService`의 코어 코드(기존 기능)는 일절 건드리지 않고 독립적인 시스템으로 유지**합니다. LLM Wiki 생성 및 Agent 연동은 철저히 **플러그인(Add-On)** 및 **옵저버 패턴(Observer Pattern)** 방식으로 결합됩니다.

### 4.1. detectmeeting 결합 (Directory Watcher 방식)
*   **기존 시스템**: 그대로 유지 (수동 모니터링, 이메일 알림 정상 동작).
*   **Add-On 방식**: `detectmeeting/addon_wiki_builder.py` 라는 별도의 백그라운드 데몬(Python 스크립트)을 생성합니다.
*   **작동 원리**: 이 데몬은 `data/reports/` 및 `data/transcripts/` 폴더를 실시간으로 감시(Watchdog)합니다. 기존 시스템이 회의록 JSON 파일을 새롭게 저장하면, 데몬이 이를 감지해 가로채어 LLM Wiki(Markdown)로 포맷팅하고 ChromaDB에 밀어 넣습니다. 기존 코드에는 전혀 영향을 주지 않습니다.

### 4.2. crawlService 결합 (Post-process Hook & API 확장)
*   **기존 시스템**: 기존 Web UI 및 CLI 실행(`main.py`) 기능 그대로 유지.
*   **Add-On 방식 (Wiki 생성)**: 크롤링 완료 시 저장되는 `logs/crawl_results.jsonl`이나 `outputs/` 폴더를 감지하여 Markdown으로 변환하는 별도 스크립트(`addon_wiki_builder.py`)를 둡니다.
*   **Add-On 방식 (On-Demand 크롤링)**: 기존 `web.py`를 방해하지 않도록, `crawler_app/agent_api.py` 파일을 신규 생성하여 외부 AI Agent가 크롤링을 트리거할 수 있는 전용 API 엔드포인트(`POST /agent/run/{config_name}`)만 조용히 추가(Mount)합니다.

### 4.3. 신규 agent_ui (완전 독립된 통합 플랫폼)
*   LLM 구동, LangGraph 에이전트, ChromaDB 검색 등 모든 AI 로직은 기존 프로젝트에 섞이지 않고 **`agent_ui/`** 라는 새로운 디렉토리(독립된 Next.js + FastAPI 혼합 구조 또는 완전 독립 구조)에서 관리됩니다.

---

## 5. 제안하는 구현 단계 (Phase 1~3)

### Phase 1: LLM Wiki 파이프라인 구축 (Data Layer)
*   [NEW] `wiki_builder/` 디렉토리 생성
*   [NEW] `wiki_builder/assembly_parser.py`: `detectmeeting` JSON -> Markdown 변환기
*   [NEW] `wiki_builder/crawler_parser.py`: `crawlService` JSONL -> Markdown 변환기
*   [NEW] `wiki_builder/vector_store.py`: 생성된 Markdown을 LangChain/ChromaDB를 이용해 임베딩(text-embedding-3-small)하고 색인(Index)하는 스크립트.

### Phase 2: 코어 AI Agent 구현 (Logic Layer)
*   [NEW] `agent_core/` 디렉토리 생성
*   [NEW] `agent_core/tools.py`: Vector 검색 및 문서 열람을 위한 Tools 명세 구현
*   [NEW] `agent_core/graph.py`: LangGraph를 이용한 Agent 상태(State) 및 노드 간 연결(Supervisor -> Researcher -> Strategist) 플로우 작성.
*   [NEW] `agent_core/prompts.py`: 시스템 프롬프트 (페르소나: SK이노베이션 커뮤니케이션 전략가) 작성.

### Phase 3: 인터페이스 및 통합 (Presentation Layer)
*   [NEW] `agent_ui/` 디렉토리에 별도의 **Next.js 15** 독립 프로젝트 생성.
*   기존 `detectmeeting`의 기술 구조(Next.js 15 + Tailwind CSS 등)와 디자인 시스템(Glassmorphism 등)을 동일하게 채택하여 일관성 있는 사용자 경험 제공.
*   사용자는 이 UI에서 실시간 채팅을 하거나, 매일 아침 자동 생성된 "일일 동향 & 대응 전략 초안 브리핑" 게시판을 열람.

---

> [!NOTE]
> ## ✅ 사용자 검토 완료 사항 (Design Decisions)
> 1. **LLM 모델**: `gpt-api.txt`에 명시된 Azure OpenAI endpoint 기반 모델(`gpt-4o`, `gpt-4.1` 등) 및 임베딩 모델(`text-embedding-3-small` 등)을 사용합니다.
> 2. **사용자 UI 방식**: `detectmeeting`의 기술 스택과 디자인 시스템을 상속받는 별도의 독립된 Next.js 기반 웹 애플리케이션(`agent_ui`)으로 구축합니다.
> 3. **Vector DB 선택**: 로컬 환경에서 안정적으로 동작하는 `ChromaDB`를 채택합니다.

---

## 5. Verification Plan (검증 계획)

1.  **데이터 변환 검증**: 기존 수집된 `detectmeeting` JSON 파일 1개와 `crawlService` 로그 1개를 Wiki 포맷으로 정상 변환하는지 단위 테스트.
2.  **Tool 검증**: Agent가 임의의 질문("최근 국무회의에서 언급된 에너지 관련 발언 찾아줘")에 대해 Vector DB에서 올바른 문서를 리트리벌(Retrieval) 해오는지 확인.
3.  **End-to-End 시나리오 검증**: UI에서 "SK온 배터리 전략 수립해줘"라고 질의했을 때, 감지된 국회 발언과 중국 상무부 크롤링 데이터를 종합한 퀄리티 높은 기획서가 도출되는지 수동 평가.
