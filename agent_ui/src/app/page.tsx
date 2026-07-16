'use client';
import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { createRoot } from 'react-dom/client';

type WikiFile = { id: string; name: string; category: string; source: string; date: string };

export default function AgentDashboard() {
  const [currentView, setCurrentView] = useState<'chat' | 'wiki' | 'briefing'>('chat');
  
  // Briefing state
  const [briefingHtml, setBriefingHtml] = useState<string | null>(null);
  const [isBriefingLoading, setIsBriefingLoading] = useState(false);
  const [briefingDate, setBriefingDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  const [briefingProgress, setBriefingProgress] = useState<string>('초기화 중...');
  const [briefingList, setBriefingList] = useState<any[]>([]);
  const [selectedBriefingId, setSelectedBriefingId] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState<string>('');

  // Fetch list of briefings for the selected date
  useEffect(() => {
    if (currentView === 'briefing') {
      fetch(`http://localhost:8001/api/briefing/list/${briefingDate}`)
        .then(res => res.json())
        .then(data => {
          setBriefingList(data.briefings || []);
          if (data.briefings && data.briefings.length > 0) {
            setSelectedBriefingId(data.briefings[0].id);
          } else {
            setSelectedBriefingId(null);
            setBriefingHtml(null);
          }
        })
        .catch(e => console.error("Error fetching briefing list:", e));
    }
  }, [currentView, briefingDate]);

  // Load selected briefing content
  useEffect(() => {
    if (selectedBriefingId) {
      setBriefingHtml(null); // Show empty or loading while fetching
      fetch(`http://localhost:8001/api/briefing/view/${selectedBriefingId}`)
        .then(res => res.json())
        .then(data => {
          setBriefingHtml(data.html || "<div style='padding:40px; text-align:center;'>내용이 없습니다.</div>");
        })
        .catch(e => console.error("Error fetching briefing content:", e));
    }
  }, [selectedBriefingId]);

  const generateBriefing = () => {
    if (isBriefingLoading) return;
    
    setIsBriefingLoading(true);
    setBriefingProgress('📂 데이터 수집 및 하이브리드 필터링 진행 중... (1/3)');
    const timer1 = setTimeout(() => setBriefingProgress('🧠 GPT-5.4 모델 추론 및 전략 요약 중... (2/3)'), 10000);
    const timer2 = setTimeout(() => setBriefingProgress('🎨 글래스모피즘 뉴스페이퍼 HTML 렌더링 중... (3/3)'), 35000);
    const timer3 = setTimeout(() => setBriefingProgress('⏳ 데이터 양이 많아 시간이 조금 더 소요되고 있습니다. 잠시만 기다려주세요...'), 90000);

    fetch('http://localhost:8001/api/briefing/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: briefingDate, custom_prompt: customPrompt })
    })
      .then(res => res.json())
      .then(data => {
        clearTimeout(timer1); clearTimeout(timer2); clearTimeout(timer3);
        setIsBriefingLoading(false);
        if (data.id) {
          setBriefingList(prev => [{ id: data.id, created_at: "방금 생성됨", custom_prompt: customPrompt }, ...prev]);
          setSelectedBriefingId(data.id);
          setBriefingHtml(data.html);
          setCustomPrompt('');
        } else {
          alert('생성 실패: ' + (data.error || '알 수 없는 오류'));
        }
      })
      .catch(() => {
        clearTimeout(timer1); clearTimeout(timer2); clearTimeout(timer3);
        setIsBriefingLoading(false);
        alert('백엔드 서버에 연결할 수 없습니다.');
      });
  };

  const changeBriefingDate = (offset: number) => {
    setBriefingDate(prev => {
      const d = new Date(prev);
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    setBriefingHtml(null);
    setSelectedBriefingId(null);
  };

  // Chat state
  const [sessionId, setSessionId] = useState<string>('');
  const [pastSessions, setPastSessions] = useState<{id: string, title: string, first_query: string}[]>([]);
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<{ role: string; content: string; route?: string }>([
    { role: 'assistant', content: '안녕하세요. SK이노베이션 대외 커뮤니케이션 전략 AI Agent입니다. 오늘 확인하고 싶은 이슈나 필요한 전략 기획이 있으신가요?', route: 'System' }
  ]);
  const [loading, setLoading] = useState(false);

  const fetchSessions = async () => {
    try {
      const res = await fetch('http://localhost:8001/chat/sessions');
      const data = await res.json();
      setPastSessions(data.sessions || []);
    } catch(e) {}
  };

  const loadSession = async (id: string) => {
    if (!id) return;
    try {
      const res = await fetch(`http://localhost:8001/chat/history/${id}`);
      const data = await res.json();
      if (data.messages && data.messages.length > 0) {
        setSessionId(id);
        setMessages(data.messages);
      }
    } catch(e) {}
  };

  const startNewSession = () => {
    setSessionId(Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15));
    setMessages([
      { role: 'assistant', content: '안녕하세요. 새 대화를 시작합니다. 오늘 확인하고 싶은 이슈나 필요한 전략 기획이 있으신가요?', route: 'System' }
    ]);
    fetchSessions();
  };

  const handleRenameSession = async () => {
    const session = pastSessions.find(s => s.id === sessionId);
    const newTitle = prompt("새로운 대화 이름을 입력하세요:", session?.title || '');
    if (newTitle !== null && newTitle.trim() !== '') {
      try {
        await fetch(`http://localhost:8001/chat/sessions/${sessionId}/title`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: newTitle.trim() })
        });
        fetchSessions();
      } catch(e) {}
    }
  };

  const handleDeleteSession = async () => {
    if (!sessionId) return;
    const confirmDelete = window.confirm("정말 이 대화를 삭제하시겠습니까? (삭제 후에는 복구할 수 없습니다.)");
    if (confirmDelete) {
      try {
        await fetch(`http://localhost:8001/chat/sessions/${sessionId}`, {
          method: 'DELETE'
        });
        startNewSession();
      } catch(e) {}
    }
  };

  // Generate unique session ID on mount
  useEffect(() => {
    if (!sessionId) {
      setSessionId(Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15));
    }
    fetchSessions();
  }, [sessionId]);

  // Wiki state
  const [wikis, setWikis] = useState<WikiFile[]>([]);
  const [wikiTab, setWikiTab] = useState<'assembly' | 'crawler'>('assembly');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWikiId, setSelectedWikiId] = useState<string | null>(null);
  const [selectedWikiContent, setSelectedWikiContent] = useState<string | null>(null);
  const [editingWikiContent, setEditingWikiContent] = useState<string | null>(null);

  const fetchWikis = async () => {
    try {
      const res = await fetch('http://localhost:8001/api/wikis');
      const data = await res.json();
      setWikis(data.wikis || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (currentView === 'wiki') {
      fetchWikis();
    }
  }, [currentView]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    const userMsg = { role: 'user', content: query };
    setMessages((prev) => [...prev, userMsg]);
    setQuery('');
    setLoading(true);

    try {
      const response = await fetch('http://localhost:8001/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query, session_id: sessionId || 'default_session' })
      });
      
      if (!response.body) throw new Error('No response body');
      
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      
      // 텅 빈 AI 메시지를 먼저 추가 (여기에 스트리밍으로 내용이 채워짐)
      setMessages((prev) => [...prev, { role: 'assistant', content: '', route: '분석 시작...' }]);
      setLoading(false); // 스트리밍이 시작되면 로딩바 대신 글자가 타이핑됨

      let done = false;
      let buffer = '';
      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || ''; // 마지막 불완전한 조각은 버퍼에 남김
          
          for (const part of parts) {
            const line = part.trim();
            if (line.startsWith('data: ')) {
              const dataStr = line.slice(6);
              try {
                const data = JSON.parse(dataStr);
                if (data.type === 'stage') {
                  setMessages(prev => {
                    const newMsg = [...prev];
                    const last = { ...newMsg[newMsg.length - 1] };
                    last.route = data.content;
                    newMsg[newMsg.length - 1] = last;
                    return newMsg;
                  });
                } else if (data.type === 'token') {
                  setMessages(prev => {
                    const newMsg = [...prev];
                    const last = { ...newMsg[newMsg.length - 1] };
                    last.content = last.content + data.content;
                    newMsg[newMsg.length - 1] = last;
                    return newMsg;
                  });
                } else if (data.type === 'tool') {
                  setMessages(prev => {
                    const newMsg = [...prev];
                    const last = { ...newMsg[newMsg.length - 1] };
                    last.content = last.content + `\n> 🔍 ${data.content}\n\n`;
                    newMsg[newMsg.length - 1] = last;
                    return newMsg;
                  });
                } else if (data.type === 'done') {
                  setMessages(prev => {
                    const newMsg = [...prev];
                    const last = { ...newMsg[newMsg.length - 1] };
                    last.route = '답변 완료';
                    newMsg[newMsg.length - 1] = last;
                    return newMsg;
                  });
                }
              } catch (e) {}
            }
          }
        }
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Agent 서버 연결에 실패했습니다. 백엔드가 구동 중인지 확인해 주세요.' }
      ]);
      setLoading(false);
    }
  };

  const viewWikiContent = async (id: string) => {
    try {
      const res = await fetch(`http://localhost:8001/api/wikis/content?filepath=${encodeURIComponent(id)}`);
      const data = await res.json();
      setSelectedWikiId(id);
      setSelectedWikiContent(data.content || '내용이 없습니다.');
      setEditingWikiContent(null);
    } catch (e) {
      setSelectedWikiContent('에러 발생');
    }
  };

  const saveWikiContent = async () => {
    if (!selectedWikiId || editingWikiContent === null) return;
    try {
      const res = await fetch(`http://localhost:8001/api/wikis/content?filepath=${encodeURIComponent(selectedWikiId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editingWikiContent })
      });
      if (res.ok) {
        setSelectedWikiContent(editingWikiContent);
        setEditingWikiContent(null);
        alert('Wiki 내용이 성공적으로 수정되었습니다.\n\n주의: AI가 생성한 Wiki의 경우, 원본(회의록 파싱 또는 크롤러 결과)이 갱신되면 수정한 내용이 다시 덮어씌워질 수 있습니다.');
      } else {
        alert('수정에 실패했습니다.');
      }
    } catch (e) {
      alert('오류가 발생했습니다.');
    }
  };

  const deleteWiki = async () => {
    if (!selectedWikiId) return;
    if (!confirm('정말 이 Wiki 문서를 삭제하시겠습니까?')) return;
    try {
      const res = await fetch(`http://localhost:8001/api/wikis/content?filepath=${encodeURIComponent(selectedWikiId)}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setSelectedWikiId(null);
        setSelectedWikiContent(null);
        setEditingWikiContent(null);
        fetchWikis();
        alert('삭제되었습니다.');
      } else {
        alert('삭제에 실패했습니다.');
      }
    } catch (e) {
      alert('오류가 발생했습니다.');
    }
  };

  const handleBriefingClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    
    // Check if clicked element is a summary tag
    if (target.tagName === 'SUMMARY' || target.closest('summary')) {
      const summary = target.tagName === 'SUMMARY' ? target : target.closest('summary');
      const details = summary?.parentElement as HTMLDetailsElement;
      
      if (details && details.hasAttribute('data-filepath') && !details.hasAttribute('data-loaded')) {
        const filepath = details.getAttribute('data-filepath');
        if (filepath && filepath !== '[경로]' && filepath !== 'null' && filepath.trim() !== '') {
          try {
            // Fetch raw markdown/text content
            const res = await fetch(`http://localhost:8001/api/wikis/content?filepath=${encodeURIComponent(filepath)}`);
            const data = await res.json();
            
            if (data.content) {
              // Inject full content box
              const contentDiv = document.createElement('div');
              contentDiv.style.marginTop = '15px';
              contentDiv.style.padding = '15px';
              contentDiv.style.background = 'rgba(0, 0, 0, 0.03)';
              contentDiv.style.borderLeft = '4px solid #4f46e5';
              contentDiv.style.borderRadius = '0 8px 8px 0';
              contentDiv.style.whiteSpace = 'pre-wrap';
              contentDiv.style.fontSize = '0.9rem';
              contentDiv.style.maxHeight = '300px';
              contentDiv.style.overflowY = 'auto';
              contentDiv.style.color = '#334155';
              contentDiv.style.lineHeight = '1.6';
              contentDiv.className = 'markdown-content';
              
              details.appendChild(contentDiv);
              details.setAttribute('data-loaded', 'true');
              
              const root = createRoot(contentDiv);
              root.render(<ReactMarkdown remarkPlugins={[remarkGfm]}>{data.content}</ReactMarkdown>);
            } else {
              // Handle "File not found" gracefully
              details.setAttribute('data-loaded', 'true');
              console.warn("No content found for filepath:", filepath);
            }
          } catch (err) {
            console.error("Content fetch error:", err);
          }
        } else {
          // If filepath is invalid or missing, mark as loaded so we don't keep trying
          details.setAttribute('data-loaded', 'true');
        }
      }
    }
  };

  const filteredWikis = wikis.filter(w => 
    w.category === wikiTab && 
    (w.name.includes(searchQuery) || w.source.includes(searchQuery))
  );

  const sortedGroupedWikis = React.useMemo(() => {
    const groups: Record<string, typeof wikis> = {};
    filteredWikis.forEach(w => {
      if (!groups[w.source]) groups[w.source] = [];
      groups[w.source].push(w);
    });

    // 그룹 내 항목들을 날짜 내림차순 정렬
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => b.date.localeCompare(a.date));
    });

    // 그룹 자체도 해당 그룹의 '가장 최신 날짜'를 기준으로 내림차순 정렬
    const entries = Object.entries(groups).map(([source, items]) => ({
      source,
      items,
      latestDate: items.length > 0 ? items[0].date : ""
    }));

    entries.sort((a, b) => b.latestDate.localeCompare(a.latestDate));
    return entries;
  }, [filteredWikis]);

  // Date helper functions for Briefing navigation
  const getDisplayDate = (dateStr: string, offset: number) => {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + offset);
    return `${d.getMonth() + 1}-${d.getDate()}`;
  };
  const getFullDateStr = (dateStr: string, offset: number) => {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const isNextDisabled = isBriefingLoading || getFullDateStr(briefingDate, 1) > todayStr;

  return (
    <div className="dashboard-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-copy">
            <strong>Comm Strategy AI</strong>
            <span>SK Innovation Agent</span>
          </div>
        </div>
        <nav className="nav">
          <button className={`nav-item ${currentView === 'chat' ? 'active' : ''}`} onClick={() => setCurrentView('chat')}>
            <span className="nav-icon">💬</span>
            <span>전략 기획 (Chat)</span>
          </button>
          <button className={`nav-item ${currentView === 'wiki' ? 'active' : ''}`} onClick={() => { setCurrentView('wiki'); setSelectedWikiContent(null); }}>
            <span className="nav-icon">📚</span>
            <span>Wiki 데이터베이스</span>
          </button>
          <button className={`nav-item ${currentView === 'briefing' ? 'active' : ''}`} onClick={() => setCurrentView('briefing')}>
            <span className="nav-icon">📊</span>
            <span>일일 동향 브리핑</span>
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="content-shell">
        <header className="topbar">
          <div className="topbar-left">
            <div className="title-row">
              <strong>Comm Strategy Agent</strong>
              <span className="badge blue">Beta</span>
            </div>
          </div>
          <div className="topbar-right">
            <div className="account-chip">
              <div className="account-avatar">AI</div>
              <span>Strategist</span>
            </div>
          </div>
        </header>

        <div className="workspace">
          {currentView === 'chat' && (
            <div className="main-panel panel-card" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 100px)' }}>
              <div className="panel-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="panel-title">전략 기획 어시스턴트</div>
                  <div className="panel-subtitle">국회 모니터링 및 크롤링 데이터를 기반으로 커뮤니케이션 전략을 도출합니다.</div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select 
                    className="input" 
                    value={sessionId} 
                    onChange={(e) => loadSession(e.target.value)}
                    style={{ minWidth: '200px', height: '36px', fontSize: '13px', maxWidth: '300px', textOverflow: 'ellipsis' }}
                  >
                    {!pastSessions.find(s => s.id === sessionId) && (
                      <option value={sessionId}>새 대화 시작하기</option>
                    )}
                    {pastSessions.map(s => {
                      let displayName = s.title || s.first_query;
                      if (displayName && displayName.length > 20) displayName = displayName.substring(0, 20) + '...';
                      if (!displayName) displayName = s.id.substring(0, 6);
                      return <option key={s.id} value={s.id}>{s.id === sessionId ? '현재 대화: ' : ''}{displayName}</option>
                    })}
                  </select>
                  <button className="button secondary" onClick={handleRenameSession} title="대화 이름 변경">✏️</button>
                  <button className="button secondary" onClick={handleDeleteSession} title="대화 삭제" style={{ color: '#ef4444' }}>🗑️</button>
                  <button className="button secondary" onClick={startNewSession}>New</button>
                </div>
              </div>

              <div className="panel-body" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {messages.map((msg, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                    <div className={`message ${msg.role === 'user' ? 'success' : ''}`} style={{ maxWidth: '80%', background: msg.role === 'user' ? 'rgba(59, 130, 246, 0.1)' : '#f8fafc', borderColor: msg.role === 'user' ? '#93c5fd' : '#e2e8f0', color: '#1e293b' }}>
                      <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '4px', color: msg.role === 'user' ? '#1d4ed8' : '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>{msg.role === 'user' ? '사용자' : 'AI 전략가'}</span>
                        {msg.route && msg.role === 'assistant' && (
                          <span className={`badge ${['DailyBriefing','Researcher','Strategist','ToolNode'].includes(msg.route) ? 'green' : 'gray'}`} style={{ height: '20px', fontSize: '10px', padding: '0 8px' }}>
                            {msg.route === 'Supervisor' ? '🤔 의도 분석 중...' :
                             msg.route === 'DailyBriefing' ? '📊 일일 동향 요약 중...' :
                             msg.route === 'Researcher' ? '📚 전문 자료 검색 중...' :
                             msg.route === 'ToolNode' ? '🔍 벡터 DB 탐색 중...' :
                             msg.route === 'Strategist' ? '💡 전략 보고서 작성 중...' :
                             msg.route === 'DirectAnswer' ? '🤖 일반 답변 모드' : `🔄 ${msg.route}`}
                          </span>
                        )}
                      </div>
                      <div className="markdown-content" style={{ lineHeight: '1.6', fontSize: '14px' }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                ))}
                {loading && (
                  <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                    <div className="message" style={{ background: '#f8fafc', color: '#64748b' }}>AI가 정보를 분석하고 있습니다...</div>
                  </div>
                )}
              </div>

              <div style={{ padding: '16px', borderTop: '1px solid var(--line-strong)' }}>
                <form onSubmit={handleSend} style={{ display: 'flex', gap: '12px' }}>
                  <input 
                    className="input" 
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="예: 이번 주 EU 환경 규제 동향을 요약하고, SK이노베이션의 대응 메시지를 작성해줘."
                    disabled={loading}
                  />
                  <button type="submit" className="button primary" disabled={loading || !query.trim()}>
                    전송
                  </button>
                </form>
              </div>
            </div>
          )}

          {currentView === 'wiki' && (
            <div className="split-grid" style={{ height: 'calc(100vh - 100px)' }}>
              {/* Left Panel: Wiki List */}
              <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <div className="panel-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
                  <div className="panel-title">실시간 Wiki 데이터베이스</div>
                  
                  {/* Tabs & Search */}
                  <div style={{ display: 'flex', gap: '12px', width: '100%', alignItems: 'center' }}>
                    <div className="button-row">
                      <button 
                        className={`button ${wikiTab === 'assembly' ? 'primary' : 'secondary'}`} 
                        onClick={() => { setWikiTab('assembly'); setSelectedWikiContent(null); }}
                      >
                        🏛️ 국회 데이터
                      </button>
                      <button 
                        className={`button ${wikiTab === 'crawler' ? 'primary' : 'secondary'}`} 
                        onClick={() => { setWikiTab('crawler'); setSelectedWikiContent(null); }}
                      >
                        🌐 크롤러 데이터
                      </button>
                    </div>
                    <div style={{ flex: 1 }}>
                      <input 
                        className="input" 
                        placeholder="제목 또는 출처 검색..." 
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                    </div>
                    <button className="button secondary" onClick={fetchWikis}>새로고침</button>
                  </div>
                </div>

                <div className="panel-body" style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
                  {sortedGroupedWikis.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '30px' }} className="muted">데이터가 없습니다.</div>
                  ) : (
                    sortedGroupedWikis.map(({ source, items }) => (
                      <details key={source} style={{ marginBottom: '10px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                        <summary style={{ padding: '12px 16px', background: '#f8fafc', cursor: 'pointer', fontWeight: 'bold', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span><span className="badge gray">{source}</span></span>
                          <span className="muted" style={{ fontSize: '0.85rem' }}>{items.length}건 ▼</span>
                        </summary>
                        <div style={{ padding: '0', borderTop: '1px solid #e2e8f0' }}>
                          <table className="data-table" style={{ margin: 0, border: 'none' }}>
                            <tbody>
                              {items.map(w => (
                                <tr key={w.id} onClick={() => viewWikiContent(w.id)} style={{ cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ width: '75%', fontWeight: '500' }}>{w.name}</td>
                                  <td className="muted" style={{ width: '25%', textAlign: 'right', fontSize: '0.85rem' }}>{w.date}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    ))
                  )}
                </div>
              </div>

              {/* Right Panel: Wiki Viewer */}
              <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <div className="panel-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="panel-title">문서 뷰어</div>
                  {selectedWikiId && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {editingWikiContent !== null ? (
                        <>
                          <button className="button secondary" onClick={() => setEditingWikiContent(null)}>취소</button>
                          <button className="button primary" onClick={saveWikiContent}>저장</button>
                        </>
                      ) : (
                        <>
                          <button className="button secondary" onClick={() => setEditingWikiContent(selectedWikiContent || '')}>수정</button>
                          <button className="button secondary" style={{ color: '#ef4444' }} onClick={deleteWiki}>삭제</button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div className="panel-body" style={{ flex: 1, overflowY: 'auto', background: '#f8fafc', padding: editingWikiContent !== null ? '0' : '10px' }}>
                  {selectedWikiContent ? (
                    editingWikiContent !== null ? (
                      <textarea
                        style={{ width: '100%', height: '100%', padding: '15px', border: 'none', resize: 'none', fontSize: '14px', fontFamily: 'monospace', lineHeight: '1.6', outline: 'none' }}
                        value={editingWikiContent}
                        onChange={(e) => setEditingWikiContent(e.target.value)}
                      />
                    ) : (
                      <div className="markdown-content" style={{ fontSize: '14px', lineHeight: '1.6' }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedWikiContent}</ReactMarkdown>
                      </div>
                    )
                  ) : (
                    <div className="status-panel">
                      <div className="status muted">
                        <strong>문서를 선택해주세요</strong>
                        <span>좌측 리스트에서 열람할 Wiki 파일을 클릭하세요.</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {currentView === 'briefing' && (
            <div className="panel-card" style={{ height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column' }}>
              <div className="panel-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="panel-title">일일 동향 브리핑 (Newspaper)</div>
                  <div className="panel-subtitle">최근 7일간의 수집 데이터를 바탕으로 AI가 생성한 맞춤형 전략 보고서입니다.</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  <button className="button secondary" onClick={() => changeBriefingDate(-1)} disabled={isBriefingLoading}>◀ 전날 ({getDisplayDate(briefingDate, -1)})</button>
                  <span style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{briefingDate}</span>
                  <button className="button secondary" onClick={() => changeBriefingDate(1)} disabled={isNextDisabled}>다음날 ({getDisplayDate(briefingDate, 1)}) ▶</button>
                </div>
              </div>
              <div className="panel-body" style={{ flex: 1, display: 'flex', overflow: 'hidden', background: '#f8fafc', padding: '0' }}>
                
                {/* Left side: List and Generator */}
                <div style={{ width: '320px', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', background: '#fff' }}>
                  <div style={{ padding: '15px', borderBottom: '1px solid #e2e8f0' }}>
                    <div style={{ fontWeight: 'bold', marginBottom: '10px' }}>새 브리핑 생성</div>
                    <textarea 
                      className="input" 
                      style={{ minHeight: '80px', marginBottom: '10px', resize: 'none' }}
                      placeholder="특정 국가, 핵심 키워드, 강조하고 싶은 관점 등 특별 지시사항을 입력하세요..."
                      value={customPrompt}
                      onChange={e => setCustomPrompt(e.target.value)}
                      disabled={isBriefingLoading}
                    />
                    <button className="button primary" style={{ width: '100%' }} onClick={generateBriefing} disabled={isBriefingLoading}>
                      {isBriefingLoading ? '생성 중...' : '브리핑 생성하기'}
                    </button>
                  </div>
                  
                  <div style={{ flex: 1, overflowY: 'auto', padding: '15px' }}>
                    <div style={{ fontWeight: 'bold', marginBottom: '10px' }}>해당 일자 생성된 브리핑</div>
                    {briefingList.length === 0 ? (
                      <div className="muted" style={{ fontSize: '0.9rem' }}>생성된 브리핑이 없습니다.</div>
                    ) : (
                      briefingList.map((item, idx) => (
                        <div 
                          key={item.id}
                          onClick={() => setSelectedBriefingId(item.id)}
                          style={{
                            padding: '12px',
                            border: `1px solid ${selectedBriefingId === item.id ? '#4f46e5' : '#e2e8f0'}`,
                            borderRadius: '8px',
                            marginBottom: '10px',
                            cursor: 'pointer',
                            background: selectedBriefingId === item.id ? '#eef2ff' : '#f8fafc'
                          }}
                        >
                          <div style={{ fontSize: '0.9rem', fontWeight: 'bold', color: '#1e293b' }}>
                            브리핑 #{briefingList.length - idx}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px' }}>
                            {item.created_at}
                          </div>
                          {item.custom_prompt && (
                            <div style={{ fontSize: '0.8rem', color: '#0ea5e9', marginTop: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              💡 {item.custom_prompt}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Right side: Viewer */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '0', position: 'relative' }}>
                  {isBriefingLoading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '16px' }}>
                      <div style={{ fontSize: '3rem', animation: 'pulse 2s infinite' }}>🖨️</div>
                      <div style={{ color: '#475569', fontWeight: 'bold', fontSize: '1.2rem' }}>신문을 발행 중입니다...</div>
                      <div style={{ color: '#0ea5e9', fontWeight: 'bold', fontSize: '1.1rem', marginTop: '10px' }}>{briefingProgress}</div>
                      <div className="muted" style={{ marginTop: '10px' }}>GPT-5.4 모델을 통해 심도 깊은 분석을 수행하므로 약 1~3분이 소요될 수 있습니다.</div>
                    </div>
                  ) : briefingHtml ? (
                    <div onClick={handleBriefingClick} dangerouslySetInnerHTML={{ __html: briefingHtml }} />
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#94a3b8', fontSize: '1.2rem' }}>
                      좌측에서 브리핑을 선택하거나 새로 생성하세요.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
