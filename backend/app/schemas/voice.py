"""Pydantic schemas for voice agent, run history, and evaluation report endpoints."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.agent import TraceStepSchema
from app.schemas.knowledge import CitationSchema


class AgentVoiceResponse(BaseModel):
    """Response payload for POST /api/v1/agent/voice."""

    safe_transcript: str = Field(
        ...,
        description="Redacted display transcript produced after guardrails assessed the raw transcript",
    )
    transcript_redacted_categories: list[str] = Field(default_factory=list)
    run_id: str
    request_id: str
    authorized_employee_id: str
    answer: str
    status: str
    intent: str
    selected_route: str
    citations: list[CitationSchema]
    tool_result_summary: dict[str, Any] | None = None
    execution_trace: list[TraceStepSchema]
    transcription_ms: float = Field(..., ge=0.0)
    agent_processing_ms: float = Field(..., ge=0.0)
    total_processing_ms: float = Field(..., ge=0.0)
    generation_mode: str
    guardrail_outcome: str
    redacted_categories: list[str] = Field(default_factory=list)
    stt_provider: str
    stt_model: str


class AgentRunSummarySchema(BaseModel):
    """Sanitized run history summary item."""

    run_id: str
    request_id: str
    authorized_employee_id: str
    execution_status: str
    intent: str
    selected_route: str
    guardrail_outcome: str
    generation_mode: str
    processing_ms: float
    started_at: datetime
    completed_at: datetime
    tool_names: list[str] = Field(default_factory=list)


class AgentRunsListResponse(BaseModel):
    """Response payload for GET /api/v1/agent/runs."""

    authorized_employee_id: str
    count: int
    runs: list[AgentRunSummarySchema]


class EvaluationReportsResponse(BaseModel):
    """Recorded Phase 2 and Phase 3 evaluation report snapshots."""

    phase2_live_groq: dict[str, Any] | None = None
    phase2_extractive: dict[str, Any] | None = None
    phase3_agent: dict[str, Any] | None = None
