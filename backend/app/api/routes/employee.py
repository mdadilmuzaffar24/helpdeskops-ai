"""FastAPI route for the authorized employee's profile and leave balances via MCP."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.config import Settings, get_settings
from app.mcp.client import HelpDeskMCPClient
from app.schemas.agent import EmployeeMeResponse
from app.security.principal import get_authorized_principal

router = APIRouter(prefix="/employee", tags=["employee"])


@router.get("/me", response_model=EmployeeMeResponse)
async def get_my_employee_info(
    settings: Settings = Depends(get_settings),
) -> EmployeeMeResponse:
    """Retrieve the authorized demo principal's profile and leave balances through MCP."""
    principal = get_authorized_principal(settings)
    mcp_client = HelpDeskMCPClient(settings)

    profile_res = await mcp_client.call_tool(
        "get_employee_profile",
        {"authorized_employee_id": principal.employee_id},
    )
    if profile_res.execution_status != "ok":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=profile_res.payload.get("message", "Unable to retrieve employee profile."),
        )

    balance_res = await mcp_client.call_tool(
        "get_leave_balance",
        {"authorized_employee_id": principal.employee_id},
    )
    if balance_res.execution_status != "ok":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=balance_res.payload.get("message", "Unable to retrieve leave balances."),
        )

    return EmployeeMeResponse(
        authorized_employee_id=principal.employee_id,
        auth_mode=principal.auth_mode,
        profile=profile_res.payload.get("profile", {}),
        leave_balances=balance_res.payload.get("balances", []),
    )
