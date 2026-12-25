"""Typed LangGraph agent state and real execution trace helpers."""

import time
from datetime import datetime, timezone
from typing import Any, Literal, TypedDict

AgentRoute = Literal[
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

ResponseStatus = Literal[
    "success",
    "unsupported",
    "out_of_scope_refusal",
    "security_refusal",
    "authorization_refusal",
    "clarification_required",
    "temporary_failure",
]


class TraceRecord(TypedDict):
    """Sanitized execution trace entry for one LangGraph node."""

    order: int
    node: str
    status: str
    started_at: str
    ended_at: str
    duration_ms: float
    route: str | None
    tool_name: str | None
    tool_status: str | None
    guardrail_outcome: str | None


class AgentState(TypedDict, total=False):
    """Minimal typed state passed across LangGraph nodes."""

    run_id: str
    request_id: str
    client_request_id: str | None
    session_id: str | None
    authorized_employee_id: str

    raw_query: str
    normalized_query: str

    # Guardrail & routing fields
    guardrail_allowed: bool
    guardrail_outcome: str
    guardrail_reason: str | None
    guardrail_rule: str | None
    mentioned_employee_ids: list[str]

    intent: str
    selected_route: AgentRoute
    clarification_prompt: str | None

    # Tool & RAG fields
    selected_tool: str | None
    tool_arguments: dict[str, Any]
    tool_result: dict[str, Any] | None
    tool_executions: list[dict[str, Any]]
    tool_summary: dict[str, Any] | None

    citations: list[dict[str, Any]]
    supporting_evidence_count: int
    rag_answer: str | None
    rag_status: str | None
    rag_generation_mode: str | None
    rag_grounding_scope: str | None
    rag_grounding_issues: list[str]

    # Output fields
    answer: str
    status: ResponseStatus
    generation_mode: str
    redacted_categories: list[str]
    execution_trace: list[TraceRecord]
    started_at_iso: str
    started_mono: float
    processing_ms: float


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def record_trace(
    state: AgentState,
    node: str,
    started_at: str,
    start_mono: float,
    status: str = "ok",
    route: str | None = None,
    tool_name: str | None = None,
    tool_status: str | None = None,
    guardrail_outcome: str | None = None,
) -> list[TraceRecord]:
    """Append a real timed trace record and return the updated list."""
    trace = list(state.get("execution_trace", []))
    trace.append(
        TraceRecord(
            order=len(trace) + 1,
            node=node,
            status=status,
            started_at=started_at,
            ended_at=utc_now_iso(),
            duration_ms=round((time.perf_counter() - start_mono) * 1000, 2),
            route=route or state.get("selected_route"),
            tool_name=tool_name,
            tool_status=tool_status,
            guardrail_outcome=guardrail_outcome or state.get("guardrail_outcome"),
        )
    )
    return trace
