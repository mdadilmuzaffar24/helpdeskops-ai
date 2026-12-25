"""Pydantic schemas for the Phase 2 RAG & Policy Knowledge Engine API."""

from typing import Literal

from pydantic import BaseModel, Field


DepartmentFilter = Literal["HR", "IT"]


class SearchRequest(BaseModel):
    """Request payload for POST /api/v1/knowledge/search."""

    query: str = Field(..., min_length=2, max_length=1000, description="Natural-language policy query")
    department: DepartmentFilter | None = Field(default=None, description="Optional department filter")
    category: str | None = Field(default=None, max_length=120, description="Optional category filter")
    document_id: str | None = Field(default=None, max_length=64, description="Optional document ID filter")
    top_k: int | None = Field(default=None, ge=1, le=20, description="Maximum number of chunks to return")
    min_score: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Optional minimum cosine similarity threshold (raw similarity, not probability)",
    )


class SearchHitSchema(BaseModel):
    """Single retrieved policy chunk."""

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
    similarity_score: float = Field(
        ...,
        description="Raw cosine similarity score from Qdrant (not a calibrated probability)",
    )


class SearchResponse(BaseModel):
    """Response payload for POST /api/v1/knowledge/search."""

    request_id: str
    query: str
    retrieval_mode: Literal["semantic_qdrant"]
    embedding_model: str
    has_sufficient_evidence: bool
    top_similarity_score: float | None
    processing_ms: float = Field(..., ge=0.0)
    results: list[SearchHitSchema]


class AskRequest(BaseModel):
    """Request payload for POST /api/v1/knowledge/ask."""

    question: str = Field(
        ...,
        min_length=3,
        max_length=1000,
        description="Employee HR or IT policy question",
    )
    department: DepartmentFilter | None = Field(default=None)
    category: str | None = Field(default=None, max_length=120)
    top_k: int | None = Field(default=None, ge=1, le=12)
    min_score: float | None = Field(default=None, ge=0.0, le=1.0)


class CitationSchema(BaseModel):
    """Structured citation anchored to a retrieved policy chunk."""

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


class AskResponse(BaseModel):
    """Response payload for POST /api/v1/knowledge/ask."""

    request_id: str
    question: str
    answer: str
    answer_status: Literal["grounded", "extractive_fallback", "insufficient_evidence"] = Field(
        ...,
        description=(
            "'grounded' indicates the LLM response passed citation-ID and extracted "
            "factual-token (number/date/policy-ID) checks against retrieved excerpts. "
            "It does not represent full semantic entailment or guarantee hallucination-free output."
        ),
    )
    retrieval_mode: Literal["semantic_qdrant"]
    generation_mode: Literal["groq_llm", "extractive_fallback", "abstention"]
    grounding_verified: bool = Field(
        ...,
        description=(
            "True when citation IDs and extracted numeric/date/policy-ID tokens matched "
            "cited excerpts (or when returning direct extractive quotes/abstention). "
            "Does not assert full semantic entailment."
        ),
    )
    grounding_check_scope: Literal[
        "citation_and_token_validation",
        "extractive_quote",
        "abstention_no_claims",
    ] = Field(
        ...,
        description="Explicit scope of the automated verification check performed on this answer.",
    )
    grounding_issues: list[str]
    model_name: str | None
    citations: list[CitationSchema]
    supporting_evidence: list[SearchHitSchema]
    processing_ms: float = Field(..., ge=0.0)
    llm_duration_ms: float | None = Field(default=None, ge=0.0)


class DocumentSummarySchema(BaseModel):
    """Indexed policy document metadata summary."""

    document_id: str
    title: str
    department: str
    category: str
    version: str
    effective_date: str
    owner: str
    source_filename: str
    content_hash: str
    embedding_model: str
    chunk_count: int = Field(..., ge=0)


class DocumentListResponse(BaseModel):
    """Paginated response payload for GET /api/v1/knowledge/documents."""

    total: int = Field(..., ge=0)
    limit: int = Field(..., ge=1)
    offset: int = Field(..., ge=0)
    documents: list[DocumentSummarySchema]


class KnowledgeStatsResponse(BaseModel):
    """Real live statistics for GET /api/v1/knowledge/stats."""

    collection_available: bool
    collection_name: str
    embedding_model: str
    vector_dimension: int | None
    distance_metric: str | None
    total_documents: int = Field(..., ge=0)
    total_chunks: int = Field(..., ge=0)
    hr_documents: int = Field(..., ge=0)
    it_documents: int = Field(..., ge=0)
    groq_configured: bool
    groq_model: str
    chunk_size_chars: int
    chunk_overlap_chars: int
