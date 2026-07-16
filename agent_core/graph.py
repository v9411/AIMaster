import os
from typing import TypedDict, Annotated, Sequence, Union
import operator
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage, AIMessage
from langgraph.graph import StateGraph, END
from langgraph.prebuilt import ToolNode
from langchain_openai import AzureChatOpenAI
from prompts import SUPERVISOR_PROMPT, DAILY_BRIEFER_PROMPT, RESEARCHER_PROMPT, STRATEGIST_PROMPT
from tools import search_wiki_vector, get_daily_briefing_data
from dotenv import load_dotenv

load_dotenv()

# Initialize LLM
llm = AzureChatOpenAI(
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    api_version=os.getenv("OPENAI_API_VERSION"),
    azure_deployment="gpt-5.4", # Updated to gpt-5.4
    temperature=0.2,
    request_timeout=300
)

# Bind tools for Researcher
researcher_tools = [search_wiki_vector]
researcher_llm = llm.bind_tools(researcher_tools)

class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], operator.add]
    next_agent: str
    context: str # to pass explicit context between nodes

async def supervisor_node(state: AgentState):
    """Decides where to route the request."""
    # We pass the recent conversation history for routing decision
    messages = state["messages"]
    context_msgs = "\n".join([f"{msg.type}: {msg.content}" for msg in messages[-5:]])
    
    prompt = SUPERVISOR_PROMPT + f"\n\nRecent Conversation:\n{context_msgs}\n\nDecision:"
    decision = await llm.ainvoke([SystemMessage(content=prompt)])
    
    route = decision.content.strip().replace('"', '').replace("'", "")
    
    if route not in ["DailyBriefing", "Researcher", "DirectAnswer"]:
        route = "DirectAnswer"
        
    return {"next_agent": route}

async def daily_briefer_node(state: AgentState):
    """Generates a daily briefing from full document context."""
    # 1. Fetch ALL recent data
    daily_data = get_daily_briefing_data()
    
    # 2. Formulate prompt with the big context
    messages = state["messages"]
    
    # 혹시라도 파일 수가 너무 많아질 경우를 대비해 최종 길이를 200000자로 제한 (토큰 초과 방지)
    safe_data = daily_data[:200000] if len(daily_data) > 200000 else daily_data
    system_msg = SystemMessage(content=DAILY_BRIEFER_PROMPT + f"\n\n[오늘 수집된 전체 크롤링 문서]\n{safe_data}")
    
    response = await llm.ainvoke([system_msg] + list(messages))
    
    return {"messages": [AIMessage(content=response.content)]}

async def researcher_node(state: AgentState):
    """Calls search tool or generates research context."""
    messages = state["messages"]
    # Provide system prompt
    if not isinstance(messages[0], SystemMessage):
        messages = [SystemMessage(content=RESEARCHER_PROMPT)] + list(messages)
    
    # Invoke LLM with tool binding
    response = await researcher_llm.ainvoke(messages)
    
    # We return the raw AIMessage which might contain tool_calls
    return {"messages": [response]}

async def strategist_node(state: AgentState):
    """Synthesizes strategy from research context."""
    # Get all previous messages as context
    messages = state["messages"]
    
    # Inject strategist prompt at the start
    sys_msg = SystemMessage(content=STRATEGIST_PROMPT)
    
    # Summarize user query and research results
    response = await llm.ainvoke([sys_msg] + list(messages))
    
    return {"messages": [AIMessage(content=response.content)]}

async def direct_answer_node(state: AgentState):
    """Answers simple queries without tools, but aware of conversation context."""
    messages = state["messages"]
    response = await llm.ainvoke([SystemMessage(content="You are a helpful AI assistant for SK Innovation.")] + list(messages))
    return {"messages": [AIMessage(content=response.content)]}

# Function to check if we should continue tool usage or go to strategist
def should_continue_research(state: AgentState):
    last_message = state["messages"][-1]
    if last_message.tool_calls:
        return "ToolNode"
    return "Strategist"

def build_graph(checkpointer=None):
    workflow = StateGraph(AgentState)
    
    # Add nodes
    workflow.add_node("Supervisor", supervisor_node)
    workflow.add_node("DailyBriefing", daily_briefer_node)
    workflow.add_node("Researcher", researcher_node)
    workflow.add_node("ToolNode", ToolNode(researcher_tools))
    workflow.add_node("Strategist", strategist_node)
    workflow.add_node("DirectAnswer", direct_answer_node)
    
    workflow.set_entry_point("Supervisor")
    
    # Supervisor routes
    workflow.add_conditional_edges(
        "Supervisor",
        lambda x: x["next_agent"],
        {
            "DailyBriefing": "DailyBriefing",
            "Researcher": "Researcher",
            "DirectAnswer": "DirectAnswer"
        }
    )
    
    # Direct routes to END
    workflow.add_edge("DailyBriefing", END)
    workflow.add_edge("DirectAnswer", END)
    
    # Researcher routing
    workflow.add_conditional_edges(
        "Researcher",
        should_continue_research,
        {
            "ToolNode": "ToolNode",
            "Strategist": "Strategist"
        }
    )
    
    # After tool execution, go back to Researcher to evaluate tool output
    workflow.add_edge("ToolNode", "Researcher")
    
    # Strategist goes to END
    workflow.add_edge("Strategist", END)
    
    return workflow.compile(checkpointer=checkpointer)
