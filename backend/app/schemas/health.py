"""Schemas for health, readiness, and platform info endpoints."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class LivenessResponse(BaseModel):
    """Response payload for GET /health/live."""

    status: Literal["ok"]
    service: str
    version: str
    environment: str
    timestamp: datetime


class DependencyStatus(BaseModel):
    """Health result for an individual downstream dependency."""

    status: Literal["ok", "error"]
    latency_ms: float | None = Field(default=None, ge=0.0)
    detail: str | None = None


class ReadinessResponse(BaseModel):
    """Response payload for GET /health/ready."""

    status: Literal["ready", "degraded"]
    service: str
    version: str
    environment: str
    timestamp: datetime
    checks: dict[str, DependencyStatus]


class PlatformInfoResponse(BaseModel):
    """Response payload for GET /api/v1/info."""

    name: str
    version: str
    phase: str
    environment: str
    active_services: list[str]
    planned_modules: list[str]
