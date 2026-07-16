"""
Crawler Output Parser for LLM Wiki Builder

Reads crawlService config files to discover output directories,
then scans filter/ subdirectories for TXT files (scraped full-text content).
Excludes: naver_news, google, PDF/HWP attachments.

Data flow:
  configs/*.json → output_dir → filter/**/texts/**/*.txt → Markdown Wiki + ChromaDB
"""

import os
import json
import hashlib
import re
from pathlib import Path
from datetime import datetime
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
from langchain_core.documents import Document
from vector_store import vector_manager

# Output directories to skip (user request)
EXCLUDED_OUTPUTS = {"naver_news", "google"}

# File extensions to process
ALLOWED_EXTENSIONS = {".txt"}


def _win_long_path(p: Path) -> Path:
    """Prefix path with \\\\?\\ on Windows to support paths > 260 chars."""
    if os.name == 'nt':
        s = str(p.resolve())
        if not s.startswith("\\\\?\\"):
            return Path("\\\\?\\" + s)
    return p


def _safe_read_text(filepath: Path, encoding="utf-8") -> str:
    """Read text from a file, handling Windows long paths."""
    try:
        return filepath.read_text(encoding=encoding)
    except OSError:
        return _win_long_path(filepath).read_text(encoding=encoding)


def _safe_write_text(filepath: Path, content: str, encoding="utf-8"):
    """Write text to a file, handling Windows long paths."""
    try:
        filepath.write_text(content, encoding=encoding)
    except OSError:
        _win_long_path(filepath).write_text(content, encoding=encoding)


def load_config_catalog(configs_dir: Path) -> dict:
    """
    Reads all config JSON files and builds a mapping:
      output_dir_basename -> { name, filter_terms, search_terms }
    """
    catalog = {}
    for config_file in configs_dir.glob("*.json"):
        try:
            data = json.loads(config_file.read_text(encoding="utf-8"))
            output_dir = data.get("output_dir", "")
            basename = output_dir.split("/")[-1] if "/" in output_dir else output_dir
            catalog[basename] = {
                "config_name": data.get("name", config_file.stem),
                "filter_terms": data.get("filter_terms", []),
                "search_terms": data.get("search_terms", []),
                "output_dir": output_dir,
            }
        except Exception as e:
            print(f"[Crawler Parser] Error reading config {config_file.name}: {e}")
    return catalog


def load_workflow_metadata(workflow_file: Path) -> dict:
    """
    Parses workflow_records.json to build a lookup by record_key:
      record_key -> { final_url, start_url, pub_date, extract_title }
    """
    metadata = {}
    if not workflow_file.exists():
        return metadata
    try:
        data = json.loads(workflow_file.read_text(encoding="utf-8"))
        for rec in data.get("records", []):
            record_key = rec.get("record_key")
            if record_key:
                metadata[record_key] = {
                    "final_url": rec.get("final_url", ""),
                    "start_url": rec.get("start_url", ""),
                    "pub_date": rec.get("pub_date", ""),
                    "extract_title": rec.get("extract_title", "")
                }
    except Exception as e:
        print(f"[Crawler Parser] Error reading workflow_records: {e}")
    return metadata


def file_content_hash(title: str, text: str) -> str:
    """Generate a stable short hash based on title and actual content for precise deduplication."""
    try:
        content_hash = hashlib.md5(text[:5000].encode('utf-8', errors='ignore')).hexdigest()
        raw = f"{title}:{content_hash}"
    except Exception:
        raw = f"{title}"
    return hashlib.md5(raw.encode('utf-8', errors='ignore')).hexdigest()[:12]


def extract_title_from_filename(filename: str) -> str:
    """
    TXT filenames typically look like:
      term001_item001_single_download_text_제목내용.txt
    Extract the meaningful part after the last action descriptor.
    """
    name = filename.rsplit(".", 1)[0]  # remove .txt
    # Common patterns to strip
    for prefix in ["_single_download_text_", "_single_다운로드_", "_download_text_"]:
        if prefix in name:
            name = name.split(prefix, 1)[-1]
            break
    else:
        # Fallback: remove term/item prefix
        parts = name.split("_", 4)
        if len(parts) >= 5:
            name = parts[4]
    return name.strip() or filename


