"""FastAPI endpoints for the Phase 2 RAG & Policy Knowledge Engine."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.rag.embeddings import EmbeddingError
from app.rag.qdrant_store import CollectionConfigMismatchError, VectorStoreError
from app.schemas.knowledge import (
    AskRequest,
    AskResponse,
    DepartmentFilter,
    DocumentListResponse,
    KnowledgeStatsResponse,
    SearchRequest,
    SearchResponse,
)
from app.services.knowledge_service import KnowledgeService, get_knowledge_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/knowledge", tags=["knowledge"])


@router.post("/search", response_model=SearchResponse)
async def search_policies(
    payload: SearchRequest,
    service: KnowledgeService = Depends(get_knowledge_service),
) -> SearchResponse:
    """Perform semantic similarity search over indexed HR and IT policy chunks."""
    try:
        return await service.search(
            query=payload.query,
            top_k=payload.top_k,
            min_score=payload.min_score,
            department=payload.department,
            category=payload.category,
            document_id=payload.document_id,
        )
    except CollectionConfigMismatchError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except (EmbeddingError, VectorStoreError) as exc:
        logger.error("Knowledge search failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Knowledge retrieval service is temporarily unavailable.",
        ) from exc


@router.post("/ask", response_model=AskResponse)
async def ask_policy_question(
    payload: AskRequest,
    service: KnowledgeService = Depends(get_knowledge_service),
) -> AskResponse:
    """Answer an employee policy question grounded strictly in retrieved evidence."""
    try:
        return await service.ask(
            question=payload.question,
            top_k=payload.top_k,
            min_score=payload.min_score,
            department=payload.department,
            category=payload.category,
        )
    except CollectionConfigMismatchError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except (EmbeddingError, VectorStoreError) as exc:
        logger.error("Knowledge ask failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Knowledge engine is temporarily unavailable.",
        ) from exc


@router.get("/documents", response_model=DocumentListResponse)
async def list_indexed_documents(
    department: DepartmentFilter | None = Query(default=None),
    category: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    service: KnowledgeService = Depends(get_knowledge_service),
) -> DocumentListResponse:
    """List indexed policy documents stored in Qdrant with pagination."""
    try:
        return service.list_documents(
            department=department,
            category=category,
            limit=limit,
            offset=offset,
        )
    except VectorStoreError as exc:
        logger.error("Listing indexed documents failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Vector database is temporarily unavailable.",
        ) from exc


@router.get("/stats", response_model=KnowledgeStatsResponse)
async def get_knowledge_stats(
    service: KnowledgeService = Depends(get_knowledge_service),
) -> KnowledgeStatsResponse:
    """Return real-time statistics for the indexed policy knowledge base."""
    try:
        return service.get_stats()
    except VectorStoreError as exc:
        logger.error("Fetching knowledge stats failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Vector database is temporarily unavailable.",
        ) from exc
