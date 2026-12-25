"""Internal data models for the HelpDeskOps AI RAG pipeline."""

from dataclasses import dataclass, field
from typing import Literal


@dataclass(frozen=True)
class RawPolicyFile:
    """Trusted file loaded from disk before metadata parsing."""

    path: str
    source_filename: str
    extension: str
    raw_text: str


@dataclass(frozen=True)
class PolicyMetadata:
    """Validated policy document metadata."""

    document_id: str
    title: str
    department: str
    category: str
    version: str
    effective_date: str
    owner: str
    source_filename: str
    status: str = "active"


@dataclass(frozen=True)
class PolicyDocument:
    """Parsed, normalized policy document ready for chunking."""

    metadata: PolicyMetadata
    body: str
    content_hash: str


@dataclass(frozen=True)
class PolicyChunk:
    """Section-aware chunk prepared for embedding and Qdrant upsert."""

    chunk_id: str
    document_id: str
    title: str
    department: str
    category: str
    version: str
    effective_date: str
    owner: str
    section_heading: str
    section_index: int
    chunk_index: int
    source_filename: str
    source_reference: str
    content: str
    embed_text: str
    content_hash: str
    doc_content_hash: str
    char_count: int


@dataclass(frozen=True)
class SearchHit:
    """Single retrieved policy chunk with cosine similarity score."""

    chunk_id: str
    document_id: str
    title: str
    department: str
    category: str
    version: str
    effective_date: str
    section_heading: str
    source_filename: str
    source_reference: str
    content: str
    content_hash: str
    embedding_model: str
    similarity_score: float


@dataclass
class RetrievalResult:
    """Result from the retrieval engine including evidence sufficiency."""

    normalized_query: str
    hits: list[SearchHit]
    has_sufficient_evidence: bool
    retrieval_mode: Literal["semantic_qdrant"] = "semantic_qdrant"
    top_similarity_score: float | None = None
    reason: str | None = None


@dataclass
class IngestionSummary:
    """Summary metrics from an ingestion pipeline run."""

    collection_name: str
    embedding_model: str
    vector_dimension: int | None
    dry_run: bool
    discovered_files: int = 0
    indexed_documents: int = 0
    skipped_documents: int = 0
    failed_documents: int = 0
    chunks_created: int = 0
    chunks_upserted: int = 0
    stale_chunks_deleted: int = 0
    duration_ms: float = 0.0
    errors: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class CitationItem:
    """Validated citation pointing to a retrieved policy chunk."""

    citation_id: str
    chunk_id: str
    document_id: str
    title: str
    department: str
    version: str
    section_heading: str
    source_filename: str
    source_reference: str
    excerpt: str
    similarity_score: float


@dataclass
class GeneratedAnswer:
    """Final grounded answer payload produced by AnswerGenerator."""

    answer: str
    answer_status: Literal["grounded", "extractive_fallback", "insufficient_evidence"]
    generation_mode: Literal["groq_llm", "extractive_fallback", "abstention"]
    citations: list[CitationItem]
    grounding_verified: bool
    grounding_check_scope: Literal[
        "citation_and_token_validation",
        "extractive_quote",
        "abstention_no_claims",
    ] = "citation_and_token_validation"
    grounding_issues: list[str] = field(default_factory=list)
    model_name: str | None = None
    llm_duration_ms: float | None = None
