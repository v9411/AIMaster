import os
import json
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from graph import build_graph
from langchain_core.messages import HumanMessage

app = FastAPI(title="Agent Core API")

# Allow CORS for Next.js UI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

@app.on_event("startup")
async def startup_event():
    async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
        await memory.conn.execute("""
            CREATE TABLE IF NOT EXISTS session_metadata (
                thread_id TEXT PRIMARY KEY,
                title TEXT,
                first_query TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await memory.conn.commit()

class ChatRequest(BaseModel):
    query: str
    session_id: str = "default_session"

class ChatResponse(BaseModel):
    response: str
    route: str = ""

@app.post("/chat", response_model=ChatResponse)
async def chat_endpoint(req: ChatRequest):
    try:
        print(f"[Agent Core] Received query: {req.query} (Session: {req.session_id})")
        
        # Initial state: append new message to the existing state
        initial_state = {
            "messages": [HumanMessage(content=req.query)],
            "next_agent": "Researcher" if "동향" in req.query or "자료" in req.query else "Strategist"
        }
        config = {"configurable": {"thread_id": req.session_id}}
        
        async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
            await memory.setup()
            workflow = build_graph(checkpointer=memory)
            # Invoke LangGraph
            result = await workflow.ainvoke(initial_state, config=config)
        
        # Extract the last message from the result
        messages = result.get("messages", [])
        if messages:
            last_message = messages[-1].content
        else:
            last_message = "No response generated."
            
        route = result.get("next_agent", "Unknown")
        return ChatResponse(response=last_message, route=route)
        
    except Exception as e:
        print(f"[Agent Core] Error: {str(e)}")
        return ChatResponse(response=f"오류가 발생했습니다: {str(e)}")

@app.post("/chat/stream")
async def chat_stream_endpoint(req: ChatRequest):
    print(f"[Agent Core] Received stream query: {req.query} (Session: {req.session_id})")
    initial_state = {
        "messages": [HumanMessage(content=req.query)],
        "next_agent": "Researcher" if "동향" in req.query or "자료" in req.query else "Strategist"
    }
    config = {"configurable": {"thread_id": req.session_id}}

    async def event_generator():
        try:
            async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
                await memory.setup()
                
                # 메타데이터가 없으면 첫 번째 질문을 저장
                await memory.conn.execute("""
                    INSERT OR IGNORE INTO session_metadata (thread_id, first_query)
                    VALUES (?, ?)
                """, (req.session_id, req.query))
                await memory.conn.commit()
                
                workflow = build_graph(checkpointer=memory)
                
                async for event in workflow.astream_events(initial_state, config=config, version="v2"):
                    kind = event["event"]
                    name = event.get("name", "")
                    
                    if kind == "on_chain_start":
                        if name == "Supervisor":
                            yield f"data: {json.dumps({'type': 'tool', 'content': 'Planning: Analyzing PR/Comm query intent... Formulating execution routing via MCP.'})}\n\n"
                            yield f"data: {json.dumps({'type': 'stage', 'content': name})}\n\n"
                        elif name == "Researcher":
                            yield f"data: {json.dumps({'type': 'tool', 'content': 'Reasoning: Information retrieval strategy formulated. Simulating context search...'})}\n\n"
                            yield f"data: {json.dumps({'type': 'stage', 'content': name})}\n\n"
                        elif name == "Strategist":
                            yield f"data: {json.dumps({'type': 'tool', 'content': 'Self-Correction: Evaluating retrieved data relevance. Synthesizing final Comm. strategy...'})}\n\n"
                            yield f"data: {json.dumps({'type': 'stage', 'content': name})}\n\n"
                        elif name in ["DailyBriefing", "ToolNode", "DirectAnswer"]:
                            yield f"data: {json.dumps({'type': 'stage', 'content': name})}\n\n"
                    elif kind == "on_tool_start":
                        input_data = event.get("data", {}).get("input", {})
                        query_arg = input_data.get("query", "")
                        query_str = f" for: '{query_arg}'" if query_arg else ""
                        yield f"data: {json.dumps({'type': 'tool', 'content': f'Executing sub-task: ToolCall({name}) - Querying Vector DB{query_str}...'})}\n\n"
                    elif kind == "on_chat_model_stream":
                        node_name = event.get("metadata", {}).get("langgraph_node", "")
                        if node_name in ["Strategist", "DirectAnswer", "DailyBriefing"]:
                            chunk = event["data"]["chunk"]
                            if chunk.content and isinstance(chunk.content, str):
                                yield f"data: {json.dumps({'type': 'token', 'content': chunk.content})}\n\n"
            
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            print(f"Stream error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'content': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/chat/sessions")
async def get_sessions():
    """Returns a list of all chat sessions with their metadata."""
    try:
        async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
            query = """
                SELECT DISTINCT c.thread_id, m.title, m.first_query 
                FROM checkpoints c
                LEFT JOIN session_metadata m ON c.thread_id = m.thread_id
                ORDER BY c.thread_id DESC
            """
            async with memory.conn.execute(query) as cursor:
                rows = await cursor.fetchall()
                sessions = []
                for r in rows:
                    if r[0] != "default_session":
                        sessions.append({
                            "id": r[0],
                            "title": r[1] or "",
                            "first_query": r[2] or ""
                        })
                return {"sessions": sessions}
    except Exception as e:
        print(f"Error fetching sessions: {e}")
        return {"sessions": []}

class RenameSessionRequest(BaseModel):
    title: str

@app.put("/chat/sessions/{session_id}/title")
async def rename_session(session_id: str, req: RenameSessionRequest):
    try:
        async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
            await memory.conn.execute("""
                INSERT INTO session_metadata (thread_id, title) VALUES (?, ?)
                ON CONFLICT(thread_id) DO UPDATE SET title=excluded.title
            """, (session_id, req.title))
            await memory.conn.commit()
        return {"success": True}
    except Exception as e:
        return {"error": str(e)}

@app.get("/chat/history/{session_id}")
async def get_chat_history(session_id: str):
    """Returns the chat history for a given session."""
    try:
        config = {"configurable": {"thread_id": session_id}}
        async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
            await memory.setup()
            workflow = build_graph(checkpointer=memory)
            state_snapshot = await workflow.aget_state(config)
            
            messages = state_snapshot.values.get("messages", [])
            formatted_messages = []
            
            for msg in messages:
                # system message나 tool message 등은 제외하고 사용자/AI 응답만 전달할 수 있습니다.
                if msg.type == "human":
                    formatted_messages.append({"role": "user", "content": msg.content})
                elif msg.type == "ai":
                    formatted_messages.append({"role": "assistant", "content": msg.content, "route": "과거 대화 기록"})
                    
            return {"messages": formatted_messages}
    except Exception as e:
        print(f"Error fetching history: {e}")
        return {"messages": []}

@app.delete("/chat/sessions/{session_id}")
async def delete_session(session_id: str):
    """Deletes a chat session entirely from the database."""
    try:
        async with AsyncSqliteSaver.from_conn_string("checkpoints.sqlite") as memory:
            await memory.conn.execute("DELETE FROM session_metadata WHERE thread_id = ?", (session_id,))
            await memory.conn.execute("DELETE FROM checkpoints WHERE thread_id = ?", (session_id,))
            await memory.conn.commit()
        return {"success": True}
    except Exception as e:
        return {"error": str(e)}

from pydantic import BaseModel
import json

class BriefingRequest(BaseModel):
    date: str
    custom_prompt: str = ""

@app.get("/api/briefing/list/{date}")
async def list_briefings(date: str):
    target_date = datetime.now().strftime("%Y-%m-%d") if date == "today" else date
    briefing_dir = Path("briefings")
    briefing_dir.mkdir(exist_ok=True)
    
    results = []
    # Find all json files starting with target_date
    for f in briefing_dir.glob(f"{target_date}_*.json"):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
            results.append({
                "id": f.stem,
                "created_at": data.get("created_at"),
                "custom_prompt": data.get("custom_prompt", "")
            })
        except:
            pass
    # Legacy support for .html
    cache_file = briefing_dir / f"{target_date}.html"
    if cache_file.exists():
        results.append({
            "id": target_date,
            "created_at": "기본 브리핑",
            "custom_prompt": ""
        })
        
    results.sort(key=lambda x: x["id"], reverse=True)
    return {"briefings": results}

@app.get("/api/briefing/view/{briefing_id}")
async def view_briefing(briefing_id: str):
    briefing_dir = Path("briefings")
    
    # Try JSON
    json_file = briefing_dir / f"{briefing_id}.json"
    if json_file.exists():
        try:
            data = json.loads(json_file.read_text(encoding="utf-8"))
            return {"html": data.get("html", "")}
        except:
            pass
            
    # Try HTML (legacy)
    html_file = briefing_dir / f"{briefing_id}.html"
    if html_file.exists():
        return {"html": html_file.read_text(encoding="utf-8")}
        
    return {"html": "<div style='padding:40px; text-align:center;'>브리핑을 찾을 수 없습니다.</div>"}

@app.post("/api/briefing/generate")
async def generate_briefing(req: BriefingRequest):
    target_date = datetime.now().strftime("%Y-%m-%d") if req.date == "today" else req.date
    
    try:
        from briefing_builder import build_newspaper_html
        html = await build_newspaper_html(target_date=target_date, custom_prompt=req.custom_prompt)
        
        timestamp = datetime.now().strftime("%H%M%S")
        briefing_id = f"{target_date}_{timestamp}"
        
        briefing_dir = Path("briefings")
        briefing_dir.mkdir(exist_ok=True)
        
        save_file = briefing_dir / f"{briefing_id}.json"
        
        data = {
            "html": html,
            "custom_prompt": req.custom_prompt,
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }
        
        save_file.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        
        return {"id": briefing_id, "html": html}
    except Exception as e:
        print(f"[API] Error generating briefing: {e}")
        return {"error": str(e)}

from pathlib import Path
from datetime import datetime

WIKI_DIR = Path(os.getenv("WIKI_OUTPUT_DIR", "../wiki_builder/wiki_data")).resolve()

@app.get("/api/wikis")
async def get_wikis():
    wikis = []
    if WIKI_DIR.exists():
        for md_file in WIKI_DIR.rglob("*.md"):
            rel_path = md_file.relative_to(WIKI_DIR)
            parts = rel_path.parts
            category = "assembly" if parts[0] == "assembly" else "crawler"
            source = parts[1] if category == "crawler" and len(parts) > 1 else parts[0]
            
            title_str = md_file.name
            date_str = ""
            try:
                with open(md_file, "r", encoding="utf-8") as f:
                    # Read first few lines to find title and date
                    for i in range(10):
                        line = f.readline().strip()
                        if not line:
                            continue
                        if line.startswith("# ") and title_str == md_file.name:
                            title_str = line.replace("# ", "").strip()
                        elif line.startswith("**일자**:"):
                            date_str = line.replace("**일자**:", "").strip()
                        if title_str != md_file.name and date_str:
                            break
            except Exception:
                pass
                
            if not date_str:
                mtime = md_file.stat().st_mtime
                date_str = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")
            
            wikis.append({
                "id": str(rel_path).replace("\\", "/"),
                "name": title_str,
                "category": category,
                "source": source,
                "date": date_str
            })
    return {"wikis": sorted(wikis, key=lambda x: x["date"], reverse=True)}

@app.get("/api/wikis/content")
async def get_wiki_content(filepath: str):
    target_path = WIKI_DIR / filepath
    # basic security check
    if not str(target_path.resolve()).startswith(str(WIKI_DIR)):
        return {"error": "Invalid path"}
        
    if target_path.exists() and target_path.is_file():
        return {"content": target_path.read_text(encoding="utf-8")}
    return {"error": "File not found"}

class WikiUpdateRequest(BaseModel):
    content: str

@app.put("/api/wikis/content")
async def update_wiki_content(filepath: str, req: WikiUpdateRequest):
    target_path = WIKI_DIR / filepath
    if not str(target_path.resolve()).startswith(str(WIKI_DIR)):
        return {"error": "Invalid path"}
        
    if target_path.exists() and target_path.is_file():
        target_path.write_text(req.content, encoding="utf-8")
        
        # VectorDB 동기화용 doc_id 찾기
        doc_id = None
        import re
        match = re.search(r'<!--\s*doc_id:\s*([^\s]+)\s*-->', req.content)
        if match:
            doc_id = match.group(1)
        elif target_path.name.startswith("assembly_report_"):
            report_id = target_path.stem.replace("assembly_report_", "")
            doc_id = f"assembly_{report_id}"
            
        if doc_id:
            try:
                from tools import vector_store
                from langchain_core.documents import Document
                
                # 기존 메타데이터 유지하며 내용 업데이트
                existing_data = vector_store.get(ids=[doc_id])
                metadata = existing_data["metadatas"][0] if existing_data and existing_data["metadatas"] else {"doc_id": doc_id}
                
                updated_doc = Document(page_content=req.content, metadata=metadata)
                vector_store.add_documents(documents=[updated_doc], ids=[doc_id])
                print(f"Updated {doc_id} in VectorDB.")
            except Exception as e:
                print(f"Error updating VectorDB: {e}")
                
        return {"success": True}
    return {"error": "File not found"}

@app.delete("/api/wikis/content")
async def delete_wiki_content(filepath: str):
    target_path = WIKI_DIR / filepath
    if not str(target_path.resolve()).startswith(str(WIKI_DIR)):
        return {"error": "Invalid path"}
        
    if target_path.exists() and target_path.is_file():
        # 추출용 doc_id 찾기 (VectorDB 동기화용)
        doc_id = None
        try:
            content = target_path.read_text(encoding="utf-8")
            import re
            match = re.search(r'<!--\s*doc_id:\s*([^\s]+)\s*-->', content)
            if match:
                doc_id = match.group(1)
            elif target_path.name.startswith("assembly_report_"):
                report_id = target_path.stem.replace("assembly_report_", "")
                doc_id = f"assembly_{report_id}"
        except Exception as e:
            print(f"Error reading doc_id for deletion: {e}")
            
        target_path.unlink()
        
        # VectorDB에서 해당 문서 즉시 삭제
        if doc_id:
            try:
                from tools import vector_store
                vector_store.delete(ids=[doc_id])
                print(f"Deleted {doc_id} from VectorDB.")
            except Exception as e:
                print(f"Error deleting from VectorDB: {e}")
                
        return {"success": True}
    return {"error": "File not found"}

from fastapi.responses import PlainTextResponse

@app.get("/api/wikis/view", response_class=PlainTextResponse)
async def view_wiki_content(filepath: str):
    target_path = WIKI_DIR / filepath
    # basic security check
    if not str(target_path.resolve()).startswith(str(WIKI_DIR)):
        return "Invalid path"
        
    if target_path.exists() and target_path.is_file():
        return target_path.read_text(encoding="utf-8")
    return "File not found"

if __name__ == "__main__":
    import uvicorn
    # Run on port 8001 to avoid conflicting with crawlService (8000) or Next.js (3001)
    uvicorn.run("api:app", host="0.0.0.0", port=8001, reload=True)
