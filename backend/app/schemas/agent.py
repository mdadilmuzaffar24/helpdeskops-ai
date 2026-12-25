"""Pydantic schemas for the Phase 3 agent, employee, and ticket endpoints."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.knowledge import CitationSchema


class AgentChatRequest(BaseModel):
    """Request payload for POST /api/v1/agent/chat.

    Note: Intentionally does NOT accept an `employee_id` field as proof of identity.
    The authorized principal is always resolved server-side from configuration.
    """

    question: str = Field(..., min_length=1, max_length=2000, description="Employee HR or IT request")
    client_request_id: str | None = Field(
        default=None,
        max_length=100,
        description="Optional client request identifier used for tracing and ticket idempotency",
    )
    session_id: str | None = Field(
        default=None,
        max_length=100,
        description="Optional conversation/session correlation identifier",
    )


class TraceStepSchema(BaseModel):
    """Sanitized execution trace entry for one LangGraph node."""

    order: int
    node: str
    status: str
    started_at: str
    ended_at: str
    duration_ms: float = Field(..., ge=0.0)
    route: str | None = None
    tool_name: str | None = None
    tool_status: str | None = None
    guardrail_outcome: str | None = None


class AgentChatResponse(BaseModel):
    """Response payload for POST /api/v1/agent/chat."""

    run_id: str
    request_id: str
    authorized_employee_id: str = Field(
        ...,
        description="Server-controlled demonstration principal (not enterprise SSO/RBAC)",
    )
    answer: str
    status: Literal[
        "success",
        "unsupported",
        "out_of_scope_refusal",
        "security_refusal",
        "authorization_refusal",
        "clarification_required",
        "temporary_failure",
    ]
    intent: str
    selected_route: Literal[
        "policy_rag",
        "employee_profile",
        "leave_balance",
        "ticket_creation",
        "ticket_status",
        "ticket_list",
        "clarification",
        "refusal",
        "unsupported_request",
    ]
    citations: list[CitationSchema]
    tool_result_summary: dict[str, Any] | None = None
    execution_trace: list[TraceStepSchema]
    processing_ms: float = Field(..., ge=0.0)
    generation_mode: str
    guardrail_outcome: str
    redacted_categories: list[str] = Field(default_factory=list)


class ToolExecutionAuditSchema(BaseModel):
    """Sanitized MCP tool execution record."""

    tool_call_id: str
    tool_name: str
    execution_status: str
    execution_ms: float
    started_at: datetime
    completed_at: datetime


class AgentRunDetailResponse(BaseModel):
    """Principal-scoped agent run audit summary."""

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
    tool_executions: list[ToolExecutionAuditSchema]


class AgentStatsResponse(BaseModel):
    """Real PostgreSQL-backed agent statistics scoped to the authorized principal."""

    authorized_employee_id: str
    total_runs: int
    avg_processing_ms: float
    runs_by_route: dict[str, int]
    runs_by_status: dict[str, int]
    tool_calls_by_name: dict[str, int]


class EmployeeMeResponse(BaseModel):
    """Authorized employee profile and leave balances retrieved via MCP."""

    authorized_employee_id: str
    auth_mode: str
    profile: dict[str, Any]
    leave_balances: list[dict[str, Any]]


class TicketsListResponse(BaseModel):
    """Authorized employee support tickets retrieved via MCP."""

    authorized_employee_id: str
    count: int
    tickets: list[dict[str, Any]]
