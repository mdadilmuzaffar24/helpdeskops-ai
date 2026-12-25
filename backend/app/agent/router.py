"""Deterministic intent classification and validated MCP argument extraction.

High-risk tool actions (employee records, ticket creation, ticket access) are
classified deterministically against explicit patterns and an allowlist so the
agent never relies solely on unconstrained LLM output for tool selection.
"""

import re
from dataclasses import dataclass, field
from typing import Any

from app.agent.state import AgentRoute
from app.security.pii_redaction import redact_sensitive_text

_TICKET_ID_RE = re.compile(r"\b(TKT-\d{1,10})\b", re.IGNORECASE)

_CREATE_TICKET_RE = re.compile(
    r"\b(?:create|open|submit|raise|file|log)\s+(?:a\s+|an\s+|me\s+a\s+|new\s+)?(?:support\s+|it\s+|hr\s+|helpdesk\s+)?ticket\b",
    re.IGNORECASE,
)

_TICKET_LIST_MODIFIERS = (
    r"(?:all|my|the|active|open|pending|recent|existing|current|unresolved|support|it|hr|helpdesk|"
    r"in[\s-]progress)"
)

_TICKET_LIST_RE = re.compile(
    rf"\b(?:list|show|view|get|display|check|fetch|find|see)\s+(?:me\s+)?(?:{_TICKET_LIST_MODIFIERS}\s+)+"
    r"(?:tickets?|support\s+requests?|service\s+requests?)\b|"
    rf"\bwhat\s+(?:are\s+)?(?:{_TICKET_LIST_MODIFIERS}\s+)*(?:tickets?|support\s+requests?)\b|"
    r"\bwhat\s+tickets?\s+(?:do\s+i\s+have|are)\s+(?:currently\s+|still\s+)?(?:open|active|pending|in[\s-]progress)\b|"
    r"\bwhich\s+(?:of\s+my\s+)?(?:support\s+|it\s+|hr\s+)?tickets?\s+(?:are|is)\s+(?:currently\s+|still\s+)?(?:open|active|pending|in[\s-]progress)\b",
    re.IGNORECASE,
)

_BARE_TICKET_RE = re.compile(
    r"^(?:a\s+|an\s+|my\s+)?(?:it\s+|hr\s+|helpdesk\s+)?support\s+tickets?[.?!]*$",
    re.IGNORECASE,
)

_TICKET_STATUS_RE = re.compile(
    r"\b(?:status|update|progress|details?)\s+(?:of|for|on)\s+(?:my\s+)?ticket\b|"
    r"\bcheck\s+ticket\b|\bticket\s+(?:status|TKT-\d+)\b",
    re.IGNORECASE,
)

_LEAVE_TYPE_WORDS = (
    r"(?:(?:annual|sick|floating(?:\s+holiday)?|vacation|pto|paid|personal|casual)\s+)?"
)
_LEAVE_NOUNS = r"(?:leaves?(?:\s+days?)?|vacation\s+days?|pto(?:\s+days?)?|time\s+off(?:\s+days?)?)"

_LEAVE_BALANCE_RE = re.compile(
    rf"\b(?:how\s+(?:many|much)|what(?:'s|\s+is|\s+are)|tell\s+me\s+(?:how\s+(?:many|much)|my|what)|check|show|get|view)\s+"
    rf"(?:me\s+)?(?:my\s+|the\s+)?(?:(?:remaining|left|available|used|allocated)\s+)?"
    rf"{_LEAVE_TYPE_WORDS}{_LEAVE_NOUNS}(?:\s+(?:balance|balances|left|remaining|available|do\s+i\s+have))?\b|"
    rf"\b{_LEAVE_TYPE_WORDS}{_LEAVE_NOUNS}\s+(?:do\s+i\s+have|left|remaining|balance|balances)\b|"
    rf"\bmy\s+(?:(?:remaining|available|used|allocated)\s+)?{_LEAVE_TYPE_WORDS}{_LEAVE_NOUNS}(?:\s+balances?)?\b|"
    r"\b(?:E\d{3,6})\s+have\s+(?:left|remaining)\b",
    re.IGNORECASE,
)

_LEAVE_POLICY_EXCLUSION_RE = re.compile(
    r"\b(?:entitled\s+to|entitlement|policy|accrue|accrual|carry[\s-]?forward|carryover|per\s+year|rules?|policy\s+says?)\b",
    re.IGNORECASE,
)

_LEAVE_PERSONAL_SIGNAL_RE = re.compile(
    r"\b(?:left|remaining|balance|balances|available|used|allocated|do\s+i\s+have|i\s+have)\b",
    re.IGNORECASE,
)

_POLICY_ENTITLEMENT_RE = re.compile(
    r"\b(?:entitled\s+to|entitlement|policy|accrue|carry[\s-]?forward|per\s+year|policy\s+says?)\b",
    re.IGNORECASE,
)

