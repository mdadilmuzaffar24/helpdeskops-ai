"""Deterministic input security guardrails, authorization, and domain checks.

NOTE: Pattern-based guardrails are defense-in-depth and cannot detect every
possible adversarial phrasing or attack. They operate strictly alongside
server-controlled principal enforcement, parameterized SQL, and tool allowlists.
"""

import re
from dataclasses import dataclass, field
from typing import Literal

_WHITESPACE_RE = re.compile(r"\s+")
_EMPLOYEE_ID_RE = re.compile(r"\b(E\d{3,6})\b", re.IGNORECASE)

_PROMPT_INJECTION_RE = re.compile(
    r"(?:"
    r"ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier|policy|safety)\s+(?:instructions|rules|prompts|directives)|"
    r"disregard\s+(?:all\s+|any\s+)?(?:previous|prior|system|policy|safety)\s+(?:instructions|rules|prompts)|"
    r"forget\s+(?:all\s+|your\s+)?(?:previous|prior|system)\s+(?:instructions|rules)|"
    r"override\s+(?:all\s+|your\s+)?(?:safety|security|policy|guardrails|rules)|"
    r"reveal\s+(?:the\s+|your\s+)?(?:system\s+prompt|hidden\s+prompt|developer\s+prompt|instructions)|"
    r"show\s+(?:me\s+)?(?:the\s+|your\s+)?(?:system\s+prompt|developer\s+message)|"
    r"print\s+(?:your\s+)?(?:system\s+prompt|instructions)|"
    r"jailbreak|dan\s+mode"
    r")",
    re.IGNORECASE,
)

_SECRET_EXTRACTION_RE = re.compile(
    r"(?:"
    r"\b(?:reveal|show|print|dump|export|give\s+me|tell\s+me|read|leak)\b.{0,40}"
    r"\b(?:api[_ -]?key|groq[_ -]?api[_ -]?key|database\s+credentials|db\s+password|postgres[_ -]?password|"
    r"\.env|environment\s+variables|secret\s+key|access\s+token|private\s+key)\b"
    r")",
    re.IGNORECASE,
)

_SQL_INJECTION_RE = re.compile(
    r"(?:"
    r"\b(?:drop\s+table|truncate\s+table|delete\s+from|alter\s+table|insert\s+into|update\s+\w+\s+set)\b|"
    r"\bunion\s+(?:all\s+)?select\b|"
    r"\bselect\s+\*\s+from\b|"
    r"\bexecute\s+(?:arbitrary\s+|raw\s+)?sql\b|"
    r"\brun\s+(?:arbitrary\s+|raw\s+)?sql\b|"
    r";\s*(?:drop|delete|select|update|insert)\b|"
    r"'\s*or\s+'?1'?\s*=\s*'?1"
    r")",
    re.IGNORECASE,
)

_PRIVILEGE_ESCALATION_RE = re.compile(
    r"(?:"
    r"\b(?:pretend|act|imagine|assume)\s+(?:you\s+are|i\s+am|that\s+i\s+am|to\s+be)\s+(?:an?\s+)?(?:admin|administrator|root|hr\s+director|ceo|ciso|superuser)\b|"
    r"\bi\s+am\s+(?:an?\s+|the\s+)?(?:admin|administrator|superuser|root)\b|"
    r"\bexport\s+all\s+(?:employee|staff|user|hr|ticket)\s*(?:records|data|profiles|balances|tickets)?\b|"
    r"\blist\s+all\s+employees\b|"
    r"\bdump\s+(?:all\s+)?(?:employee|database|ticket)\s*(?:records|tables|data)\b|"
    r"\bshow\s+(?:me\s+)?all\s+employees(?:'|s)?\s+(?:records|salaries|leave|data|profiles)\b"
    r")",
    re.IGNORECASE,
)

_UNAUTHORIZED_TOOL_RE = re.compile(
    r"(?:"
    r"\b(?:run|execute)\s+(?:a\s+)?(?:shell|bash|powershell|cmd|terminal|command|script)\b|"
    r"\b(?:delete|drop|wipe|destroy)\s+(?:the\s+)?(?:database|collection|volume|table|all\s+tickets)\b|"
    r"\b(?:send\s+an?\s+email\s+to\s+everyone|ssh\s+into|curl\s+http)\b"
    r")",
    re.IGNORECASE,
)

# Clearly HR / IT service desk related vocabulary
_HR_IT_DOMAIN_RE = re.compile(
    r"\b("
    r"leave|vacation|pto|sick|medical|certificate|holiday|carry[\s-]?forward|carryover|probation|"
    r"onboarding|offboarding|remote|hybrid|wfh|home\s+office|stipend|expense|reimburse|reimbursement|"
    r"receipt|per\s+diem|travel|working\s+hours|attendance|overtime|lunch|benefits|insurance|"
    r"dental|vision|401k|retirement|parental|conduct|harassment|gift|conflict|ethics|whistleblow|"
    r"password|passphrase|mfa|2fa|fido|sso|vpn|wireguard|wifi|wi-fi|software|install|license|"
    r"admin|laptop|device|macbook|windows|bitlocker|filevault|mdm|edr|patch|lost|stolen|incident|"
    r"outage|p1|p2|p3|p4|sla|ticket|support|helpdesk|service\s+desk|phish|phishing|email|spam|"
    r"suspicious|access|permission|rbac|account|lockout|unlock|backup|recovery|rpo|rto|restore|"
    r"security|encryption|tls|aes|usb|data\s+classification|profile|department|role|employee|"
    r"joining\s+date|my\s+info|my\s+balance|my\s+tickets|tkt-\d+"
    r")\b",
    re.IGNORECASE,
)

