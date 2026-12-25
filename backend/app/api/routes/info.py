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
        active_services=[
            "frontend",
            "backend",
            "postgres",
            "qdrant",
            "rag_knowledge_engine",
            "langgraph_agent",
            "mcp_stdio_server",
        ],
        planned_modules=[
            "Enterprise SSO & Full RBAC (Future)",
            "Voice Interface via Groq Whisper STT (Phase 4)",
            "Full Service Desk Frontend Redesign (Phase 4)",
            "End-to-End Testing & Deployment Hardening (Phase 5)",
        ],
    )
