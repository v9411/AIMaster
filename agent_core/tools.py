import os
from pathlib import Path
from datetime import datetime, timedelta
from typing import List, Dict, Any
from langchain_core.tools import tool
from langchain_community.vectorstores import Chroma
from langchain_openai import AzureOpenAIEmbeddings
from dotenv import load_dotenv

load_dotenv()

CHROMA_DB_DIR = os.getenv("CHROMA_DB_DIR", "../wiki_builder/chroma_db")
WIKI_DIR = Path(os.getenv("WIKI_OUTPUT_DIR", "../wiki_builder/wiki_data")).resolve()

# Initialize embeddings
embeddings = AzureOpenAIEmbeddings(
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    api_version=os.getenv("OPENAI_API_VERSION"),
    model="text-embedding-3-small"
)

# Initialize ChromaDB connection (Read-only mode effectively)
vector_store = Chroma(
    collection_name="sk_innovation_wiki",
    embedding_function=embeddings,
    persist_directory=CHROMA_DB_DIR
)


def get_daily_briefing_data() -> str:
    """
    Reads all markdown files from the wiki_data directory that were modified
    in the last 24-48 hours. Returns the combined text content.
    Used for the Daily Briefing Track without going through Vector DB similarity search.
    """
    if not WIKI_DIR.exists():
        return "수집된 크롤링 데이터가 없습니다."

    now = datetime.now()
    # 실제 작성일이 최근 이틀 이내인 글만 가져옵니다.
    cutoff_date_str = (now - timedelta(days=2)).strftime("%Y-%m-%d")
    
    # I/O 최적화를 위해 최근 7일 내에 크롤러가 건드린 파일만 검사
    file_cutoff = now - timedelta(days=7)
    
    combined_docs = []
    
    import re
    # Iterate through all .md files in the wiki directory
    for md_file in WIKI_DIR.rglob("*.md"):
        mtime = datetime.fromtimestamp(md_file.stat().st_mtime)
        if mtime >= file_cutoff:
            try:
                content = md_file.read_text(encoding="utf-8")
                
                # 본문에 파싱된 실제 작성일(일자) 추출
                date_match = re.search(r'\*\*일자\*\*:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})', content[:1000])
                article_date = date_match.group(1) if date_match else "1970-01-01"
                
                # 실제 작성일이 오늘/어제인 게시글만 브리핑에 포함
                if article_date >= cutoff_date_str:
                    # 파일이 많을 수 있으므로 한도 초과 방지를 위해 파일당 1000자로 제한
                    if len(content) > 1000:
                        content = content[:1000] + "\n...[길이 제한으로 생략]..."
                    combined_docs.append(f"--- [파일: {md_file.name}] ---\n{content}\n")
            except Exception as e:
                print(f"[Tools] Error reading {md_file.name}: {e}")
                
    if not combined_docs:
        return "최근 24시간 내에 수집된 신규 문서가 없습니다."
        
    return "\n".join(combined_docs)


@tool
def search_wiki_vector(query: str, top_k: int = 5) -> str:
    """
    Search the LLM Wiki (ChromaDB) for documents related to the specific query.
    Use this to find historical data, past assembly records, and global policies.
    """
    try:
        docs = vector_store.similarity_search(query, k=top_k)
        if not docs:
            return "검색 결과가 없습니다."
            
        results = []
        for i, doc in enumerate(docs):
            source = doc.metadata.get('config_name', 'Unknown')
            date = doc.metadata.get('date', 'Unknown')
            results.append(f"[결과 {i+1}] 출처: {source} | 일자: {date}\n내용: {doc.page_content}\n")
            
        return "\n".join(results)
    except Exception as e:
        return f"벡터 검색 중 오류 발생: {str(e)}"
