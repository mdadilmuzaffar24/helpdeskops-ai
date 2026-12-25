"""Server-controlled demonstration principal resolution.

NOTE: This fixed server-side demo identity (default `E102`) is strictly for
local demonstration purposes and is NOT enterprise authentication, SSO, or
production RBAC. User prompts and untrusted request body fields can never
override the authorized principal.
"""

from dataclasses import dataclass

from app.core.config import Settings


@dataclass(frozen=True)
class AuthorizedPrincipal:
    """Immutable identity derived solely from server configuration."""

    employee_id: str
    is_demo_identity: bool = True
    auth_mode: str = "demo_server_principal"


def get_authorized_principal(settings: Settings) -> AuthorizedPrincipal:
    """Return the server-configured demonstration employee principal."""
    emp_id = settings.demo_employee_id.strip().upper()
    if not emp_id:
        raise ValueError("DEMO_EMPLOYEE_ID must be configured")
    return AuthorizedPrincipal(employee_id=emp_id)