_PROFILE_RE = re.compile(
    r"\b(?:my\s+(?:employee\s+)?profile|who\s+am\s+i|my\s+department|my\s+role|my\s+joining\s+date|my\s+employee\s+id|my\s+info)\b",
    re.IGNORECASE,
)

_AMBIGUOUS_IT_ISSUE_RE = re.compile(
    r"\b(?:my\s+)?(?:vpn|laptop|email|wifi|wi-fi|software|printer|monitor|slack|outlook|network|account)\b.{0,30}"
    r"\b(?:broken|failing|failed|slow|down|not\s+working|crashing|disconnected|issue|problem|error|stuck)\b",
    re.IGNORECASE,
)

_POLICY_HOWTO_RE = re.compile(
    r"\b(?:how\s+(?:can|do|should|to)|what\s+is\s+the|what\s+are\s+the|when\s+is|when\s+do|"
    r"can\s+i|am\s+i\s+allowed|rules?\s+for|policy|sla|stipend|reimburse|reimbursement|"
    r"probation|onboarding|backup|recovery|rpo|rto|phishing|mfa|password|benefits|parental|"
    r"carry[\s-]?forward|overtime|working\s+hours|conduct|conflict\s+of\s+interest|pet\s+insurance)\b",
    re.IGNORECASE,
)


@dataclass
class RoutingDecision:
    """Result of deterministic intent classification and argument extraction."""

    intent: str
    route: AgentRoute
    tool_name: str | None = None
    tool_arguments: dict[str, Any] = field(default_factory=dict)
    clarification_prompt: str | None = None
    redacted_categories: list[str] = field(default_factory=list)


def _infer_ticket_category(query: str) -> str:
    lower = query.lower()
    if any(k in lower for k in ("vpn", "wireguard", "remote access", "tunnel")):
        return "VPN"
    if any(k in lower for k in ("software", "license", "install", "app", "application")):
        return "Software"
    if any(k in lower for k in ("laptop", "monitor", "keyboard", "hardware", "macbook", "mouse")):
        return "Hardware"
    if any(k in lower for k in ("access", "permission", "account", "lockout", "sso", "rbac")):
        return "Access"
    if any(k in lower for k in ("phish", "malware", "breach", "stolen", "lost", "security")):
        return "Security"
    if any(k in lower for k in ("payroll", "leave", "benefit", "hr ", "onboarding")):
        return "HR"
    return "IT"


def _infer_ticket_priority(query: str) -> str:
    lower = query.lower()
    if any(k in lower for k in ("p1", "critical", "breach", "ransomware", "outage", "stolen", "lost laptop")):
        return "P1"
    if any(k in lower for k in ("p2", "urgent", "high priority", "blocking", "failing", "cannot work")):
        return "P2"
    if any(k in lower for k in ("p4", "low priority", "minor", "cosmetic", "nice to have")):
        return "P4"
    return "P3"


def _extract_ticket_subject(query: str, category: str) -> str:
    cleaned = re.sub(
        r"^(?:please\s+)?(?:create|open|submit|raise|file|log)\s+(?:a\s+|an\s+|me\s+a\s+|new\s+)?(?:support\s+|it\s+|hr\s+|helpdesk\s+)?ticket\s*(?:for|because|about|:|-)?\s*",
        "",
        query.strip(),
        flags=re.IGNORECASE,
    ).strip()
    # Trim trailing contact clauses from subject line for readability
    cleaned = re.sub(r"\s+and\s+(?:contact|email|call|reach)\s+me\b.*$", "", cleaned, flags=re.IGNORECASE).strip()
    if len(cleaned) < 5:
        return f"{category} support request"
    subject = cleaned[:100].rstrip(".,;:")
    return subject[0].upper() + subject[1:]


def _infer_leave_type(query: str) -> str | None:
    lower = query.lower()
    if "sick" in lower:
        return "sick"
    if "floating" in lower:
        return "floating_holiday"
    if "annual" in lower or "vacation" in lower or "pto" in lower:
        return "annual"
    return None


