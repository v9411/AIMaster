import os
import json
import time
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
from langchain_core.documents import Document
from vector_store import vector_manager

class AssemblyReportHandler(FileSystemEventHandler):
    def __init__(self, reports_file, output_dir):
        self.reports_file = Path(reports_file)
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.processed_ids = set()
        
        # Load previously processed IDs if any exist in the output dir
        if self.output_dir.exists():
            for md_file in self.output_dir.glob("*.md"):
                # filename format: assembly_report_{id}.md
                report_id = md_file.stem.replace("assembly_report_", "")
                self.processed_ids.add(report_id)

    def on_modified(self, event):
        if Path(event.src_path).resolve() == self.reports_file.resolve():
            self._process_reports()

    def on_created(self, event):
        if Path(event.src_path).resolve() == self.reports_file.resolve():
            self._process_reports()

    def _process_reports(self):
        try:
            with open(self.reports_file, 'r', encoding='utf-8') as f:
                content = f.read().strip()
                if not content:
                    reports = []
                else:
                    reports = json.loads(content)
        except Exception as e:
            print(f"Error reading reports.json: {e}")
            return
            
        current_report_ids = set()
        for r in reports:
            if not r.get('id'): continue
            is_ai = (r.get('detectedKeyword') == "종합요약" or "[AI 요약]" in r.get('summary', ''))
            if is_ai:
                current_report_ids.add(r.get('id'))
        
        # 1. Handle Deletions
        deleted_ids = self.processed_ids - current_report_ids
        if deleted_ids:
            doc_ids_to_delete = []
            for report_id in deleted_ids:
                # Delete Markdown file
                md_path = self.output_dir / f"assembly_report_{report_id}.md"
                if md_path.exists():
                    md_path.unlink()
                # Add to VectorDB deletion list
                doc_ids_to_delete.append(f"assembly_{report_id}")
            
            vector_manager.delete_documents(doc_ids_to_delete)
            self.processed_ids.difference_update(deleted_ids)
            print(f"[Assembly Parser] Deleted {len(deleted_ids)} reports.")

        # 2. Handle Additions & Modifications
        new_docs = []
        for report in reports:
            report_id = report.get('id')
            if not report_id:
                continue
                
            # 단건 감지 제외: AI가 분석한 '종합 요약' 이거나 PDF 'AI 요약' 인 경우만 처리
            detected_keyword = report.get('detectedKeyword', '')
            summary = report.get('summary', '')
            is_ai_analysis = (detected_keyword == "종합요약" or "[AI 요약]" in summary)
            
            if not is_ai_analysis:
                continue
            
            markdown_content = self._format_markdown(report)
            md_path = self.output_dir / f"assembly_report_{report_id}.md"
            
            is_modified = False
            if md_path.exists():
                existing_content = md_path.read_text(encoding='utf-8')
                if existing_content != markdown_content:
                    is_modified = True
            
            if report_id in self.processed_ids and not is_modified:
                continue
                
            # Write new or updated content
            with open(md_path, 'w', encoding='utf-8') as f:
                f.write(markdown_content)
                
            # Create LangChain Document
            doc = Document(
                page_content=markdown_content,
                metadata={
                    "doc_id": f"assembly_{report_id}",
                    "source": "detectmeeting",
                    "type": "assembly_report",
                    "meetingId": report.get("meetingId", ""),
                    "speaker": report.get("speaker", "미상"),
                    "detectedKeyword": report.get("detectedKeyword", ""),
                    "detectedAt": report.get("detectedAt", "")
                }
            )
            new_docs.append(doc)
            self.processed_ids.add(report_id)
            if is_modified:
                print(f"[Assembly Parser] Updated report: {report_id}")
            else:
                print(f"[Assembly Parser] Processed new report: {report_id}")
            
        if new_docs:
            # Chroma add_documents will overwrite if the same ID exists
            vector_manager.add_documents(new_docs)

    def _format_markdown(self, report):
        title = report.get('title', '회의 리포트')
        keyword = report.get('detectedKeyword', 'Unknown')
        speaker = report.get('speaker', '미상')
        detected_text = report.get('detectedText', '')
        summary = report.get('summary', '')
        date = report.get('detectedAt', '')
        bullets = "\n".join([f"- {b}" for b in report.get('bulletPoints', [])])
        summary_formatted = "\n> ".join(summary.split("\n"))
        
        md = f"# 국회 모니터링 리포트: {title}\n\n"
        md += f"- **발언자**: {speaker}\n"
        md += f"- **감지 일시**: {date}\n"
        md += f"- **감지 키워드**: {keyword}\n\n"
        md += "## 🤖 AI 핵심 요약 및 의견\n"
        md += f"> {summary_formatted}\n\n"
        md += "## 📝 감지된 발언 원문\n"
        md += f'"{detected_text}"\n\n'
        md += "## 🔍 관련 주변 문맥 (상세)\n"
        md += f"{bullets}\n"
        
        return md

def start_assembly_watchdog():
    reports_file = os.getenv("DETECT_MEETING_REPORTS_DIR", "../detectmeeting/data/reports.json")
    if Path(reports_file).is_dir(): # if dir provided instead of file
        reports_file = str(Path(reports_file) / "reports.json")
        
    output_dir = os.path.join(os.getenv("WIKI_OUTPUT_DIR", "./wiki_data"), "assembly")
    
    event_handler = AssemblyReportHandler(reports_file, output_dir)
    
    # Run initial check
    if Path(reports_file).exists():
        event_handler._process_reports()
        
    observer = Observer()
    # Watch the directory containing reports.json
    watch_dir = str(Path(reports_file).parent)
    os.makedirs(watch_dir, exist_ok=True)
    
    observer.schedule(event_handler, watch_dir, recursive=False)
    observer.start()
    print(f"Started Assembly Watchdog on {watch_dir}")
    return observer
