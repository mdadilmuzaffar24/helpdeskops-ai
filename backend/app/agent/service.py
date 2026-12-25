"""Reusable service wrapper around the HelpDeskOps AI LangGraph workflow.

Designed so both HTTP text chat (`POST /api/v1/agent/chat`) and the future
Phase 4 voice interface (STT transcript input) invoke the exact same graph,
security guardrails, MCP client, and audit persistence.
"""

import logging
import time
import uuid
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

from app.agent.graph import build_agent_graph
from app.agent.state import AgentState, utc_now_iso
from app.core.config import Settings, get_settings
from app.db.audit_repo import AuditRepository
from app.mcp.client import HelpDeskMCPClient
from app.security.principal import get_authorized_principal
from app.services.knowledge_service import KnowledgeService, get_knowledge_service

logger = logging.getLogger(__name__)


class AgentService:
    """High-level entry point for executing and auditing service desk agent runs."""

    def __init__(
        self,
        settings: Settings,
        knowledge_service: KnowledgeService | None = None,
        mcp_client: HelpDeskMCPClient | None = None,
        audit_repo: AuditRepository | None = None,
    ) -> None:
        self.settings = settings
        self.knowledge_service = knowledge_service or get_knowledge_service()
        self.mcp_client = mcp_client or HelpDeskMCPClient(settings)
        self.audit_repo = audit_repo or AuditRepository(settings.postgres_conninfo)
        self.graph = build_agent_graph(
            settings=settings,
            knowledge_service=self.knowledge_service,
            mcp_client=self.mcp_client,
        )

    async def run(
        self,
        question: str,
        *,
        client_request_id: str | None = None,
        session_id: str | None = None,
    ) -> dict[str, Any]:
        """Execute a single bounded LangGraph run under the server-controlled principal."""
        principal = get_authorized_principal(self.settings)
        run_id = str(uuid.uuid4())
        request_id = client_request_id.strip()[:100] if client_request_id and client_request_id.strip() else str(uuid.uuid4())
        started_dt = datetime.now(timezone.utc)
        started_mono = time.perf_counter()

        initial_state: AgentState = {
            "run_id": run_id,
            "request_id": request_id,
            "client_request_id": client_request_id.strip()[:100] if client_request_id and client_request_id.strip() else None,
            "session_id": session_id.strip()[:100] if session_id and session_id.strip() else None,
            "authorized_employee_id": principal.employee_id,
            "raw_query": question,
            "citations": [],
            "tool_executions": [],
            "execution_trace": [],
            "redacted_categories": [],
            "started_at_iso": utc_now_iso(),
            "started_mono": started_mono,
        }

        final_state = await self.graph.ainvoke(
            initial_state,
            config={"recursion_limit": 20},
        )
        completed_dt = datetime.now(timezone.utc)
        processing_ms = float(
            final_state.get("processing_ms", round((time.perf_counter() - started_mono) * 1000, 2))
        )

        # Persist sanitized operational audit record (never raw sensitive queries or secrets)
        await self.audit_repo.record_run(
            run_id=run_id,
            request_id=request_id,
            authorized_employee_id=principal.employee_id,
            execution_status=final_state.get("status", "temporary_failure"),
            intent=final_state.get("intent", "unknown"),
            selected_route=final_state.get("selected_route", "refusal"),
            guardrail_outcome=final_state.get("guardrail_outcome", "allow"),
            generation_mode=final_state.get("generation_mode", "unknown"),
            processing_ms=processing_ms,
            started_at=started_dt,
            completed_at=completed_dt,
            tool_calls=final_state.get("tool_executions", []),
        )

        logger.info(
            "agent.run run_id=%s request_id=%s principal=%s route=%s status=%s mode=%s "
            "guardrail=%s redacted=%s tools=%d duration_ms=%.2f",
            run_id,
            request_id,
            principal.employee_id,
            final_state.get("selected_route"),
            final_state.get("status"),
            final_state.get("generation_mode"),
            final_state.get("guardrail_outcome"),
            final_state.get("redacted_categories"),
            len(final_state.get("tool_executions", [])),
            processing_ms,
        )

        return {
            "run_id": run_id,
            "request_id": request_id,
            "authorized_employee_id": principal.employee_id,
            "answer": final_state.get("answer", ""),
            "status": final_state.get("status", "temporary_failure"),
            "intent": final_state.get("intent", "unknown"),
            "selected_route": final_state.get("selected_route", "refusal"),
            "citations": final_state.get("citations", []),
            "tool_result_summary": final_state.get("tool_summary"),
            "execution_trace": final_state.get("execution_trace", []),
            "processing_ms": processing_ms,
            "generation_mode": final_state.get("generation_mode", "unknown"),
            "guardrail_outcome": final_state.get("guardrail_outcome", "allow"),
            "redacted_categories": final_state.get("redacted_categories", []),
        }


@lru_cache
def get_agent_service() -> AgentService:
    """Return process-wide cached AgentService instance."""
    return AgentService(get_settings())
