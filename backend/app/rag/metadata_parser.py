"""Metadata extraction, validation, and text normalization for policy documents."""

import hashlib
import re
from datetime import date

import yaml

from app.rag.models import PolicyDocument, PolicyMetadata, RawPolicyFile

REQUIRED_FIELDS = (
    "document_id",
    "title",
    "department",
    "category",
    "version",
    "effective_date",
    "owner",
)

ALLOWED_DEPARTMENTS = {"HR", "IT"}

_FRONTMATTER_RE = re.compile(r"\A---\s*\r?\n(.*?)\r?\n---\s*\r?\n(.*)\Z", re.DOTALL)
_TXT_HEADER_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$")
_FICTIONAL_BANNER_RE = re.compile(
    r"^\s*>\s*\*\*Notice:\*\*.*?(?:fictional demonstration policy|does not represent real).*?\n+",
    re.IGNORECASE | re.MULTILINE,
)


class MetadataValidationError(ValueError):
    """Raised when policy metadata is missing or invalid."""


def compute_sha256(text: str) -> str:
    """Return a hex SHA-256 hash for normalized UTF-8 text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def normalize_text(text: str) -> str:
    """Normalize line endings and excessive blank lines while preserving Markdown structure."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    # Strip trailing spaces on each line (keep indentation for nested lists)
    lines = [line.rstrip() for line in normalized.split("\n")]
    normalized = "\n".join(lines)
    # Collapse 3+ blank lines down to 2
    normalized = re.sub(r"\n{3,}", "\n\n", normalized)
    return normalized.strip()


def _extract_frontmatter_and_body(raw_file: RawPolicyFile) -> tuple[dict[str, object], str]:
    normalized = raw_file.raw_text.replace("\r\n", "\n").replace("\r", "\n")

    if raw_file.extension == ".md":
        match = _FRONTMATTER_RE.match(normalized)
        if not match:
            raise MetadataValidationError(
                f"{raw_file.source_filename}: missing YAML frontmatter block delimited by '---'"
            )
        yaml_block, body = match.group(1), match.group(2)
        try:
            parsed = yaml.safe_load(yaml_block)
        except yaml.YAMLError as exc:
            raise MetadataValidationError(
                f"{raw_file.source_filename}: invalid YAML frontmatter ({exc})"
            ) from exc
        if not isinstance(parsed, dict):
            raise MetadataValidationError(
                f"{raw_file.source_filename}: YAML frontmatter must be a mapping"
            )
        return parsed, body

    # Plain-text header parsing: leading `key: value` lines until first blank line
    lines = normalized.split("\n")
    metadata: dict[str, object] = {}
    body_start = 0
    for idx, line in enumerate(lines):
        if not line.strip():
            body_start = idx + 1
            break
        match = _TXT_HEADER_RE.match(line.strip())
        if not match:
            raise MetadataValidationError(
                f"{raw_file.source_filename}: invalid header line '{line.strip()}'"
            )
        metadata[match.group(1).strip().lower()] = match.group(2).strip()
    else:
        body_start = len(lines)

    body = "\n".join(lines[body_start:])
    return metadata, body


def _validate_metadata(raw_meta: dict[str, object], source_filename: str) -> PolicyMetadata:
    cleaned: dict[str, str] = {}
    for key, val in raw_meta.items():
        if val is None:
            continue
        cleaned[str(key).strip().lower()] = str(val).strip()

    missing = [field for field in REQUIRED_FIELDS if not cleaned.get(field)]
    if missing:
        raise MetadataValidationError(
            f"{source_filename}: missing required metadata field(s): {', '.join(missing)}"
        )

    department = cleaned["department"].upper()
    if department not in ALLOWED_DEPARTMENTS:
        raise MetadataValidationError(
            f"{source_filename}: unsupported department '{cleaned['department']}' "
            f"(expected one of {sorted(ALLOWED_DEPARTMENTS)})"
        )

    effective_date_str = cleaned["effective_date"]
    try:
        date.fromisoformat(effective_date_str)
    except ValueError as exc:
        raise MetadataValidationError(
            f"{source_filename}: invalid ISO effective_date '{effective_date_str}'"
        ) from exc

    return PolicyMetadata(
        document_id=cleaned["document_id"],
        title=cleaned["title"],
        department=department,
        category=cleaned["category"],
        version=cleaned["version"],
        effective_date=effective_date_str,
        owner=cleaned["owner"],
        source_filename=source_filename,
        status=cleaned.get("status", "active").lower(),
    )


def parse_policy_document(raw_file: RawPolicyFile) -> PolicyDocument:
    """Parse and validate a raw policy file into a normalized PolicyDocument."""
    raw_meta, raw_body = _extract_frontmatter_and_body(raw_file)
    metadata = _validate_metadata(raw_meta, raw_file.source_filename)

    # Remove the repetitive demonstration notice blockquote before embedding
    # so cross-document similarity reflects actual policy content.
    stripped_body = _FICTIONAL_BANNER_RE.sub("", raw_body)
    body = normalize_text(stripped_body)
    if not body:
        raise MetadataValidationError(f"{raw_file.source_filename}: document body is empty")

    # Hash includes canonical metadata + normalized body so version/rule edits trigger re-index.
    hash_input = (
        f"{metadata.document_id}|{metadata.version}|{metadata.title}|"
        f"{metadata.department}|{metadata.category}|{metadata.effective_date}|"
        f"{metadata.owner}|{metadata.status}\n{body}"
    )
    content_hash = compute_sha256(hash_input)

    return PolicyDocument(metadata=metadata, body=body, content_hash=content_hash)
