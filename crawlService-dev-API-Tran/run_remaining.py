import urllib.request
import urllib.parse
import time

# 32번부터 1번까지 역순으로 나열된 설정 이름 (크롤러 UI 목록 기준)
configs = [
    "한국자동차환경협회_사업공고",
    "한국석유관리원_공지사항",
    "의안정보시스템_법안발의",
    "에너지공단_공지사항",
    "한국에너지공단",
    "전력거래소_공지사항",
    "한국전력_홍보센터",
    "기후에너지부_공지사",
    "기후에너지부_행정예고",
    "기후에너지부_입법예고",
    "기후에너지부_설명자",
    "산업부_공지사항",
    "산업부_행정예고",
    "산업부_입법예고",
    "산업부_보도설명자료",
    "정책브리핑_보도자료",
    "국무회의_브리핑",
    "국민의힘_보도자료",
    "theminjoo",
    "국회의안정보시스템",
    "에프앤가이드",
    "시그널",
    "마켓인사이트",
    "더벨",
    "다음",
    "dart",
    "인베스트조선",
    "연합뉴스",
    "네이버뉴스",
    "산업부_보도자료",
    "구글",
    "기후에너지부_보도자료",
]

print("총 32개의 남은 항목 크롤링을 시작합니다...")
for i, config in enumerate(configs, 1):
    print(f"[{i}/32] '{config}' 크롤링 중... (번호: {33 - i})")
    url = f"http://127.0.0.1:8000/configs/{urllib.parse.quote(config)}/run"
    req = urllib.request.Request(url, method="POST")
    try:
        # 타임아웃은 10분(600초)로 넉넉히 설정
        with urllib.request.urlopen(req, timeout=600) as response:
            print(f"  -> 완료 (HTTP {response.status})")
    except urllib.error.HTTPError as e:
        print(f"  -> 완료 (HTTP {e.code})")
    except Exception as e:
        print(f"  -> 요청 중 에러 발생: {e}")
    
    # 서버에 부담을 주지 않기 위해 2초 대기
    time.sleep(2)

print("\n모든 남은 항목 크롤링이 완료되었습니다!")
