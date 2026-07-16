from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel
import asyncio
import logging
from pathlib import Path

from crawler_app.config_store import config_name_to_path
from crawler_app.logging_utils import configure_logger, log_result
from crawlers.configurable_crawler import ConfigurableCrawler

agent_router = APIRouter(prefix="/agent", tags=["Agent"])
BASE_DIR = Path(__file__).resolve().parent.parent
LOG_DIR = BASE_DIR / "logs"

class CrawlResponse(BaseModel):
    status: str
    message: str
    run_id: str | None = None

def _run_crawler_task(config_name: str):
    config_path = config_name_to_path(config_name)
    logger = configure_logger(LOG_DIR)
    logger.info("Agent triggered run started | config=%s | config_path=%s", config_name, config_path)
    
    try:
        crawler = ConfigurableCrawler(config_path=config_path)
        result = crawler.crawl()
        log_result(LOG_DIR, result)
        logger.info(
            "Agent run finished | config=%s | success=%s | items=%s",
            config_name, result.success, result.items_count
        )
    except Exception as e:
        logger.error(f"Agent run failed | config={config_name} | error={e}")

@agent_router.post("/run/{config_name}", response_model=CrawlResponse)
async def trigger_crawl(config_name: str, background_tasks: BackgroundTasks):
    """
    Trigger a crawler execution via AI Agent on-demand.
    Runs in the background to avoid blocking the agent.
    """
    background_tasks.add_task(_run_crawler_task, config_name)
    return CrawlResponse(
        status="accepted",
        message=f"Crawling job for '{config_name}' has been started in the background."
    )
