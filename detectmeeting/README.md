# Meeting Monitor Admin

회의 관리, 키워드 감지, 리포트 조회, 인물 등록/판별, 자막 모니터링을 제공하는 Next.js 관리자 화면입니다.

## 주요 기능

- 회의 등록, 수정, 시작, 중지
- 키워드 등록 및 관리
- 감지 결과 리포트 조회
- 인물 등록 및 등록 인물 조회
- 얼굴 판별 및 결과 조회
- 자막 모니터링과 캡처 로그 확인
- SMTP 메일 발송
- 로컬 `data/` 기반 상태 저장

## 요구 사항

- Node.js 20 이상
- Python 및 `pip`
- Playwright 브라우저

## 설치

```bash
# 1. Python 가상 환경 생성 및 활성화 (권장)
python -m venv detectmeeting

# [Windows PowerShell]
.\detectmeeting\Scripts\activate
# [macOS / Linux]
# source detectmeeting/bin/activate

# 2. Python 패키지 설치
python -m pip install -r python/requirements.txt

# 3. Node.js 패키지 설치
npm install

# 4. Playwright 브라우저 설치
npx playwright install
```

> **주의:** 가상 환경을 구성한 경우 `.env` 파일 내 `FACE_ENGINE_PYTHON_BIN` 설정값을 가상 환경의 python 실행 파일 경로(예: `detectmeeting\Scripts\python.exe` 또는 절대 경로)로 변경해 주어야 정상 동작합니다.

## 실행

cd d:\Work\AI_Master\detectmeeting
.\detectmeeting\Scripts\activate

개발 서버:

```bash
npm run dev
```

접속 주소:

```text
http://localhost:3000
```

자주 쓰는 경로:

- `/register`
- `/persons`
- `/recognize`
- `/monitor`

배포 실행:

```bash
npm run build
npm run start
```

타입 검사:

```bash
npm run typecheck
```

## 환경변수

프로젝트 루트에 `.env.local` 파일을 만들고 필요한 값을 넣습니다. 예시는 `.env.example`을 참고하면 됩니다.

필수/주요 항목:

- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_SECURE`
- `SMTP_FROM`
- `ALERT_MAIL_TO`
- `FACE_ENGINE_PYTHON_BIN` (가상 환경 사용 시 해당 python 경로로 지정 권장)
- `FACE_ENGINE_SCRIPT_PATH` (가급적 절대 경로로 지정 권장)
- `ASSEMBLY_CAPTURE_MODE`
- `ASSEMBLY_CAPTURE_X`
- `ASSEMBLY_CAPTURE_Y`
- `ASSEMBLY_CAPTURE_WIDTH`
- `ASSEMBLY_CAPTURE_HEIGHT`

## 얼굴 엔진

`python/main.py`는 OpenCV DNN + SFace 기반 CLI입니다.
첫 실행 시 ONNX 모델 파일을 자동으로 내려받습니다.

직접 확인할 때는 아래 명령을 사용합니다.

```bash
python python/main.py enroll --image <path>
python python/main.py recognize --image <path>
```

## 저장 데이터

- 회의, 키워드, 리포트, 상태는 `data/` 아래 JSON 파일에 저장됩니다.
- 얼굴 등록 이미지와 모니터 캡처는 `storage/` 아래에 저장됩니다.
- `data/transcripts/`에는 회의별 텍스트 로그가 쌓입니다.

## 주의사항

- 저장 방식은 로컬 JSON 파일 기반입니다.
- 동시에 여러 프로세스가 같은 파일을 수정하는 상황은 고려하지 않았습니다.
- SMTP 설정이 없으면 리포트는 저장되더라도 메일 발송은 실패로 기록될 수 있습니다.
- Playwright 브라우저가 없으면 모니터 시작 시 오류가 발생할 수 있습니다.
- `live` 모드는 대상 페이지 구조와 인증 방식 변화에 민감합니다.

