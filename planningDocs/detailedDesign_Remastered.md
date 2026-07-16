# 상세 설계 및 개발환경 (Detailed Design)

본 문서는 `problemDefinition_Remastered.md` 및 `keyScenario_Remastered.md`에 정의된 요구사항과, 현재 구축 중인 `crawlService` 및 `detectmeeting` 모듈의 코드 베이스를 분석하여 구체화한 시스템 상세 설계서입니다.

---

## 1. Agent 페르소나 및 시스템 프롬프트 (Identity)

시스템 내 오케스트레이션을 담당할 Main Agent(및 Sub Agent)의 정체성과 역할을 정의합니다.

| 항목 | 정의 내용 |
| --- | --- |
| **Agent 이름** | Policy & Comm. Strategist (가칭) |
| **주요 역할** | 실시간 국회 회의 모니터링, 외부 보도자료 크롤링 데이터를 기반으로 리스크/기회 요인을 감지하고, 비즈니스 영향도를 스코어링하여 대관 및 언론 대응 전략 초안을 자동 생성. |
| **핵심 목표** | 자사(SKI)와 연관된 대외 환경 변화(규제/법안/발언)를 골든타임 내에 감지하여 가장 빠르고 객관적인 커뮤니케이션 전략 액션 플랜을 실무자에게 제공하는 것. |
| **톤앤매너** | 객관적이고 분석적인 전문가 톤. 불필요한 서론(예: "안녕하세요, 분석해 드리겠습니다")을 배제하고, 핵심 결론(Risk Score, Action Plan)을 두괄식으로 간결하게 제시하는 비즈니스 포맷. |
| **제약 사항** | 주관적 추측이나 검증되지 않은 정보(가짜 뉴스 등) 기반의 전략 생성 절대 금지. 자사 기존 톤앤매너와 어긋나는 과격한 표현 사용 금지. **모든 전략 및 대응물 배포는 담당자의 최종 승인(Human-in-the-Loop) 전까지 외부로 직접 실행하지 않음.** |

---

## 2. 워크플로우 및 오케스트레이션 (Workflow & Logic)

**2.1 핵심 처리 로직 (Processing Logic)**

*   **Step 1 (Data Ingestion & Monitoring):**
    *   **크롤링 파이프라인 (`crawlService`)**: 스케줄러를 통해 정부 부처/기관 사이트를 모니터링하며 Playwright(동적 페이지) 및 BeautifulSoup/lxml(정적 페이지)을 사용해 HTML/PDF 신규 데이터를 파싱 및 정제하여 DB에 적재합니다.
    *   **실시간 모니터링 (`detectmeeting`)**: 국회 중계 스트리밍 중 주기적으로 화면을 캡처하여 Python 기반 OpenCV (YuNet/SFace) 파이프라인으로 전송, 사전에 등록된 국회의원의 얼굴 임베딩과 매칭하여 발언자를 실시간으로 특정합니다. 동시에 STT를 통해 발언 텍스트를 수집합니다.
*   **Step 2 (Impact Analysis & Routing):**
    *   수집된 텍스트와 발언자 정보를 LLM(또는 룰 기반 키워드 매칭)에 통과시켜 1차 리스크 여부를 필터링합니다.
    *   이슈 감지 시, **사별 영향도 측정 Agent**가 호출되어 사내 Playbook 및 과거 대응 사례가 저장된 Vector DB(RAG)를 검색합니다.
*   **Step 3 (Execution & Response):**
    *   영향도 분석 결과를 종합하여 Risk Score를 산출하고, 대관 부서용 Action Plan 및 홍보 부서용 보도자료 초안(Draft)을 생성합니다.
    *   생성된 긴급 리포트는 Next.js 기반 대시보드에 표출되며, `nodemailer` 등을 통해 담당자에게 즉각 Alert(메일/메신저)를 발송합니다.

**2.2 상태 관리 (State Management)**

*   **LangGraph 기반 상태 정의**: `Idle` -> `Data_Ingested` -> `Risk_Evaluated` -> `Strategy_Drafted` -> `Awaiting_Approval` -> `Resolved`
*   단일 안건(예: 특정 국회 회의 세션, 특정 정책 발표 건) 단위로 고유 Session/Thread ID를 부여하여 상태를 추적 및 관리합니다.

---

## 3. 도구(Tools) 및 함수 명세 (Capability)

각 모듈이 노출하고 Agent가 활용할 주요 Function Calling(도구) 명세입니다.

