"""FastAPI application entrypoint and factory."""

import logging
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.api.routes.voice import get_voice_service
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.services.knowledge_service import get_knowledge_service

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Emit lifecycle logs on startup and clean up external clients on shutdown."""
    settings = get_settings()
    logger.info(
        "Starting %s v%s (%s, env=%s)",
        settings.app_name,
        settings.app_version,
        settings.app_phase,
        settings.environment,
    )
    yield
    await get_knowledge_service().close()
    await get_voice_service().close()
    logger.info("Shutting down %s", settings.app_name)


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application instance."""
    settings = get_settings()
    configure_logging(settings.log_level)

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Intelligent Enterprise HR & IT Service Desk Platform — Phase 3 Agentic AI, MCP & Guardrails API",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    application.include_router(api_router)

    @application.get("/", tags=["root"])
    async def root() -> dict[str, object]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "phase": settings.app_phase,
            "links": {
                "liveness": "/health/live",
                "readiness": "/health/ready",
                "info": "/api/v1/info",
                "knowledge_stats": "/api/v1/knowledge/stats",
                "knowledge_documents": "/api/v1/knowledge/documents",
                "knowledge_search": "/api/v1/knowledge/search",
                "knowledge_ask": "/api/v1/knowledge/ask",
                "agent_chat": "/api/v1/agent/chat",
                "agent_stats": "/api/v1/agent/stats",
                "employee_me": "/api/v1/employee/me",
                "tickets": "/api/v1/tickets",
                "docs": "/docs",
            },
        }

    return application


app = create_app()