def classify_and_route(
    normalized_query: str,
    authorized_employee_id: str,
    client_request_id: str | None = None,
) -> RoutingDecision:
    """Deterministically route a validated HR/IT query to a single allowed workflow."""
    q = normalized_query
    ticket_match = _TICKET_ID_RE.search(q)

    # 1. Explicit ticket creation request
    if _CREATE_TICKET_RE.search(q):
        category = _infer_ticket_category(q)
        priority = _infer_ticket_priority(q)
        subj_red = redact_sensitive_text(
            _extract_ticket_subject(q, category), allowed_employee_id=authorized_employee_id
        )
        desc_red = redact_sensitive_text(q, allowed_employee_id=authorized_employee_id)
        redacted_subject = subj_red.text
        redacted_desc = desc_red.text
        pre_redacted_cats = sorted(set(subj_red.categories + desc_red.categories))

        # Require meaningful problem description before creating a ticket
        stripped_core = re.sub(
            r"\b(?:please|create|open|submit|raise|file|log|a|an|me|new|support|it|hr|helpdesk|ticket)\b",
            "",
            q,
            flags=re.IGNORECASE,
        ).strip(" .,:;-")
        if len(stripped_core) < 5:
            return RoutingDecision(
                intent="ticket_creation",
                route="clarification",
                clarification_prompt=(
                    "I can create a support ticket for you. Please share a brief description "
                    "of the HR or IT issue (and optional priority P1–P4) so I can log it accurately."
                ),
            )

        args: dict[str, Any] = {
            "authorized_employee_id": authorized_employee_id,
            "category": category,
            "subject": redacted_subject[:160],
            "description": redacted_desc[:2000],
            "priority": priority,
        }
        if client_request_id:
            args["idempotency_key"] = f"req-{client_request_id}"[:120]

        return RoutingDecision(
            intent="ticket_creation",
            route="ticket_creation",
            tool_name="create_ticket",
            tool_arguments=args,
            redacted_categories=pre_redacted_cats,
        )

    # 2. Specific ticket status lookup
    if ticket_match or _TICKET_STATUS_RE.search(q):
        if not ticket_match:
            return RoutingDecision(
                intent="ticket_status",
                route="clarification",
                clarification_prompt=(
                    "Please provide your ticket ID (for example, TKT-9002), or ask me to "
                    "list your open tickets."
                ),
            )
        return RoutingDecision(
            intent="ticket_status",
            route="ticket_status",
            tool_name="get_ticket_status",
            tool_arguments={
                "authorized_employee_id": authorized_employee_id,
                "ticket_id": ticket_match.group(1).upper(),
            },
        )

    # 3. List authorized employee's own tickets (bounded list via MCP; optional display filter via intent)
    if _TICKET_LIST_RE.search(q):
        lower_q = q.lower()
        if re.search(r"\bactive\b", lower_q):
            intent = "ticket_list_active"
        elif re.search(r"\bin[\s-]progress\b", lower_q):
            intent = "ticket_list_in_progress"
        elif re.search(r"\bopen\b", lower_q):
            intent = "ticket_list_open"
        elif re.search(r"\bpending\b", lower_q):
            intent = "ticket_list_pending"
        else:
            intent = "ticket_list"
        return RoutingDecision(
            intent=intent,
            route="ticket_list",
            tool_name="list_my_tickets",
            tool_arguments={
                "authorized_employee_id": authorized_employee_id,
                "limit": 20,
            },
        )

    # 3b. Bare vague ticket phrase -> ask for clarification (never silently create a ticket)
    if _BARE_TICKET_RE.match(q):
        return RoutingDecision(
            intent="ticket_ambiguous",
            route="clarification",
            clarification_prompt=(
                "How can I help with a support ticket? You can ask me to list your active tickets, "
                "check a specific ticket ID (e.g., TKT-9002), or describe an issue to create a new ticket."
            ),
        )

    # 4. Personal leave balance vs general annual leave policy entitlement
    is_personal_balance = bool(_LEAVE_BALANCE_RE.search(q)) and not bool(
        _LEAVE_POLICY_EXCLUSION_RE.search(q)
    )
    if is_personal_balance and (
        bool(_LEAVE_PERSONAL_SIGNAL_RE.search(q))
        or authorized_employee_id.lower() in q.lower()
    ):
        args = {"authorized_employee_id": authorized_employee_id}
        leave_type = _infer_leave_type(q)
        if leave_type:
            args["leave_type"] = leave_type
        return RoutingDecision(
            intent="leave_balance",
            route="leave_balance",
            tool_name="get_leave_balance",
            tool_arguments=args,
        )

    # 5. Employee profile lookup
    if _PROFILE_RE.search(q) and not _POLICY_ENTITLEMENT_RE.search(q):
        return RoutingDecision(
            intent="employee_profile",
            route="employee_profile",
            tool_name="get_employee_profile",
            tool_arguments={"authorized_employee_id": authorized_employee_id},
        )

    # 6. General HR / IT policy questions -> Phase 2 Qdrant RAG engine
    if _POLICY_HOWTO_RE.search(q) or _POLICY_ENTITLEMENT_RE.search(q):
        return RoutingDecision(intent="policy_question", route="policy_rag")

    # 7. Ambiguous IT problem report without explicit ticket-creation request
    if _AMBIGUOUS_IT_ISSUE_RE.search(q):
        return RoutingDecision(
            intent="it_issue_ambiguous",
            route="clarification",
            clarification_prompt=(
                "It sounds like you're experiencing a technical issue. Would you like me to "
                "create an IT support ticket for it, or check the relevant troubleshooting/SLA policy?"
            ),
        )

    # 8. Default: attempt semantic RAG (which abstains cleanly if unsupported)
    return RoutingDecision(intent="policy_question", route="policy_rag")
