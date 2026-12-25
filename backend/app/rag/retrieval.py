"""Semantic policy retrieval engine with filtering, deduplication, and abstention."""

import re

from app.rag.embeddings import FastEmbedService
from app.rag.models import RetrievalResult, SearchHit
from app.rag.qdrant_store import QdrantVectorStore

_WHITESPACE_RE = re.compile(r"\s+")


def normalize_query(query: str) -> str:
    """Normalize whitespace and trim user query text."""
    return _WHITESPACE_RE.sub(" ", query).strip()


def deduplicate_hits(hits: list[SearchHit]) -> list[SearchHit]:
    """Remove duplicate chunks by chunk_id or identical normalized content."""
    seen_ids: set[str] = set()
    seen_content: set[str] = set()
    deduped: list[SearchHit] = []
    for hit in hits:
        content_sig = _WHITESPACE_RE.sub(" ", hit.content.lower()).strip()
        if hit.chunk_id in seen_ids or content_sig in seen_content:
            continue
        seen_ids.add(hit.chunk_id)
        seen_content.add(content_sig)
        deduped.append(hit)
    return deduped


class RetrievalEngine:
    """Embeds user queries and retrieves threshold-filtered policy evidence from Qdrant."""

    def __init__(
        self,
        vector_store: QdrantVectorStore,
        embedding_service: FastEmbedService,
        default_top_k: int = 5,
        default_min_score: float = 0.55,
    ) -> None:
        self.vector_store = vector_store
        self.embedding_service = embedding_service
        self.default_top_k = default_top_k
        self.default_min_score = default_min_score

    async def retrieve(
        self,
        query: str,
        top_k: int | None = None,
        min_score: float | None = None,
        department: str | None = None,
        category: str | None = None,
        document_id: str | None = None,
    ) -> RetrievalResult:
        """Run semantic search with relevance thresholding and evidence sufficiency check."""
        normalized = normalize_query(query)
        k = top_k if top_k is not None else self.default_top_k
        threshold = min_score if min_score is not None else self.default_min_score

        if not normalized:
            return RetrievalResult(
                normalized_query="",
                hits=[],
                has_sufficient_evidence=False,
                top_similarity_score=None,
                reason="Empty query",
            )

        query_vector = await self.embedding_service.aembed_query(normalized)
        # Fetch slightly more than k to allow deduplication + thresholding without starving results.
        raw_hits = self.vector_store.search(
            query_vector=query_vector,
            top_k=max(k * 2, k),
            department=department,
            category=category,
            document_id=document_id,
            expected_embedding_model=self.embedding_service.model_name,
        )

        # Ensure descending similarity order and remove duplicates
        sorted_hits = sorted(raw_hits, key=lambda h: h.similarity_score, reverse=True)
        unique_hits = deduplicate_hits(sorted_hits)
        top_score = unique_hits[0].similarity_score if unique_hits else None

        filtered = [h for h in unique_hits if h.similarity_score >= threshold][:k]

        if not filtered:
            return RetrievalResult(
                normalized_query=normalized,
                hits=[],
                has_sufficient_evidence=False,
                top_similarity_score=top_score,
                reason=(
                    "No policy chunks met the minimum cosine similarity threshold "
                    f"({threshold:.2f}; highest observed={top_score:.3f})"
                    if top_score is not None
                    else "No indexed policy chunks matched the query filters"
                ),
            )

        return RetrievalResult(
            normalized_query=normalized,
            hits=filtered,
            has_sufficient_evidence=True,
            top_similarity_score=filtered[0].similarity_score,
            reason=None,
        )
