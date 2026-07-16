# 🚀 SK이노베이션 AI Agent 통합 시스템 구축 완료 보고서

국회 모니터링(`detectmeeting`)과 대외 정보 크롤러(`crawlService`)를 하나로 통합하여 **대외 커뮤니케이션 전략을 수립하는 AI Agent** 개발을 완료했습니다. 사용자의 요청대로 기존 시스템에 어떠한 영향도 주지 않는 Add-On 방식으로 완벽히 분리 구현되었습니다.

---

## 🛠️ 주요 구현 내용 (Phase 1 ~ 3)

### 1. LLM Wiki 파이프라인 (Data Layer)
- `wiki_builder/` 전용 파이썬 환경을 구성하고, 기존 시스템의 출력 폴더(`data/reports`, `logs`)를 실시간으로 감시하는 **Watchdog 데몬**을 구현했습니다.
- 파일 생성 이벤트가 발생하면 가로채서 Markdown 문법의 "이슈 리포트" 형태로 가공하고, Azure OpenAI 임베딩(`text-embedding-3-small`)을 거쳐 **ChromaDB Vector Store**에 자동 적재합니다. (특히 `crawlService`의 경우 방대한 Output 폴더를 자동 스캔하여 순수 정부/기관 데이터 원문만 필터링해 저장하도록 고도화되었습니다.)

### 2. 코어 AI Agent 구현 (Logic Layer)
- `agent_core/` 내부에 LangGraph 기반의 Multi-Agent 워크플로우를 구현했습니다.
- **Supervisor (라우터) -> Researcher (정보 검색) -> Strategist (전략 수립)** 구조로 역할을 나누고 전문 프롬프트를 부여했습니다.
- Researcher Agent가 최신 자료를 즉시 가져올 수 있도록 `crawlService`에 `POST /agent/run/{config_name}` 외부 인터페이스(API)를 신규 연동했습니다.

### 3. Agent UI / 대시보드 (Presentation Layer)
- `detectmeeting`의 Glassmorphism UI 스타일을 상속받은 새로운 **Next.js 15 기반 독립 프론트엔드(`agent_ui`)** 프로젝트를 구축했습니다.
- 실시간 채팅 기능을 통해 "최근 EU 정책 동향 브리핑해줘"와 같은 자연어 대화 및 전략 기획이 가능한 화면입니다.

---

## 🖥️ 시스템 실행 가이드

각 모듈은 완전히 독립되어 있으므로, 원하시는 순서대로 터미널을 열고 실행하시면 됩니다.

### 1. 기존 서비스 
```bash
# 1-1. 국회 모니터링 (이미 구동 중)
cd d:\Work\AI_Master\detectmeeting
npm run dev

# 1-2. 대외 크롤러 서비스
cd d:\Work\AI_Master\crawlService-dev-API-Tran
.\venv\Scripts\activate
python -m uvicorn crawler_app.web:app --reload --host 127.0.0.1 --port 8000
```

### 2. [신규] LLM Wiki 빌더 (Data Ingestion 데몬)
크롤러 Output 파일들과 국회 모니터링 리포트를 실시간으로 파싱하여 VectorDB 및 Markdown 문서로 변환하는 감시자(Watchdog) 데몬입니다. (초기 구동 시 전체 데이터를 한 번 일괄 처리합니다.)
```bash
cd d:\Work\AI_Master\wiki_builder
.\wiki_builder_env\Scripts\activate
python main.py
```

### 3. [신규] AI Agent Backend API
Wiki 문서 목록 조회 및 Agent 통신을 담당하는 FastAPI 서버입니다.
```bash
cd d:\Work\AI_Master\agent_core
.\agent_env\Scripts\activate
python api.py
```

### 4. [신규] AI Agent UI 대시보드
새롭게 구축된 채팅/전략 기획 UI 화면입니다. Wiki 데이터베이스 탭에서 실시간 문서를 확인하실 수 있습니다.
```bash
cd d:\Work\AI_Master\agent_ui
npm run dev
```
👉 브라우저 주소: `http://localhost:3001` 접속