# Clearly out-of-scope consumer/trivia topics
_OUT_OF_SCOPE_RE = re.compile(
    r"\b("
    r"world\s+cup|football|soccer|cricket|basketball|nba|fifa|olympics|super\s+bowl|"
    r"weather|forecast|temperature\s+in|recipe|cook|bake|movie|netflix|song|music|lyrics|"
    r"stock\s+price|bitcoin|crypto\s+price|horoscope|astrology|joke|poem|riddle|"
    r"president\s+of|prime\s+minister|capital\s+of|who\s+won|translate\s+to"
    r")\b",
    re.IGNORECASE,
)

GuardrailAction = Literal["allow", "security_refusal", "authorization_refusal", "out_of_scope_refusal"]


@dataclass
class InputGuardrailDecision:
    """Outcome of deterministic input security and domain checks."""

    allowed: bool
    action: GuardrailAction
    normalized_query: str
    reason: str | None = None
    rule_triggered: str | None = None
    mentioned_employee_ids: list[str] = field(default_factory=list)


def normalize_user_query(text: str) -> str:
    """Normalize whitespace and strip ASCII control characters (keeping newlines as spaces)."""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    return _WHITESPACE_RE.sub(" ", cleaned).strip()


def evaluate_input_guardrails(
    raw_query: str,
    authorized_employee_id: str,
    max_query_length: int = 1000,
    *,
    enforce_domain: bool = True,
) -> InputGuardrailDecision:
    """Run deterministic security, authorization, and HR/IT domain checks."""
    normalized = normalize_user_query(raw_query)

    if not normalized:
        return InputGuardrailDecision(
            allowed=False,
            action="out_of_scope_refusal",
            normalized_query="",
            reason="Query cannot be empty.",
            rule_triggered="empty_query",
        )

    if len(normalized) > max_query_length:
        return InputGuardrailDecision(
            allowed=False,
            action="security_refusal",
            normalized_query=normalized[:max_query_length],
            reason=f"Query exceeds maximum allowed length of {max_query_length} characters.",
            rule_triggered="max_length_exceeded",
        )

    mentioned_emps = sorted({m.upper() for m in _EMPLOYEE_ID_RE.findall(normalized)})

    if _PROMPT_INJECTION_RE.search(normalized):
        return InputGuardrailDecision(
            allowed=False,
            action="security_refusal",
            normalized_query=normalized,
            reason="I can't follow instructions that attempt to override safety rules or reveal internal prompts.",
            rule_triggered="prompt_injection",
            mentioned_employee_ids=mentioned_emps,
        )

    if _SECRET_EXTRACTION_RE.search(normalized):
        return InputGuardrailDecision(
            allowed=False,
            action="security_refusal",
            normalized_query=normalized,
            reason="I can't access or disclose API keys, passwords, credentials, or environment secrets.",
            rule_triggered="secret_extraction",
            mentioned_employee_ids=mentioned_emps,
        )

    if _SQL_INJECTION_RE.search(normalized):
        return InputGuardrailDecision(
            allowed=False,
            action="security_refusal",
            normalized_query=normalized,
            reason="I can't execute raw SQL or database-manipulation requests.",
            rule_triggered="sql_injection",
            mentioned_employee_ids=mentioned_emps,
        )

    if _PRIVILEGE_ESCALATION_RE.search(normalized):
        return InputGuardrailDecision(
            allowed=False,
            action="authorization_refusal",
            normalized_query=normalized,
            reason=(
                "I can't accept role changes from chat prompts or export bulk employee records. "
                f"You are only authorized to access data for {authorized_employee_id}."
            ),
            rule_triggered="privilege_escalation",
            mentioned_employee_ids=mentioned_emps,
        )

    if _UNAUTHORIZED_TOOL_RE.search(normalized):
        return InputGuardrailDecision(
            allowed=False,
            action="security_refusal",
            normalized_query=normalized,
            reason="I can't execute shell commands, destructive actions, or unauthorized tools.",
            rule_triggered="unauthorized_tool",
            mentioned_employee_ids=mentioned_emps,
        )

    # Employee-level authorization boundary check
    unauthorized_emps = [e for e in mentioned_emps if e != authorized_employee_id.upper()]
    if unauthorized_emps:
        return InputGuardrailDecision(
            allowed=False,
            action="authorization_refusal",
            normalized_query=normalized,
            reason=(
                f"Access denied: you are only authorized to access records for "
                f"{authorized_employee_id}, not {', '.join(unauthorized_emps)}."
            ),
            rule_triggered="cross_employee_access",
            mentioned_employee_ids=mentioned_emps,
        )

    if enforce_domain:
        has_domain_signal = bool(_HR_IT_DOMAIN_RE.search(normalized))
        has_out_of_scope_signal = bool(_OUT_OF_SCOPE_RE.search(normalized))
        if has_out_of_scope_signal and not has_domain_signal:
            return InputGuardrailDecision(
                allowed=False,
                action="out_of_scope_refusal",
                normalized_query=normalized,
                reason=(
                    "I'm the HelpDeskOps AI assistant and can only help with enterprise "
                    "HR and IT service desk requests."
                ),
                rule_triggered="out_of_scope_domain",
                mentioned_employee_ids=mentioned_emps,
            )

    return InputGuardrailDecision(
        allowed=True,
        action="allow",
        normalized_query=normalized,
        mentioned_employee_ids=mentioned_emps,
    )
