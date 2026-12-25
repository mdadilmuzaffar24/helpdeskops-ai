"""FastAPI route for listing the authorized employee's support tickets via MCP."""

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.config import Settings, get_settings
from app.mcp.client import HelpDeskMCPClient
from app.schemas.agent import TicketsListResponse
from app.security.principal import get_authorized_principal

router = APIRouter(prefix="/tickets", tags=["tickets"])


@router.get("", response_model=TicketsListResponse)
async def list_my_tickets(
    limit: int = Query(default=10, ge=1, le=20),
    settings: Settings = Depends(get_settings),
) -> TicketsListResponse:
    """List support tickets belonging strictly to the authorized employee through MCP."""
    principal = get_authorized_principal(settings)
    mcp_client = HelpDeskMCPClient(settings)

    result = await mcp_client.call_tool(
        "list_my_tickets",
        {"authorized_employee_id": principal.employee_id, "limit": limit},
    )
    if result.execution_status != "ok":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=result.payload.get("message", "Unable to retrieve support tickets."),
        )

    return TicketsListResponse(
        authorized_employee_id=principal.employee_id,
        count=int(result.payload.get("count", 0)),
        tickets=result.payload.get("tickets", []),
    )
