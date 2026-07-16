import os
import sys
import re
from pathlib import Path
from datetime import datetime, timedelta
from langchain_openai import AzureChatOpenAI
from langchain_core.messages import SystemMessage
from dotenv import load_dotenv

load_dotenv()

WIKI_DIR = Path(os.getenv("WIKI_OUTPUT_DIR", "../wiki_builder/wiki_data")).resolve()

# Add wiki_builder to path for Vector Store
wiki_builder_path = Path(__file__).parent.parent / "wiki_builder"
if str(wiki_builder_path) not in sys.path:
    sys.path.append(str(wiki_builder_path))

try:
    from vector_store import vector_manager
except ImportError:
    vector_manager = None

# Azure LLM Setup
llm = AzureChatOpenAI(
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    api_version=os.getenv("OPENAI_API_VERSION"),
    azure_deployment="gpt-5.4",
    temperature=0.2,
    request_timeout=300
)

async def build_newspaper_html(target_date: str = None, custom_prompt: str = None):
    """Generates the HTML briefing using recent 7 days of data up to target_date."""
    if target_date:
        now = datetime.strptime(target_date, "%Y-%m-%d")
    else:
        now = datetime.now()
        target_date = now.strftime("%Y-%m-%d")
        
    cutoff_date_str = (now - timedelta(days=7)).strftime("%Y-%m-%d")
    
    # 키워드 리스트
    target_keywords = ["최태원", "SK", "SK이노베이션", "SK E&S", "SK에너지", "SK지오센트릭", "SK어스온", "SK엔무브", "SK아이이테크놀로지", "SK인천석유화학", "SK온", "석유", "정유", "화학", "유가", "주유소", "나프타", "윤활유", "액침냉각", "항공유", "SAF", "LNG", "전력", "수소", "재생에너지", "태양광", "풍력", "SMP", "전력도매가격", "연료전지", "도시가스", "PPA", "열병합", "SMR", "테라파워", "ESS", "배터리", "전기차", "대한상의", "바로사", "보령LNG터미널", "엔솔브", "에버차지", "KCE", "부산도시가스", "전남도시가스", "강원도시가스", "코원에너지", "충청에너지", "영남에너지", "전북에너지", "나래에너지", "파주에너지", "여주에너지", "여주 발전소", "부산가스", "파킹클라우드", "PassKey", "플러그파워", "PlugPower", "아이지이", "IGE", "전남해상풍력", "당진행복솔라", "SK하이버스", "CHPS", "한국전력", "가스공사"]
    
    # 1. 파일에서 최근 7일치 기사 로드 및 키워드 명시적 매칭
    all_recent_docs = {}
    matched_paths = set()
    
    if WIKI_DIR.exists():
        for md_file in WIKI_DIR.rglob("*.md"):
            mtime = datetime.fromtimestamp(md_file.stat().st_mtime)
            if mtime >= now - timedelta(days=7):
                try:
                    content = md_file.read_text(encoding="utf-8")
                    date_match = re.search(r'\*\*일자\*\*:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})', content[:1000])
                    article_date = date_match.group(1) if date_match else "1970-01-01"
                    
                    if article_date >= cutoff_date_str and article_date <= target_date:
                        lines = content.split('\n')
                        headline = lines[0].replace("# ", "").strip() if lines else md_file.name
                        rel_path = md_file.relative_to(WIKI_DIR).as_posix()
                        url_match = re.search(r'\*\*URL\*\*:\s*(https?://[^\s]+)', content[:1000])
                        original_url = url_match.group(1) if url_match else f"http://localhost:8001/api/wikis/view?filepath={rel_path}"
                        safe_content = content[:300].replace('\n', ' ')
                        
                        doc_info = {
                            "date": article_date,
                            "headline": headline,
                            "url": original_url,
                            "path": rel_path,
                            "content": safe_content,
                            "full_text": content
                        }
                        all_recent_docs[rel_path] = doc_info
                        
                        # 키워드 필터링 (명시적 매칭)
                        for kw in target_keywords:
                            if kw in headline or kw in content:
                                matched_paths.add(rel_path)
                                break
                except Exception as e:
                    pass

    # 2. 벡터 기반 연관 검색 (Semantic Search)
    if vector_manager and vector_manager.vector_store:
        search_query = " ".join(target_keywords[:20]) + " 에너지 배터리 탄소중립 글로벌 규제 동향"
        try:
            results = vector_manager.vector_store.similarity_search(search_query, k=50)
            for r in results:
                doc_date = r.metadata.get("date", "")
                if doc_date >= cutoff_date_str and doc_date <= target_date:
                    safe_title = re.sub(r'[\\/*?:"<>|]', "_", r.metadata.get("title", ""))
                    doc_id = r.metadata.get("doc_id", "")
                    config_name = r.metadata.get("config_name", "")
                    # 경로 재구성 시도
                    expected_name = f"{doc_date}_{safe_title}_{doc_id[:4]}.md"
                    expected_path = f"crawler/{config_name}/{expected_name}"
                    
                    # 만약 all_recent_docs에 있는 경로면 추가
                    if expected_path in all_recent_docs:
                        matched_paths.add(expected_path)
                    else:
                        # 파일명을 정확히 모를 경우를 대비하여 fallback 매칭
                        for path, info in all_recent_docs.items():
                            if info["headline"] == r.metadata.get("title"):
                                matched_paths.add(path)
                                break
        except Exception as e:
            print(f"[Briefing Builder] Vector search error: {e}")

    # 3. 매칭된 문서들을 조합
    combined_docs = []
    for path in matched_paths:
        info = all_recent_docs[path]
        combined_docs.append(f"[일자]: {info['date']} | [제목]: {info['headline']} | [링크]: {info['url']} | [경로]: {info['path']} | [내용]: {info['content']}...")
        
    if not combined_docs:
        return "<div style='padding: 20px; text-align: center;'>최근 7일간 조건에 맞는 수집된 문서가 없습니다.</div>"
        
    combined_docs.sort(reverse=True) 
    safe_data = "\n".join(combined_docs) # 200개 제한 삭제, 필터링된 모든 데이터 사용
    
    # 디버깅을 위해 프롬프트에 들어가는 데이터 내용을 파일로 저장
    try:
        debug_file = Path(f"briefings/debug_7days_data_{target_date}.txt")
        debug_file.parent.mkdir(exist_ok=True)
        debug_file.write_text(safe_data, encoding="utf-8")
        print(f"[Briefing Builder] Saved 7 days data to {debug_file} ({len(combined_docs)} items)")
    except Exception as e:
        print(f"[Briefing Builder] Error saving debug file: {e}")
    
    custom_instruction = ""
    if custom_prompt:
        custom_instruction = f"""
[사용자 특별 지시사항]
이하의 지시사항을 최우선으로 반영하여 보고서를 작성하십시오:
{custom_prompt}
"""

    prompt = f"""
당신은 SK이노베이션 대외 커뮤니케이션 본부의 '수석 편집장'이자 '최고 수준의 웹 디자이너'입니다.
{custom_instruction}
제공된 [최근 7일 치 요약 데이터]를 바탕으로, 경영진과 실무진이 아침에 직관적으로 읽을 수 있는 프리미엄 뉴스페이퍼 형태의 HTML 코드를 작성해야 합니다.

[데이터 구조화 지침]
1. 크게 3개의 메인 섹션으로 나눕니다: 
   - 💡 [오늘의 추천 Comm. 전략 (Recommended Strategy)]
   - 🌐 [해외 주요 동향 (Global)] 
   - 🇰🇷 [국내 주요 동향 (Domestic)]
2. '추천 Comm. 전략' 섹션에는 아래 기사들을 종합적으로 분석하여 SK이노베이션이 오늘 당장 취해야 할 2~3가지 액션 플랜을 제시하세요.
3. 국내/해외 동향 하위에는 '소속 기관(예: 환경부, 상무부)' 별로 카드를 구성하세요.
4. **(매우 중요)** 제공된 데이터 중 핵심 정보가 유실되지 않도록 **세션 별 최소 5개 ~ 최대 10개의 개별 뉴스 카드를 반드시 생성**하세요. 임의로 너무 적게 요약해버리지 마세요!
5. **(필수 포함 키워드 강력 준수)**: 제공된 데이터 중에 다음 키워드가 하나라도 포함된 자료가 있다면, **단 한 건도 누락시키지 말고 100% 모두 뉴스 카드로 생성**해야 합니다.
   [키워드 목록]: 최태원, SK, SK이노베이션, SK E&S, SK에너지, SK지오센트릭, SK어스온, SK엔무브, SK아이이테크놀로지, SK인천석유화학, SK온, 석유, 정유, 화학, 유가, 주유소, 나프타, 윤활유, 액침냉각, 항공유, SAF, LNG, 전력, 수소, 재생에너지, 태양광, 풍력, SMP, 전력도매가격, 연료전지, 도시가스, PPA, 열병합, SMR, 테라파워, ESS, 배터리, 전기차, 대한상의, 바로사, 보령LNG터미널, 엔솔브, 에버차지, KCE, 부산도시가스, 전남도시가스, 강원도시가스, 코원에너지, 충청에너지, 영남에너지, 전북에너지, 나래에너지, 파주에너지, 여주에너지, 여주 발전소, 부산가스, 파킹클라우드, PassKey, 플러그파워, PlugPower, 아이지이, IGE, 전남해상풍력, 당진행복솔라, SK하이버스, CHPS, 한국전력, 가스공사

[UI/UX 지침 (매우 중요)]
1. HTML과 내장 CSS(`<style>`)만을 사용하여, 웹 대시보드 내에 즉시 삽입 가능한 하나의 `<div>` 래퍼 구조로 작성하세요. (`<html>`, `<body>` 태그 제외)
2. 글래스모피즘(Glassmorphism) 스타일을 적용하여 '프리미엄(Premium)' 느낌을 연출하세요.
3. 폰트는 구글 폰트의 'Pretendard'를 `import`하세요.
4. 카드 컴포넌트를 클릭하면 상세 내용이 펼쳐지도록 HTML5 `<details>`와 `<summary>` 태그를 완벽한 문법으로 적용하세요. 
   * **(매우 중요)**: 국내/해외 동향의 개별 뉴스 카드 `<details>` 태그에는 반드시 `data-filepath="[경로]"` 속성을 부여하세요. 
   * **단, 1번의 '추천 Comm. 전략' 섹션 항목들은 여러 기사를 합친 내용이므로 원문 파일이 없습니다! 따라서 '추천 Comm. 전략' 하위의 `<details>` 태그에는 절대 `data-filepath` 속성을 넣지 마세요.**
   * 뉴스 카드 구조 예시 (반드시 이 카드 형태로 렌더링하세요):
     ```html
     <div style="padding:15px; margin-bottom:15px; border-radius:10px; background:rgba(255,255,255,0.7); box-shadow:0 4px 6px rgba(0,0,0,0.05); border: 1px solid rgba(255,255,255,0.8); transition:transform 0.2s, box-shadow 0.2s;" onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 8px 12px rgba(0,0,0,0.1)';" onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 6px rgba(0,0,0,0.05)';">
       <h3 style="margin-top:0; color:#1e293b; font-size:1.1rem;">[뉴스 제목]</h3>
       <p style="color:#475569; font-size:0.95rem; margin-bottom:10px;">[LLM이 작성한 핵심 한 줄 요약 내용을 여기에 먼저 작성하세요]</p>
       <details data-filepath="[경로]">
         <summary style="cursor:pointer; font-weight:bold; color:#4f46e5; margin-top:10px;">▼ 본문 전체 보기 ▼</summary>
         <a href="[링크]" target="_blank" style="color:#059669; font-weight:bold; display:block; margin-top:10px;">🔗 원본 기사 사이트로 이동</a>
       </details>
     </div>
     ```
5. 아코디언 내부에는 원본 사이트로 이동할 수 있는 외부 링크만 포함하고, 본문 내용은 절대 요약하거나 넣지 마세요 (JavaScript가 동적으로 로딩합니다).
6. 전체 레이아웃과 카드 디자인에 반드시 'Glassmorphism(글래스모피즘)' 스타일을 강력하게 적용하세요.

출력은 오직 ```html ``` 마크다운 블록 안에 유효한 HTML/CSS 코드만 반환하세요. 다른 군더더기 말은 절대 포함하지 마세요.

[최근 7일 치 요약 데이터]
{safe_data}
"""

    print("[Briefing Builder] Requesting LLM for HTML generation...")
    response = await llm.ainvoke([SystemMessage(content=prompt)])
    
    html_content = response.content.strip()
    if html_content.startswith("```html"):
        html_content = html_content[7:]
    if html_content.endswith("```"):
        html_content = html_content[:-3]
        
    return html_content.strip()