def extract_date_from_text(text: str, fallback_date: str) -> str:
    """
    Attempt to extract the actual article creation date from the raw text.
    First checks the bottom of the document (last 2000 chars) for the last mentioned date,
    then checks the top of the document for the first mentioned date.
    Fallback to the provided date if no valid date is found.
    """
    import re
    
    def find_all_dates(chunk: str):
        dates = []
        for m in re.finditer(r'(202\d)[년年]\s*(\d{1,2})[월月]\s*(\d{1,2})[일日]', chunk):
            dates.append((m.start(), f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"))
        for m in re.finditer(r'(202\d)[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})', chunk):
            dates.append((m.start(), f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"))
        months = {
            'Jan': '01', 'January': '01', 'Feb': '02', 'February': '02', 'Mar': '03', 'March': '03',
            'Apr': '04', 'April': '04', 'May': '05', 'Jun': '06', 'June': '06',
            'Jul': '07', 'July': '07', 'Aug': '08', 'August': '08', 'Sep': '09', 'September': '09',
            'Oct': '10', 'October': '10', 'Nov': '11', 'November': '11', 'Dec': '12', 'December': '12'
        }
        for m in re.finditer(r'([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(202\d)', chunk):
            if m.group(1) in months:
                dates.append((m.start(), f"{m.group(3)}-{months[m.group(1)]}-{int(m.group(2)):02d}"))
        for m in re.finditer(r'(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]+)\s+(202\d)', chunk):
            if m.group(2) in months:
                dates.append((m.start(), f"{m.group(3)}-{months[m.group(2)]}-{int(m.group(1)):02d}"))
        return sorted(dates, key=lambda x: x[0])

    bottom_chunk = text[-2000:] if len(text) > 2000 else text
    dates_bottom = find_all_dates(bottom_chunk)
    if dates_bottom:
        return dates_bottom[-1][1]  # Return the last date found at the bottom
        
    top_chunk = text[:2000]
    dates_top = find_all_dates(top_chunk)
    if dates_top:
        return dates_top[0][1]  # Return the first date found at the top
            
    return fallback_date

def extract_date_from_path(filepath: Path) -> str:
    """
    TXT files are stored under .../texts/YYYYMMDD/file.txt
    Extract the date folder name if it exists.
    """
    for parent in filepath.parents:
        if parent.name.isdigit() and len(parent.name) == 8:
            try:
                dt = datetime.strptime(parent.name, "%Y%m%d")
                return dt.strftime("%Y-%m-%d")
            except ValueError:
                pass
    # Fallback to file modification time
    try:
        mtime = _win_long_path(filepath).stat().st_mtime
    except OSError:
        mtime = datetime.now().timestamp()
    return datetime.fromtimestamp(mtime).strftime("%Y-%m-%d")


def build_wiki_document(record_key: str, files: list, config_info: dict, wf_record: dict) -> tuple:
    """
    Converts a group of TXT files sharing a record_key into a Markdown wiki document.
    Returns (markdown_content, Document) tuple.
    """
    config_name = config_info["config_name"]
    base_file = files[0]
    
    # Use extract_title from JSON if available, else extract from filename
    title = wf_record.get("extract_title") or extract_title_from_filename(base_file.name)
    url = wf_record.get("final_url", "")
    
    # Merge bodies (sort ensures consistent order, body usually larger)
    body_parts = []
    for f in sorted(files):
        try:
            content = _safe_read_text(f).strip()
            if content and content not in body_parts:
                body_parts.append(content)
        except Exception:
            pass
            
    body = "\n\n".join(body_parts)
    
    date = wf_record.get("pub_date")
    if not date:
        date = extract_date_from_text(body, extract_date_from_path(base_file))
    else:
        try:
            dt = datetime.strptime(date[:16], "%a, %d %b %Y")
            parsed_pub_date = dt.strftime("%Y-%m-%d")
            date = extract_date_from_text(body, parsed_pub_date)
        except:
            date = extract_date_from_text(body, extract_date_from_path(base_file))

    # Build markdown
    md = f"# {title}\n\n"
    md += f"**출처**: {config_name}\n"
    md += f"**일자**: {date}\n"
    if url:
        md += f"**URL**: {url}\n"
    md += f"\n---\n\n"
    md += body + "\n"

    # Build LangChain Document
    doc_id = f"crawl_{file_content_hash(title, body)}"
    
    md += f"\n\n<!-- doc_id: {doc_id} -->\n"
    
    doc = Document(
        page_content=md,
        metadata={
            "doc_id": doc_id,
            "source": "crawlService",
            "type": "crawl_data",
            "config_name": config_name,
            "title": title,
            "date": date,
            "url": url,
            "original_file": str(base_file.name),
        },
    )
    return md, doc, doc_id


def process_all_outputs(configs_dir: Path, outputs_dir: Path, wiki_output_dir: Path):
    """
    One-time full scan: reads all config → output_dir → filter/ TXT files,
    generates wiki markdown files and loads into ChromaDB.
    """
    catalog = load_config_catalog(configs_dir)
    all_docs = []
    total_files = 0

    for output_folder in sorted(outputs_dir.iterdir()):
        if not output_folder.is_dir():
            continue
        if output_folder.name in EXCLUDED_OUTPUTS:
            continue

        filter_dir = output_folder / "filter"
        if not filter_dir.exists():
            continue

        # Find matching config
        config_info = catalog.get(output_folder.name, {
            "config_name": output_folder.name,
            "filter_terms": [],
            "search_terms": [],
        })

        # Load workflow metadata by record_key
        wf_metadata = {}
        for wf_file in filter_dir.rglob("workflow_records*.json"):
            wf_metadata.update(load_workflow_metadata(wf_file))

        # Find all TXT files under filter/
        txt_files = sorted(filter_dir.rglob("*.txt"))
        if not txt_files:
            continue

        # Group by record_key
        grouped_files = {}
        for txt_file in txt_files:
            record_key = txt_file.name.split('_')[0]
            if record_key not in grouped_files:
                grouped_files[record_key] = []
            grouped_files[record_key].append(txt_file)

        # Create wiki output subdirectory
        wiki_subdir = wiki_output_dir / config_info["config_name"]
        wiki_subdir.mkdir(parents=True, exist_ok=True)

        seen_docs = set()
        
        for record_key, files in grouped_files.items():
            wf_record = wf_metadata.get(record_key, {})
            
            md_content, doc, doc_id = build_wiki_document(record_key, files, config_info, wf_record)
            
            # 본문 해시 기반 완벽한 중복 제거 (이미 처리된 문서는 패스)
            if doc_id in seen_docs:
                continue
            seen_docs.add(doc_id)

            # Save markdown wiki file (중복되지 않은 깔끔한 이름으로 저장)
            safe_title = re.sub(r'[\\/*?:"<>|]', "_", doc.metadata["title"])
            safe_name = f"{doc.metadata['date']}_{safe_title[:60]}_{doc_id[-4:]}.md"
            md_path = wiki_subdir / safe_name
            
            # 파일이 이미 존재하면 중복 생성 및 임베딩을 스킵하여 비용/시간 절약
            if md_path.exists():
                continue
                
            _safe_write_text(md_path, md_content)

            all_docs.append(doc)
            total_files += 1

        print(f"[Crawler Parser] {config_info['config_name']}: {len(grouped_files)}건(그룹) 처리 완료")

    # Batch insert into ChromaDB (max 5000 per batch)
    if all_docs:
        batch_size = 5000
        for i in range(0, len(all_docs), batch_size):
            batch = all_docs[i : i + batch_size]
            vector_manager.add_documents(batch)
        print(f"[Crawler Parser] 총 {total_files}건 Wiki 생성 및 ChromaDB 적재 완료")

    return total_files


class CrawlerOutputWatcher(FileSystemEventHandler):
    """
    Watches the crawlService outputs directory for new TXT files.
    When a new TXT is created in any filter/ subdirectory,
    it processes that single file into a wiki document.
    """

    def __init__(self, configs_dir: Path, outputs_dir: Path, wiki_output_dir: Path):
        self.configs_dir = configs_dir
        self.outputs_dir = outputs_dir
        self.wiki_output_dir = wiki_output_dir
        self.catalog = load_config_catalog(configs_dir)
        self.processed_files = set()

    def on_created(self, event):
        if event.is_directory:
            return
        filepath = Path(event.src_path)
        if filepath.suffix.lower() not in ALLOWED_EXTENSIONS:
            return
        if "filter" not in str(filepath):
            return

        self._process_single_file(filepath)

    def _process_single_file(self, filepath: Path):
        if str(filepath) in self.processed_files:
            return

        # Determine which output folder this belongs to
        try:
            rel = filepath.relative_to(self.outputs_dir)
            output_name = rel.parts[0]
        except ValueError:
            return

        if output_name in EXCLUDED_OUTPUTS:
            return

        config_info = self.catalog.get(output_name, {
            "config_name": output_name,
            "filter_terms": [],
            "search_terms": [],
        })

        record_key = filepath.name.split('_')[0]
        
        # Find all sibling files sharing the same record_key
        parent_dir = filepath.parent
        sibling_files = list(parent_dir.glob(f"{record_key}_*.txt"))
        if not sibling_files:
            sibling_files = [filepath]
            
        # Find workflow metadata
        filter_dir = self.outputs_dir / output_name / "filter"
        wf_metadata = {}
        if filter_dir.exists():
            for wf_file in filter_dir.rglob("workflow_records*.json"):
                wf_metadata.update(load_workflow_metadata(wf_file))
                
        wf_record = wf_metadata.get(record_key, {})

        md_content, doc, doc_id = build_wiki_document(record_key, sibling_files, config_info, wf_record)

        wiki_subdir = self.wiki_output_dir / config_info["config_name"]
        wiki_subdir.mkdir(parents=True, exist_ok=True)

        safe_title = re.sub(r'[\\/*?:"<>|]', "_", doc.metadata["title"])
        safe_name = f"{doc.metadata['date']}_{safe_title[:60]}_{doc_id[-4:]}.md"
        md_path = wiki_subdir / safe_name
        
        # 파일이 이미 존재하면 중복 처리 안함
        if md_path.exists():
            for f in sibling_files:
                self.processed_files.add(str(f))
            return
            
        _safe_write_text(md_path, md_content)

        vector_manager.add_documents([doc])
        for f in sibling_files:
            self.processed_files.add(str(f))
        print(f"[Crawler Watcher] New wiki: {config_info['config_name']}/{safe_name}")


def start_crawler_watchdog():
    """
    1. Performs initial full scan of all existing output data
    2. Starts a watchdog to monitor for new TXT files in real-time
    """
    configs_dir = Path(os.getenv("CRAWL_SERVICE_CONFIGS_DIR", "../crawlService/configs"))
    outputs_dir = Path(os.getenv("CRAWL_SERVICE_OUTPUTS_DIR", "../crawlService/outputs"))
    wiki_output_dir = Path(os.getenv("WIKI_OUTPUT_DIR", "./wiki_data")) / "crawler"

    wiki_output_dir.mkdir(parents=True, exist_ok=True)

    # Step 1: Initial full scan
    print("[Crawler Parser] Starting initial full scan of crawl outputs...")
    total = process_all_outputs(configs_dir, outputs_dir, wiki_output_dir)
    print(f"[Crawler Parser] Initial scan complete: {total} wiki documents created")

    # Step 2: Start real-time watcher
    event_handler = CrawlerOutputWatcher(configs_dir, outputs_dir, wiki_output_dir)
    observer = Observer()
    observer.schedule(event_handler, str(outputs_dir), recursive=True)
    observer.start()
    print(f"[Crawler Parser] Started real-time watcher on {outputs_dir}")

    return observer