| 도구명 (Function Name) | 기능 설명 (Description) | 입력 파라미터 (Input Schema) | 출력 데이터 (Output) | 구현 모듈 |
| --- | --- | --- | --- | --- |
| `crawl_target_website` | 타겟 웹사이트의 최신 게시물, 텍스트 및 첨부 PDF 문서를 스크래핑 후 정제하여 반환 | `url`: string, `use_js`: boolean | JSON (제목, 날짜, 정제된 본문, 출처) | `crawlService` |
| `detect_and_recognize_speaker` | 영상 캡처 이미지 내 얼굴을 검출하고 사전 등록된 인물 임베딩과 매칭해 신원 확인 | `image_path`: string (캡처본 경로) | JSON (bbox, faceCount, 인식된 인물 ID) | `detectmeeting` |
| `analyze_business_impact` | 주어진 이슈 텍스트와 RAG 컨텍스트를 기반으로 자사 영향도 스코어링 | `issue_text`: string, `speaker`: string | JSON (Risk Score, 영향 요약) | Main Agent |
| `generate_press_release` | 분석된 이슈 내용과 과거 Playbook을 참고하여 보도자료 초안 생성 | `impact_data`: object, `tone`: string | String (마크다운 포맷 보도자료) | Main Agent |
| `send_emergency_alert` | 이슈 발생 시 담당자에게 긴급 알림 전송 | `message`: string, `level`: string | Boolean (성공 여부) | `detectmeeting` |

---

## 4. 지식 베이스 및 메모리 전략 (Context & Memory)

**4.1 RAG (검색 증강 생성) 전략**

*   **참조 데이터 소스**: SKI 기존 보도자료 아카이브, 과거 규제 대응 Playbook, 주요 국회의원 사진 DB(얼굴 임베딩 Feature 값).
*   **청킹(Chunking) 방식**: 정책 문서 및 보도자료 특성에 맞춰 문단(Paragraph) 단위 및 Semantic Chunking 적용 (약 500~1000 토큰 사이즈).
*   **임베딩 모델**: 
    *   **텍스트**: OpenAI `text-embedding-3-small` (또는 한국어 특화 BGE-m3 등 로컬 모델).
    *   **이미지(얼굴)**: OpenCV `FaceRecognizerSF` (SFace 128D 임베딩 배열).
*   **Vector DB**: 초기 PoC 단계에서는 경량화된 FAISS 또는 ChromaDB 사용 (얼굴 임베딩은 별도의 인메모리 비교 또는 DB 활용).

**4.2 대화 메모리 (Conversation History)**

*   **메모리 유형**: 윈도우 버퍼(Window Buffer) + 요약 메모리(Summary Memory).
*   **저장 전략**: 이슈 발생부터 담당자 승인까지의 단일 대응 세션 동안의 Context를 유지하며, 승인 및 조치가 완료된 최종 Action 내역은 다시 RAG 지식 베이스로 재학습(업데이트)되어 향후 유사 사례 발생 시 참조되도록 구성합니다.

---

## 5. 핵심 에이전트 기술 스택 (Tech Stack Summary)

현재 개발된 코드 베이스(`crawlService`, `detectmeeting`)를 종합하여 정의한 기술 스택입니다.

| 구분 | 선정 전략/기술 | 선정 사유 (논리적 근거) | 비고 |
| --- | --- | --- | --- |
| **Backend API** | **FastAPI (Python) + Uvicorn** | 크롤링(`crawlService`) 및 AI 모델 연동 시 가장 빠르고 가벼운 비동기 Python 백엔드 프레임워크. | `crawlService` 반영됨 |
| **Frontend/Admin** | **Next.js 15 (React 19, TS)** | `detectmeeting`의 실시간 대시보드 화면 및 서버 사이드 렌더링, API Route 통합 처리의 용이성. | `detectmeeting` 반영됨 |
| **Web Crawling** | **Playwright, BS4, lxml, PyPDF** | 정적/동적 웹페이지 및 PDF 첨부 파일까지 안정적으로 텍스트를 추출하기 위한 최적의 조합. | `crawlService` 반영됨 |
| **Face Recognition** | **OpenCV (YuNet + SFace)** | 국회 모니터링 시 가벼운 ONNX 모델을 사용해 Python 환경에서 실시간 안면 검출 및 임베딩 매칭을 구현하기 위함. | `detectmeeting` 반영됨 |
| **LLM Model** | **GPT-4o (또는 Claude 3.5 Sonnet)** | 영향도 분석 등 고도의 한국어 논리 추론력과 정확한 Structured Output 파싱 능력이 요구됨. | 추후 선정 |
| **Agent Framework** | **LangGraph** | 여러 Agent(크롤링, 분석, 제안)의 상태 전환(State) 및 Human-in-the-loop 제어를 명확히 할 수 있음. | 추후 구축 |
| **Alert System** | **Nodemailer** | Next.js 서버단에서 가장 안정적으로 이메일 알림을 전송할 수 있는 라이브러리. | `detectmeeting` 반영됨 |
