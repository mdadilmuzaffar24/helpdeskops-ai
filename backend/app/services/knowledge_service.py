"""High-level orchestration service for policy search, Q&A, listing, and stats."""

import logging
import time
import uuid
from functools import lru_cache

from app.core.config import Settings, get_settings
from app.rag.answer_generator import AnswerGenerator
from app.rag.embeddings import FastEmbedService
from app.rag.qdrant_store import QdrantVectorStore
from app.rag.retrieval import RetrievalEngine
from app.schemas.knowledge import (
    AskResponse,
    CitationSchema,
    DocumentListResponse,
    DocumentSummarySchema,
    KnowledgeStatsResponse,
    SearchHitSchema,
    SearchResponse,
)
from app.services.groq_service import GroqService

logger = logging.getLogger(__name__)


class KnowledgeService:
    """Coordinates embeddings, Qdrant retrieval, Groq generation, and observability."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.embedding_service = FastEmbedService(
            model_name=settings.embedding_model,
            cache_dir=settings.fastembed_cache_path,
        )
        self.vector_store = QdrantVectorStore(
            url=settings.qdrant_url,
            collection_name=settings.qdrant_collection_name,
            api_key=(
                settings.qdrant_api_key.get_secret_value()
                if settings.qdrant_api_key
                else None
            ),
            timeout=settings.qdrant_timeout_seconds,
        )
        self.retrieval_engine = RetrievalEngine(
            vector_store=self.vector_store,
            embedding_service=self.embedding_service,
            default_top_k=settings.rag_top_k,
            default_min_score=settings.rag_min_relevance_score,
        )
        self.groq_service = GroqService(
            api_key=(
                settings.groq_api_key.get_secret_value()
                if settings.groq_api_key
                else None
            ),
            model_name=settings.groq_llm_model,
            timeout_seconds=settings.groq_timeout_seconds,
            max_tokens=settings.groq_max_tokens,
            temperature=settings.groq_temperature,
            max_retries=settings.groq_max_retries,
        )
        self.answer_generator = AnswerGenerator(groq_service=self.groq_service)

    async def close(self) -> None:
        """Close external Qdrant and Groq clients cleanly."""
        self.vector_store.close()
        await self.groq_service.close()

    async def search(
        self,
        query: str,
        top_k: int | None = None,
        min_score: float | None = None,
        department: str | None = None,
        category: str | None = None,
        document_id: str | None = None,
    ) -> SearchResponse:
        request_id = str(uuid.uuid4())
        start = time.perf_counter()
        result = await self.retrieval_engine.retrieve(
            query=query,
            top_k=top_k,
            min_score=min_score,
            department=department,
            category=category,
            document_id=document_id,
        )
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            "knowledge.search request_id=%s hits=%d sufficient=%s top_score=%s duration_ms=%.2f",
            request_id,
            len(result.hits),
            result.has_sufficient_evidence,
            result.top_similarity_score,
            duration_ms,
        )

        return SearchResponse(
            request_id=request_id,
            query=result.normalized_query,
            retrieval_mode=result.retrieval_mode,
            embedding_model=self.settings.embedding_model,
            has_sufficient_evidence=result.has_sufficient_evidence,
            top_similarity_score=result.top_similarity_score,
            processing_ms=duration_ms,
            results=[
                SearchHitSchema(
                    chunk_id=h.chunk_id,
                    document_id=h.document_id,
                    title=h.title,
                    department=h.department,
                    category=h.category,
                    version=h.version,
                    effective_date=h.effective_date,
                    section_heading=h.section_heading,
                    source_filename=h.source_filename,
                    source_reference=h.source_reference,
                    content=h.content,
                    similarity_score=h.similarity_score,
                )
                for h in result.hits
            ],
        )

    async def ask(
        self,
        question: str,
        top_k: int | None = None,
        min_score: float | None = None,
        department: str | None = None,
        category: str | None = None,
    ) -> AskResponse:
        request_id = str(uuid.uuid4())
        start = time.perf_counter()

        retrieval = await self.retrieval_engine.retrieve(
            query=question,
            top_k=top_k,
            min_score=min_score,
            department=department,
            category=category,
        )
        generated = await self.answer_generator.generate(query=question, retrieval=retrieval)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        logger.info(
            "knowledge.ask request_id=%s status=%s mode=%s hits=%d citations=%d "
            "llm_ms=%s total_ms=%.2f",
            request_id,
            generated.answer_status,
            generated.generation_mode,
            len(retrieval.hits),
            len(generated.citations),
            generated.llm_duration_ms,
            duration_ms,
        )

        return AskResponse(
            request_id=request_id,
            question=retrieval.normalized_query,
            answer=generated.answer,
            answer_status=generated.answer_status,
            retrieval_mode=retrieval.retrieval_mode,
            generation_mode=generated.generation_mode,
            grounding_verified=generated.grounding_verified,
            grounding_check_scope=generated.grounding_check_scope,
            grounding_issues=generated.grounding_issues,
            model_name=generated.model_name,
            citations=[
                CitationSchema(
                    citation_id=c.citation_id,
                    chunk_id=c.chunk_id,
                    document_id=c.document_id,
                    title=c.title,
                    department=c.department,
                    version=c.version,
                    section_heading=c.section_heading,
                    source_filename=c.source_filename,
                    source_reference=c.source_reference,
                    excerpt=c.excerpt,
                    similarity_score=c.similarity_score,
                )
                for c in generated.citations
            ],
            supporting_evidence=[
                SearchHitSchema(
                    chunk_id=h.chunk_id,
                    document_id=h.document_id,
                    title=h.title,
                    department=h.department,
                    category=h.category,
                    version=h.version,
                    effective_date=h.effective_date,
                    section_heading=h.section_heading,
                    source_filename=h.source_filename,
                    source_reference=h.source_reference,
                    content=h.content,
                    similarity_score=h.similarity_score,
                )
                for h in retrieval.hits
            ],
            processing_ms=duration_ms,
            llm_duration_ms=generated.llm_duration_ms,
        )

    def list_documents(
        self,
        department: str | None = None,
        category: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> DocumentListResponse:
        docs, total = self.vector_store.list_documents(
            department=department,
            category=category,
            limit=limit,
            offset=offset,
        )
        return DocumentListResponse(
            total=total,
            limit=limit,
            offset=offset,
            documents=[DocumentSummarySchema(**d) for d in docs],
        )

    def get_stats(self) -> KnowledgeStatsResponse:
        stats = self.vector_store.get_stats(
            configured_embedding_model=self.settings.embedding_model
        )
        return KnowledgeStatsResponse(
            **stats,
            groq_configured=self.groq_service.is_configured,
            groq_model=self.settings.groq_llm_model,
            chunk_size_chars=self.settings.rag_chunk_size,
            chunk_overlap_chars=self.settings.rag_chunk_overlap,
        )


@lru_cache
def get_knowledge_service() -> KnowledgeService:
    """Return cached process-wide KnowledgeService instance."""
    return KnowledgeService(get_settings())
