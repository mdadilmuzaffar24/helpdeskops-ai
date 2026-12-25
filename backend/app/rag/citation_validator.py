"""Citation validation and factual grounding checks for RAG answers."""

import re

from app.rag.models import CitationItem, SearchHit

_CITATION_TAG_RE = re.compile(r"\[([A-Z]{2}-POL-\d{3}(?::\d+)?|S\d+)\]")
# Extract substantive numeric/date/currency/percentage/policy-code claims for grounding check.
_CLAIM_NUMBER_RE = re.compile(
    r"(?:\$\d[\d,]*(?:\.\d+)?|\b\d+(?:\.\d+)?%|\b\d{4}-\d{2}-\d{2}\b|\b\d+(?:\.\d+)?\b)"
)
_POLICY_ID_RE = re.compile(r"\b[A-Z]{2}-POL-\d{3}\b")
_STOP_NUMBERS = {"1", "2", "3"}  # Avoid false positives on simple numbered bullet indices alone


def _excerpt(text: str, max_chars: int = 320) -> str:
    compact = re.sub(r"\s+", " ", text).strip()
    if len(compact) <= max_chars:
        return compact
    return compact[: max_chars - 3].rsplit(" ", 1)[0] + "..."


def build_citation_map(hits: list[SearchHit]) -> dict[str, SearchHit]:
    """Map short prompt citation markers (S1, S2, ...) to retrieved SearchHits."""
    return {f"S{idx}": hit for idx, hit in enumerate(hits, start=1)}


def hits_to_citations(hits: list[SearchHit], selected_ids: list[str] | None = None) -> list[CitationItem]:
    """Convert retrieved hits (optionally filtered to cited marker IDs) into CitationItems."""
    citation_map = build_citation_map(hits)
    items: list[CitationItem] = []
    if selected_ids is not None:
        ordered_keys = []
        seen: set[str] = set()
        for cid in selected_ids:
            if cid in citation_map and cid not in seen:
                ordered_keys.append(cid)
                seen.add(cid)
    else:
        ordered_keys = list(citation_map.keys())

    for cid in ordered_keys:
        hit = citation_map[cid]
        items.append(
            CitationItem(
                citation_id=cid,
                chunk_id=hit.chunk_id,
                document_id=hit.document_id,
                title=hit.title,
                department=hit.department,
                version=hit.version,
                section_heading=hit.section_heading,
                source_filename=hit.source_filename,
                source_reference=hit.source_reference,
                excerpt=_excerpt(hit.content),
                similarity_score=hit.similarity_score,
            )
        )
    return items


def _normalize_numeric_token(token: str) -> str:
    return token.replace(",", "").strip()


def validate_generated_answer(
    answer_text: str,
    hits: list[SearchHit],
    cited_ids: list[str] | None = None,
) -> tuple[bool, list[str], list[CitationItem]]:
    """Verify citation markers exist and substantive numbers/dates/IDs appear in cited evidence.

    Note: passing this check verifies explicit citations and token-level numeric/ID grounding,
    not full logical entailment. Any failure triggers safe extractive fallback.
    """
    issues: list[str] = []
    cleaned = answer_text.strip()
    if not cleaned:
        return False, ["Generated answer was empty"], []

    citation_map = build_citation_map(hits)
    inline_tags = _CITATION_TAG_RE.findall(cleaned)
    raw_ids = list(cited_ids or []) + [t for t in inline_tags if t.startswith("S")]

    valid_ids: list[str] = []
    seen: set[str] = set()
    for cid in raw_ids:
        if cid not in citation_map:
            issues.append(f"Answer cited unknown source identifier '{cid}'")
            continue
        if cid not in seen:
            valid_ids.append(cid)
            seen.add(cid)

    if not valid_ids:
        issues.append("Answer did not include any valid citation referencing retrieved evidence")
        return False, issues, []

    cited_hits = [citation_map[cid] for cid in valid_ids]
    evidence_corpus = "\n".join(
        f"{h.document_id} {h.title} {h.section_heading} {h.effective_date} {h.version} {h.content}"
        for h in cited_hits
    )
    evidence_numbers = {
        _normalize_numeric_token(tok) for tok in _CLAIM_NUMBER_RE.findall(evidence_corpus)
    }
    evidence_policy_ids = set(_POLICY_ID_RE.findall(evidence_corpus))

    # Remove citation tags like [S1] before checking claim numbers so markers aren't flagged.
    answer_without_tags = _CITATION_TAG_RE.sub("", cleaned)
    # Strip numbered list prefixes like "1. " at line start
    answer_no_list_nums = re.sub(r"(?m)^\s*\d+\.\s+", "", answer_without_tags)

    for policy_id in sorted(set(_POLICY_ID_RE.findall(answer_no_list_nums))):
        if policy_id not in evidence_policy_ids:
            issues.append(f"Policy ID '{policy_id}' is not supported by cited chunks")

    for num_tok in sorted(set(_CLAIM_NUMBER_RE.findall(answer_no_list_nums))):
        norm = _normalize_numeric_token(num_tok)
        if norm in _STOP_NUMBERS:
            continue
        # Handle plain digits inside "$600" or "4%" already covered in evidence_corpus
        if norm not in evidence_numbers:
            bare = norm.lstrip("$").rstrip("%")
            if bare not in evidence_numbers:
                issues.append(f"Numeric/date claim '{num_tok}' not found in cited evidence")

    citations = hits_to_citations(hits, selected_ids=valid_ids)
    return len(issues) == 0, issues, citations
