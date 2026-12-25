"""Section-aware policy chunking with deterministic IDs and content hashing.

Chunk sizes and overlaps are measured in Unicode **characters** (not tokens).
As a rough guide for English prose, 900 characters corresponds to ~180–220 tokens,
which keeps policy sections cohesive while fitting comfortably inside the
512-token context window of BAAI/bge-small-en-v1.5.
"""

import re
import uuid

from app.rag.metadata_parser import compute_sha256
from app.rag.models import PolicyChunk, PolicyDocument

_CHUNK_NAMESPACE = uuid.UUID("7f3d58c4-9c12-4d3b-a971-4e6c1e2a5001")
_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+?)\s*$")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def make_deterministic_chunk_id(
    document_id: str,
    version: str,
    section_index: int,
    chunk_index: int,
    content_hash: str,
) -> str:
    """Create a deterministic UUIDv5 chunk identifier compatible with Qdrant point IDs."""
    seed = f"{document_id}|v{version}|s{section_index}|c{chunk_index}|{content_hash}"
    return str(uuid.uuid5(_CHUNK_NAMESPACE, seed))


def _split_by_headings(body: str, fallback_title: str) -> list[tuple[str, str]]:
    """Split Markdown content into (section_heading, section_body) tuples.

    Skips standalone top-level `# Title` lines that merely repeat the document title,
    and preserves `##` / `###` headings as section boundaries.
    """
    sections: list[tuple[str, list[str]]] = []
    current_heading = fallback_title
    current_lines: list[str] = []

    for line in body.split("\n"):
        heading_match = _HEADING_RE.match(line.strip())
        if heading_match:
            level = len(heading_match.group(1))
            heading_text = heading_match.group(2).strip()
            # Flush previous section if it has non-empty body text
            if "\n".join(current_lines).strip():
                sections.append((current_heading, current_lines))
            current_lines = []
            if level == 1 and heading_text.lower() == fallback_title.lower():
                current_heading = fallback_title
            else:
                current_heading = heading_text
            continue
        current_lines.append(line)

    if "\n".join(current_lines).strip():
        sections.append((current_heading, current_lines))

    return [(heading, "\n".join(lines).strip()) for heading, lines in sections if "\n".join(lines).strip()]


def _split_oversized_text(text: str, chunk_size: int, chunk_overlap: int) -> list[str]:
    """Split a long section along paragraph, sentence, or word boundaries with overlap."""
    if len(text) <= chunk_size:
        return [text]

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    units: list[str] = []
    for paragraph in paragraphs:
        if len(paragraph) <= chunk_size:
            units.append(paragraph)
        else:
            # Break long paragraph into sentences
            sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(paragraph) if s.strip()]
            for sentence in sentences:
                if len(sentence) <= chunk_size:
                    units.append(sentence)
                else:
                    # Hard word-boundary split for exceptionally long lines/tables
                    words = sentence.split()
                    buf = ""
                    for word in words:
                        candidate = f"{buf} {word}".strip()
                        if len(candidate) > chunk_size and buf:
                            units.append(buf)
                            buf = word
                        else:
                            buf = candidate
                    if buf:
                        units.append(buf)

    chunks: list[str] = []
    current = ""
    for unit in units:
        if not current:
            current = unit
            continue
        sep = "\n\n" if ("\n" in current or "\n" in unit) else " "
        if len(current) + len(sep) + len(unit) <= chunk_size:
            current = f"{current}{sep}{unit}"
        else:
            chunks.append(current.strip())
            if chunk_overlap > 0:
                tail = current[-chunk_overlap:]
                # Start overlap on a clean word boundary when possible
                space_idx = tail.find(" ")
                if space_idx != -1 and space_idx < len(tail) - 1:
                    tail = tail[space_idx + 1 :]
                current = f"{tail}{sep}{unit}".strip()
            else:
                current = unit

    if current.strip():
        chunks.append(current.strip())

    return [c for c in chunks if c.strip()]


def chunk_policy_document(
    document: PolicyDocument,
    chunk_size: int = 900,
    chunk_overlap: int = 150,
) -> list[PolicyChunk]:
    """Split a PolicyDocument into section-aware chunks with deterministic metadata."""
    if chunk_size < 100:
        raise ValueError("chunk_size must be at least 100 characters")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be >= 0 and strictly less than chunk_size")

    meta = document.metadata
    sections = _split_by_headings(document.body, fallback_title=meta.title)
    if not sections:
        return []

    policy_chunks: list[PolicyChunk] = []
    for section_index, (section_heading, section_body) in enumerate(sections):
        # Keep short policy sections intact as a single chunk.
        parts = _split_oversized_text(section_body, chunk_size=chunk_size, chunk_overlap=chunk_overlap)
        for chunk_index, part_text in enumerate(parts):
            cleaned = part_text.strip()
            if not cleaned:
                continue

            source_reference = f"{meta.document_id} v{meta.version} | {section_heading}"
            # Contextualized embedding text improves semantic matching for paraphrased queries.
            embed_text = (
                f"Department: {meta.department} | Policy: {meta.title} ({meta.document_id}) | "
                f"Section: {section_heading}\n{cleaned}"
            )
            chunk_hash = compute_sha256(f"{source_reference}\n{cleaned}")
            chunk_id = make_deterministic_chunk_id(
                document_id=meta.document_id,
                version=meta.version,
                section_index=section_index,
                chunk_index=chunk_index,
                content_hash=chunk_hash,
            )

            policy_chunks.append(
                PolicyChunk(
                    chunk_id=chunk_id,
                    document_id=meta.document_id,
                    title=meta.title,
                    department=meta.department,
                    category=meta.category,
                    version=meta.version,
                    effective_date=meta.effective_date,
                    owner=meta.owner,
                    section_heading=section_heading,
                    section_index=section_index,
                    chunk_index=chunk_index,
                    source_filename=meta.source_filename,
                    source_reference=source_reference,
                    content=cleaned,
                    embed_text=embed_text,
                    content_hash=chunk_hash,
                    doc_content_hash=document.content_hash,
                    char_count=len(cleaned),
                )
            )

    return policy_chunks
