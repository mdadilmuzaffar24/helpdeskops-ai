"""FastAPI routes for the Phase 3 LangGraph service desk agent."""

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.agent.service import AgentService, get_agent_service
from app.core.config import Settings, get_settings
from app.schemas.agent import (
    AgentChatRequest,
    AgentChatResponse,
    AgentRunDetailResponse,
    AgentStatsResponse,
)
from app.schemas.voice import AgentRunsListResponse, AgentRunSummarySchema
from app.security.principal import get_authorized_principal

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/runs", response_model=AgentRunsListResponse)
async def list_agent_runs(
    limit: int = Query(default=20, ge=1, le=50),
    settings: Settings = Depends(get_settings),
    service: AgentService = Depends(get_agent_service),
) -> AgentRunsListResponse:
    """List recent sanitized agent runs scoped to the authorized principal."""
    principal = get_authorized_principal(settings)
    rows = await service.audit_repo.list_runs(
        authorized_employee_id=principal.employee_id,
        limit=limit,
    )
    return AgentRunsListResponse(
        authorized_employee_id=principal.employee_id,
        count=len(rows),
        runs=[AgentRunSummarySchema(**r) for r in rows],
    )


@router.post("/chat", response_model=AgentChatResponse)
async def agent_chat(
    payload: AgentChatRequest,
    service: AgentService = Depends(get_agent_service),
) -> AgentChatResponse:
    """Process an employee HR or IT request through the LangGraph agent workflow."""
    result = await service.run(
        question=payload.question,
        client_request_id=payload.client_request_id,
        session_id=payload.session_id,
    )
    return AgentChatResponse(**result)


@router.get("/runs/{run_id}", response_model=AgentRunDetailResponse)
async def get_agent_run(
    run_id: str,
    settings: Settings = Depends(get_settings),
    service: AgentService = Depends(get_agent_service),
) -> AgentRunDetailResponse:
    """Return sanitized audit metadata for a single run belonging to the authorized principal."""
    principal = get_authorized_principal(settings)
    record = await service.audit_repo.get_run(
        run_id=run_id,
        authorized_employee_id=principal.employee_id,
    )
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent run not found for the authorized employee.",
        )
    return AgentRunDetailResponse(**record)


@router.get("/stats", response_model=AgentStatsResponse)
async def get_agent_stats(
    settings: Settings = Depends(get_settings),
    service: AgentService = Depends(get_agent_service),
) -> AgentStatsResponse:
    """Return real database-backed agent execution statistics for the authorized principal."""
    principal = get_authorized_principal(settings)
    stats = await service.audit_repo.get_stats(authorized_employee_id=principal.employee_id)
    return AgentStatsResponse(**stats)
