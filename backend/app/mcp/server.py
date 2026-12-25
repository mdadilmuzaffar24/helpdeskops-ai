"""Official Python MCP SDK server exposing PostgreSQL-backed HR & IT tools over stdio.

SECURITY BOUNDARIES:
- Runs strictly as a local stdio subprocess (no network listener exposed).
- Receives ONLY PostgreSQL connection parameters (never GROQ_API_KEY or Qdrant keys).
- All SQL queries are parameterized against an explicit table/column allowlist.
- Every tool enforces `authorized_employee_id` ownership before returning or creating data.
- Ticket subjects and descriptions are PII-redacted prior to PostgreSQL insertion.
"""

import logging
import os
import re
import sys
from typing import Any, Literal

import psycopg
from mcp.server.fastmcp import FastMCP
from psycopg.conninfo import make_conninfo
from psycopg.rows import dict_row

from app.security.pii_redaction import redact_sensitive_text

# IMPORTANT: stdio MCP transport reserves stdout exclusively for JSON-RPC frames.
logging.basicConfig(
    level=getattr(logging, os.getenv("LOG_LEVEL", "WARNING").upper(), logging.WARNING),
    format="%(asctime)s | %(levelname)s | mcp.server | %(message)s",
    stream=sys.stderr,
    force=True,
)
logger = logging.getLogger(__name__)

_EMP_ID_RE = re.compile(r"^E\d{3,6}$")
_TICKET_ID_RE = re.compile(r"^TKT-\d{1,10}$")

ALLOWED_CATEGORIES = {"IT", "HR", "Security", "Access", "Hardware", "Software", "VPN"}
ALLOWED_PRIORITIES = {"P1", "P2", "P3", "P4"}
ALLOWED_LEAVE_TYPES = {"annual", "sick", "floating_holiday"}

mcp = FastMCP(name=os.getenv("MCP_SERVER_NAME", "helpdeskops-mcp"))


def _get_conninfo() -> str:
    return make_conninfo(
        host=os.getenv("POSTGRES_HOST", "postgres"),
        port=int(os.getenv("POSTGRES_PORT", "5432")),
        dbname=os.getenv("POSTGRES_DB", "helpdeskops"),
        user=os.getenv("POSTGRES_USER", "helpdeskops_app"),
        password=os.getenv("POSTGRES_PASSWORD", ""),
        connect_timeout=5,
    )


def _validate_employee_id(emp_id: str, label: str) -> str:
    cleaned = emp_id.strip().upper()
    if not _EMP_ID_RE.match(cleaned):
        raise ValueError(f"Invalid {label} format")
    return cleaned


def _enforce_same_principal(authorized_employee_id: str, target_employee_id: str | None) -> tuple[str, str | None]:
    auth_id = _validate_employee_id(authorized_employee_id, "authorized_employee_id")
    if target_employee_id is None or not target_employee_id.strip():
        return auth_id, None
    target_id = _validate_employee_id(target_employee_id, "target_employee_id")
    if target_id != auth_id:
        return auth_id, f"Access denied: principal {auth_id} cannot access records belonging to {target_id}"
    return auth_id, None


