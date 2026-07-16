# SK이노베이션 AI Agent 통합 개발 Task

## Phase 1: LLM Wiki 파이프라인 구축 (Data Layer)
- `[x]` `wiki_builder/` 디렉토리 및 가상 환경(venv) 구성
- `[x]` `vector_store.py`: Azure OpenAI Embedding 및 ChromaDB 연동 모듈 구현
- `[x]` `assembly_parser.py`: `detectmeeting` JSON -> Markdown 변환 및 Watchdog 구현
- `[x]` `crawler_parser.py`: `crawlService` JSONL/출력폴더 -> Markdown 변환 및 Watchdog 구현
- `[x]` `main.py`: 데몬 실행 스크립트 작성

## Phase 2: 코어 AI Agent 구현 (Logic Layer)
- `[x]` `agent_core/` 디렉토리 생성 및 환경 구성
- `[x]` `tools.py`: Vector 검색(ChromaDB) 및 On-Demand 크롤러 트리거용 Tool 구현
- `[x]` `crawlService` 측 API 확장 (`crawler_app/agent_api.py`)
- `[x]` `prompts.py`: 시스템 프롬프트(페르소나) 작성
- `[x]` `graph.py`: LangGraph 기반 Multi-Agent(Supervisor, Researcher, Strategist) 워크플로우 구현

## Phase 3: 인터페이스 및 통합 (Presentation Layer)
- `[x]` `agent_ui/` 디렉토리 생성 및 Next.js 15 + Tailwind CSS 셋업
- `[x]` 실시간 채팅 인터페이스 컴포넌트 개발
- `[x]` 일일 동향 & 전략 초안 브리핑 대시보드 화면 구현
- `[x]` 통합 E2E 테스트 진행
