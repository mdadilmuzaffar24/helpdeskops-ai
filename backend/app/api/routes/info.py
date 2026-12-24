"""Non-sensitive platform metadata endpoint."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.health import PlatformInfoResponse

router = APIRouter(tags=["platform"])


@router.get("/info", response_model=PlatformInfoResponse)
async def platform_info(settings: Settings = Depends(get_settings)) -> PlatformInfoResponse:
    """Return static runtime metadata for HelpDeskOps AI."""
    return PlatformInfoResponse(
        name=settings.app_name,
        version=settings.app_version,
        phase=settings.app_phase,
        environment=settings.environment,
        active_services=["frontend", "backend", "postgres", "qdrant"],
        planned_modules=[
            "RAG & Policy Knowledge Engine (Phase 2)",
            "LangGraph Agentic Orchestration & Guardrails (Phase 3)",
            "MCP Integrations & Employee Workflows (Phase 3)",
            "Voice Interface via Groq Whisper STT (Phase 4)",
            "End-to-End Testing & Deployment (Phase 5)",
        ],
    )
