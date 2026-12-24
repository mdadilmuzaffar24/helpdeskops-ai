"""Liveness and readiness endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Response, status

from app.core.config import Settings, get_settings
from app.schemas.health import LivenessResponse, ReadinessResponse
from app.services.health_service import run_readiness_checks

router = APIRouter(prefix="/health", tags=["health"])


@router.get("/live", response_model=LivenessResponse, status_code=status.HTTP_200_OK)
async def liveness(settings: Settings = Depends(get_settings)) -> LivenessResponse:
    """Confirm the FastAPI process is running without querying external dependencies."""
    return LivenessResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
    )


@router.get(
    "/ready",
    response_model=ReadinessResponse,
    responses={
        status.HTTP_200_OK: {"description": "All required services are reachable"},
        status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "One or more dependencies failed"},
    },
)
async def readiness(
    response: Response,
    settings: Settings = Depends(get_settings),
) -> ReadinessResponse:
    """Verify real connectivity to PostgreSQL and Qdrant."""
    checks = await run_readiness_checks(settings)
    is_ready = all(check.status == "ok" for check in checks.values())
    if not is_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return ReadinessResponse(
        status="ready" if is_ready else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
        checks=checks,
    )