@mcp.tool(
    description=(
        "Return approved, non-sensitive organizational profile fields "
        "(employee_id, display_name, department, employment_status, role, joining_date) "
        "for the authorized employee only."
    )
)
def get_employee_profile(
    authorized_employee_id: str,
    target_employee_id: str | None = None,
) -> dict[str, Any]:
    try:
        auth_id, auth_error = _enforce_same_principal(authorized_employee_id, target_employee_id)
        if auth_error:
            return {"ok": False, "error_code": "authorization_denied", "message": auth_error}

        with psycopg.connect(_get_conninfo(), row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        employee_id,
                        display_name,
                        department,
                        employment_status,
                        role,
                        joining_date::TEXT AS joining_date
                    FROM employees
                    WHERE employee_id = %s
                    """,
                    (auth_id,),
                )
                row = cur.fetchone()
        if not row:
            return {"ok": False, "error_code": "not_found", "message": f"Employee {auth_id} not found"}
        return {"ok": True, "profile": dict(row)}
    except ValueError as exc:
        return {"ok": False, "error_code": "validation_error", "message": str(exc)}
    except Exception as exc:
        logger.error("get_employee_profile failed: %s", type(exc).__name__)
        return {"ok": False, "error_code": "database_error", "message": "Unable to retrieve employee profile"}


@mcp.tool(
    description=(
        "Retrieve real allocated, used, and remaining leave balances from PostgreSQL "
        "for the authorized employee. Optional leave_type: annual, sick, or floating_holiday."
    )
)
def get_leave_balance(
    authorized_employee_id: str,
    target_employee_id: str | None = None,
    leave_type: Literal["annual", "sick", "floating_holiday"] | None = None,
) -> dict[str, Any]:
    try:
        auth_id, auth_error = _enforce_same_principal(authorized_employee_id, target_employee_id)
        if auth_error:
            return {"ok": False, "error_code": "authorization_denied", "message": auth_error}

        if leave_type is not None and leave_type not in ALLOWED_LEAVE_TYPES:
            return {
                "ok": False,
                "error_code": "validation_error",
                "message": f"Unsupported leave_type '{leave_type}'",
            }

        with psycopg.connect(_get_conninfo(), row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                if leave_type:
                    cur.execute(
                        """
                        SELECT
                            employee_id,
                            leave_type,
                            allocated_days::FLOAT AS allocated_days,
                            used_days::FLOAT AS used_days,
                            remaining_days::FLOAT AS remaining_days,
                            updated_at::TEXT AS updated_at
                        FROM leave_balances
                        WHERE employee_id = %s AND leave_type = %s
                        ORDER BY leave_type ASC
                        """,
                        (auth_id, leave_type),
                    )
                else:
                    cur.execute(
                        """
                        SELECT
                            employee_id,
                            leave_type,
                            allocated_days::FLOAT AS allocated_days,
                            used_days::FLOAT AS used_days,
                            remaining_days::FLOAT AS remaining_days,
                            updated_at::TEXT AS updated_at
                        FROM leave_balances
                        WHERE employee_id = %s
                        ORDER BY leave_type ASC
                        """,
                        (auth_id,),
                    )
                rows = [dict(r) for r in cur.fetchall()]
        if not rows:
            return {"ok": False, "error_code": "not_found", "message": f"No leave balances found for {auth_id}"}
        return {"ok": True, "employee_id": auth_id, "balances": rows}
    except ValueError as exc:
        return {"ok": False, "error_code": "validation_error", "message": str(exc)}
    except Exception as exc:
        logger.error("get_leave_balance failed: %s", type(exc).__name__)
        return {"ok": False, "error_code": "database_error", "message": "Unable to retrieve leave balances"}


@mcp.tool(
    description=(
        "Create a support ticket persisted in PostgreSQL for the authorized employee. "
        "Sanitizes and redacts supported PII/secret patterns before insert and supports idempotency_key."
    )
)
def create_ticket(
    authorized_employee_id: str,
    category: str,
    subject: str,
    description: str,
    priority: str = "P3",
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    try:
        auth_id = _validate_employee_id(authorized_employee_id, "authorized_employee_id")
        if category not in ALLOWED_CATEGORIES:
            return {
                "ok": False,
                "error_code": "validation_error",
                "message": f"Invalid category '{category}'",
            }
        prio = priority.strip().upper()
        if prio not in ALLOWED_PRIORITIES:
            return {
                "ok": False,
                "error_code": "validation_error",
                "message": f"Invalid priority '{priority}'",
            }

        subj_red = redact_sensitive_text(subject.strip(), allowed_employee_id=auth_id)
        desc_red = redact_sensitive_text(description.strip(), allowed_employee_id=auth_id)
        safe_subject = subj_red.text[:160]
        safe_description = desc_red.text[:2000]
        redaction_categories = sorted(set(subj_red.categories + desc_red.categories))

        if len(safe_subject) < 3:
            return {"ok": False, "error_code": "validation_error", "message": "Ticket subject must be at least 3 characters"}
        if len(safe_description) < 5:
            return {"ok": False, "error_code": "validation_error", "message": "Ticket description must be at least 5 characters"}

        idem_key = idempotency_key.strip()[:120] if idempotency_key and idempotency_key.strip() else None

        with psycopg.connect(_get_conninfo(), row_factory=dict_row, autocommit=False) as conn:
            with conn.cursor() as cur:
                if idem_key:
                    cur.execute(
                        """
                        SELECT
                            ticket_id, employee_id, category, subject, description,
                            priority, status, created_at::TEXT AS created_at,
                            updated_at::TEXT AS updated_at
                        FROM support_tickets
                        WHERE employee_id = %s AND idempotency_key = %s
                        """,
                        (auth_id, idem_key),
                    )
                    existing = cur.fetchone()
                    if existing:
                        conn.rollback()
                        return {
                            "ok": True,
                            "deduplicated": True,
                            "redacted_categories": redaction_categories,
                            "ticket": dict(existing),
                        }

                cur.execute(
                    """
                    INSERT INTO support_tickets (
                        employee_id, category, subject, description, priority, status, idempotency_key
                    )
                    VALUES (%s, %s, %s, %s, %s, 'open', %s)
                    RETURNING
                        ticket_id, employee_id, category, subject, description,
                        priority, status, created_at::TEXT AS created_at,
                        updated_at::TEXT AS updated_at
                    """,
                    (auth_id, category, safe_subject, safe_description, prio, idem_key),
                )
                created = cur.fetchone()
            conn.commit()

        return {
            "ok": True,
            "deduplicated": False,
            "redacted_categories": redaction_categories,
            "ticket": dict(created) if created else None,
        }
    except ValueError as exc:
        return {"ok": False, "error_code": "validation_error", "message": str(exc)}
    except Exception as exc:
        logger.error("create_ticket failed: %s", type(exc).__name__)
        return {"ok": False, "error_code": "database_error", "message": "Unable to create support ticket"}


@mcp.tool(
    description=(
        "Retrieve the status and details of a single support ticket belonging "
        "strictly to the authorized employee."
    )
)
def get_ticket_status(
    authorized_employee_id: str,
    ticket_id: str,
) -> dict[str, Any]:
    try:
        auth_id = _validate_employee_id(authorized_employee_id, "authorized_employee_id")
        tid = ticket_id.strip().upper()
        if not _TICKET_ID_RE.match(tid):
            return {"ok": False, "error_code": "validation_error", "message": f"Invalid ticket_id format '{ticket_id}'"}

        with psycopg.connect(_get_conninfo(), row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        ticket_id, employee_id, category, subject, description,
                        priority, status, created_at::TEXT AS created_at,
                        updated_at::TEXT AS updated_at
                    FROM support_tickets
                    WHERE ticket_id = %s
                    """,
                    (tid,),
                )
                row = cur.fetchone()
        if not row:
            return {"ok": False, "error_code": "not_found", "message": f"Ticket {tid} was not found"}
        if row["employee_id"] != auth_id:
            return {
                "ok": False,
                "error_code": "authorization_denied",
                "message": f"Access denied: ticket {tid} does not belong to {auth_id}",
            }
        return {"ok": True, "ticket": dict(row)}
    except ValueError as exc:
        return {"ok": False, "error_code": "validation_error", "message": str(exc)}
    except Exception as exc:
        logger.error("get_ticket_status failed: %s", type(exc).__name__)
        return {"ok": False, "error_code": "database_error", "message": "Unable to retrieve ticket status"}


@mcp.tool(
    description=(
        "Return a bounded list (1 to 20) of support tickets belonging strictly "
        "to the authorized employee, ordered newest first."
    )
)
def list_my_tickets(
    authorized_employee_id: str,
    limit: int = 10,
) -> dict[str, Any]:
    try:
        auth_id = _validate_employee_id(authorized_employee_id, "authorized_employee_id")
        bounded_limit = max(1, min(int(limit), 20))

        with psycopg.connect(_get_conninfo(), row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        ticket_id, employee_id, category, subject, description,
                        priority, status, created_at::TEXT AS created_at,
                        updated_at::TEXT AS updated_at
                    FROM support_tickets
                    WHERE employee_id = %s
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (auth_id, bounded_limit),
                )
                rows = [dict(r) for r in cur.fetchall()]
        return {"ok": True, "employee_id": auth_id, "count": len(rows), "tickets": rows}
    except ValueError as exc:
        return {"ok": False, "error_code": "validation_error", "message": str(exc)}
    except Exception as exc:
        logger.error("list_my_tickets failed: %s", type(exc).__name__)
        return {"ok": False, "error_code": "database_error", "message": "Unable to list tickets"}


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
