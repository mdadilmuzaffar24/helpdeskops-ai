"""Pattern-based PII and secret redaction utilities.

NOTE: Regex-based detection is a defense-in-depth layer alongside tool-level
field allowlists. It does NOT detect every possible PII format globally and
should not be represented as a comprehensive DLP or security guarantee.
"""

import re
from dataclasses import dataclass, field
from typing import Any

# Ordered from most specific to broader numeric patterns to avoid double-tagging.
_REDACTION_RULES: tuple[tuple[str, re.Pattern[str], str], ...] = (
    (
        "groq_api_key",
        re.compile(r"\bgsk_[A-Za-z0-9_-]{12,}\b"),
        "[REDACTED_API_KEY]",
    ),
    (
        "api_key",
        re.compile(r"\b(?:sk|pk|api)[_-][A-Za-z0-9_-]{16,}\b"),
        "[REDACTED_API_KEY]",
    ),
    (
        "bearer_token",
        re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]{16,}\b"),
        "Bearer [REDACTED_TOKEN]",
    ),
    (
        "secret_assignment",
        re.compile(
            r"(?i)\b(password|passwd|secret|api[_-]?key|token|postgres_password|groq_api_key)"
            r"\s*([:=])\s*['\"]?([^\s'\"]{4,})['\"]?"
        ),
        r"\1\2[REDACTED_SECRET]",
    ),
    (
        "email",
        re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
        "[REDACTED_EMAIL]",
    ),
    (
        "ssn_national_id",
        re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
        "[REDACTED_NATIONAL_ID]",
    ),
    (
        "iban",
        re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b"),
        "[REDACTED_BANK_ACCOUNT]",
    ),
    (
        "payment_card",
        re.compile(r"\b(?:\d{4}[-\s]?){3}\d{4}\b"),
        "[REDACTED_CARD]",
    ),
    (
        "phone",
        re.compile(r"(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b"),
        "[REDACTED_PHONE]",
    ),
    (
        "bank_account_labeled",
        re.compile(r"(?i)\b(account(?:\s+number|\s*#)?|acct(?:\s*#)?|routing(?:\s+number)?)\s*[:=]?\s*\d{6,17}\b"),
        r"\1 [REDACTED_BANK_ACCOUNT]",
    ),
)

_EMPLOYEE_ID_RE = re.compile(r"\bE\d{3,6}\b")


@dataclass
class RedactionResult:
    """Redacted text plus categories of patterns replaced."""

    text: str
    categories: list[str] = field(default_factory=list)
    redacted_count: int = 0


def redact_sensitive_text(
    text: str,
    *,
    allowed_employee_id: str | None = None,
    redact_other_employee_ids: bool = False,
) -> RedactionResult:
    """Redact supported PII and secret patterns from text."""
    if not text:
        return RedactionResult(text=text)

    current = text
    categories: list[str] = []
    total_count = 0

    for name, pattern, replacement in _REDACTION_RULES:
        new_text, count = pattern.subn(replacement, current)
        if count > 0:
            categories.append(name)
            total_count += count
            current = new_text

    if redact_other_employee_ids:
        def _mask_emp(match: re.Match[str]) -> str:
            nonlocal total_count
            emp = match.group(0)
            if allowed_employee_id and emp.upper() == allowed_employee_id.upper():
                return emp
            total_count += 1
            if "employee_id" not in categories:
                categories.append("employee_id")
            return "[REDACTED_EMPLOYEE_ID]"

        current = _EMPLOYEE_ID_RE.sub(_mask_emp, current)

    return RedactionResult(text=current, categories=categories, redacted_count=total_count)


def redact_object(
    value: Any,
    *,
    allowed_employee_id: str | None = None,
    redact_other_employee_ids: bool = False,
) -> tuple[Any, list[str]]:
    """Recursively redact supported PII/secret strings inside dicts/lists."""
    found: set[str] = set()

    def _walk(node: Any) -> Any:
        if isinstance(node, str):
            res = redact_sensitive_text(
                node,
                allowed_employee_id=allowed_employee_id,
                redact_other_employee_ids=redact_other_employee_ids,
            )
            found.update(res.categories)
            return res.text
        if isinstance(node, list):
            return [_walk(item) for item in node]
        if isinstance(node, dict):
            return {k: _walk(v) for k, v in node.items()}
        return node

    return _walk(value), sorted(found)
