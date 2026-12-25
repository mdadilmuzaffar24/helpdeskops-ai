"""Qdrant vector store integration compatible with Qdrant server v1.13.x."""

import logging
from typing import Any

from qdrant_client import QdrantClient, models

from app.rag.models import PolicyChunk, SearchHit

logger = logging.getLogger(__name__)


class VectorStoreError(RuntimeError):
    """Base error for Qdrant vector store operations."""


class CollectionConfigMismatchError(VectorStoreError):
    """Raised when an existing collection has incompatible vector size or distance."""


class QdrantVectorStore:
    """Manages a single versioned Qdrant policy collection safely."""

    def __init__(
        self,
        url: str,
        collection_name: str,
        api_key: str | None = None,
        timeout: float = 10.0,
    ) -> None:
        self.url = url
        self.collection_name = collection_name
        self._api_key = api_key if api_key else None
        self.timeout = timeout
        self._client: QdrantClient | None = None

    @property
    def client(self) -> QdrantClient:
        if self._client is None:
            self._client = QdrantClient(
                url=self.url,
                api_key=self._api_key,
                timeout=self.timeout,
            )
        return self._client

    def close(self) -> None:
        """Close underlying HTTP client resources cleanly."""
        if self._client is not None:
            try:
                self._client.close()
            except Exception:
                pass
            self._client = None

    def collection_exists(self) -> bool:
        try:
            return bool(self.client.collection_exists(self.collection_name))
        except Exception as exc:
            logger.error("Failed checking Qdrant collection existence: %s", type(exc).__name__)
            raise VectorStoreError(f"Qdrant unavailable ({type(exc).__name__})") from exc

    def _validate_existing_collection(self, expected_dimension: int) -> None:
        info = self.client.get_collection(self.collection_name)
        vectors_cfg = info.config.params.vectors
        if not isinstance(vectors_cfg, models.VectorParams):
            raise CollectionConfigMismatchError(
                f"Collection '{self.collection_name}' uses an unsupported vector configuration "
                f"(expected single dense VectorParams)."
            )
        if vectors_cfg.size != expected_dimension:
            raise CollectionConfigMismatchError(
                f"Collection '{self.collection_name}' dimension mismatch: existing={vectors_cfg.size}, "
                f"expected={expected_dimension}. Refusing to overwrite or mix embeddings; "
                f"use a new versioned collection or migrate explicitly."
            )
        if vectors_cfg.distance != models.Distance.COSINE:
            raise CollectionConfigMismatchError(
                f"Collection '{self.collection_name}' distance mismatch: existing={vectors_cfg.distance}, "
                f"expected={models.Distance.COSINE}. Refusing to modify populated collection."
            )

    def ensure_collection(self, expected_dimension: int) -> None:
        """Initialize the collection if missing, or strictly validate existing config."""
        if self.collection_exists():
            self._validate_existing_collection(expected_dimension)
            return

        logger.info(
            "Creating Qdrant collection '%s' (size=%d, distance=Cosine)",
            self.collection_name,
            expected_dimension,
        )
        self.client.create_collection(
            collection_name=self.collection_name,
            vectors_config=models.VectorParams(
                size=expected_dimension,
                distance=models.Distance.COSINE,
            ),
        )
        # Create keyword payload indexes for efficient filtering & stale-chunk cleanup
        for field_name in ("document_id", "department", "category", "version", "doc_content_hash", "embedding_model"):
            try:
                self.client.create_payload_index(
                    collection_name=self.collection_name,
                    field_name=field_name,
                    field_schema=models.PayloadSchemaType.KEYWORD,
                )
            except Exception as exc:
                logger.warning("Payload index creation skipped for '%s': %s", field_name, exc)

    def get_document_records(self, document_id: str) -> list[dict[str, Any]]:
        """Fetch existing point IDs and metadata hashes for a single document_id."""
        if not self.collection_exists():
            return []

        records: list[dict[str, Any]] = []
        offset: Any = None
        doc_filter = models.Filter(
            must=[
                models.FieldCondition(
                    key="document_id",
                    match=models.MatchValue(value=document_id),
                )
            ]
        )
        while True:
            points, next_offset = self.client.scroll(
                collection_name=self.collection_name,
                scroll_filter=doc_filter,
                with_payload=["document_id", "version", "doc_content_hash", "content_hash", "embedding_model"],
                with_vectors=False,
                limit=256,
                offset=offset,
            )
            for point in points:
                payload = point.payload or {}
                records.append({"id": str(point.id), "payload": payload})
            if next_offset is None:
                break
            offset = next_offset
        return records

    def upsert_chunks(
        self,
        chunks: list[PolicyChunk],
        vectors: list[list[float]],
        embedding_model: str,
    ) -> int:
        """Upsert a batch of policy chunks and their dense vectors into Qdrant."""
        if len(chunks) != len(vectors):
            raise VectorStoreError("Chunk count does not match vector count")
        if not chunks:
            return 0

        self.ensure_collection(expected_dimension=len(vectors[0]))

        points: list[models.PointStruct] = []
        for chunk, vec in zip(chunks, vectors, strict=True):
            payload = {
                "document_id": chunk.document_id,
                "chunk_id": chunk.chunk_id,
                "title": chunk.title,
                "department": chunk.department,
                "category": chunk.category,
                "version": chunk.version,
                "effective_date": chunk.effective_date,
                "owner": chunk.owner,
                "section_heading": chunk.section_heading,
                "section_index": chunk.section_index,
                "chunk_index": chunk.chunk_index,
                "source_filename": chunk.source_filename,
                "source_reference": chunk.source_reference,
                "content": chunk.content,
                "content_hash": chunk.content_hash,
                "doc_content_hash": chunk.doc_content_hash,
                "embedding_model": embedding_model,
                "char_count": chunk.char_count,
            }
            points.append(
                models.PointStruct(id=chunk.chunk_id, vector=vec, payload=payload)
            )

        self.client.upsert(collection_name=self.collection_name, points=points, wait=True)
        return len(points)

    def delete_points(self, point_ids: list[str]) -> int:
        """Delete stale point IDs from the collection."""
        if not point_ids:
            return 0
        self.client.delete(
            collection_name=self.collection_name,
            points_selector=models.PointIdsList(points=point_ids),
            wait=True,
        )
        return len(point_ids)

    def search(
        self,
        query_vector: list[float],
        top_k: int = 5,
        department: str | None = None,
        category: str | None = None,
        document_id: str | None = None,
        expected_embedding_model: str | None = None,
    ) -> list[SearchHit]:
        """Run filtered cosine similarity search via Qdrant query_points API."""
        if not self.collection_exists():
            return []

        self._validate_existing_collection(expected_dimension=len(query_vector))

        must_conditions: list[models.Condition] = []
        if department:
            must_conditions.append(
                models.FieldCondition(
                    key="department",
                    match=models.MatchValue(value=department.strip().upper()),
                )
            )
        if category:
            must_conditions.append(
                models.FieldCondition(
                    key="category",
                    match=models.MatchValue(value=category.strip()),
                )
            )
        if document_id:
            must_conditions.append(
                models.FieldCondition(
                    key="document_id",
                    match=models.MatchValue(value=document_id.strip()),
                )
            )
        if expected_embedding_model:
            must_conditions.append(
                models.FieldCondition(
                    key="embedding_model",
                    match=models.MatchValue(value=expected_embedding_model),
                )
            )

        query_filter = models.Filter(must=must_conditions) if must_conditions else None
        response = self.client.query_points(
            collection_name=self.collection_name,
            query=query_vector,
            query_filter=query_filter,
            limit=max(1, top_k),
            with_payload=True,
            with_vectors=False,
        )

        hits: list[SearchHit] = []
        for point in response.points:
            p = point.payload or {}
            hits.append(
                SearchHit(
                    chunk_id=str(p.get("chunk_id", point.id)),
                    document_id=str(p.get("document_id", "")),
                    title=str(p.get("title", "")),
                    department=str(p.get("department", "")),
                    category=str(p.get("category", "")),
                    version=str(p.get("version", "")),
                    effective_date=str(p.get("effective_date", "")),
                    section_heading=str(p.get("section_heading", "")),
                    source_filename=str(p.get("source_filename", "")),
                    source_reference=str(p.get("source_reference", "")),
                    content=str(p.get("content", "")),
                    content_hash=str(p.get("content_hash", "")),
                    embedding_model=str(p.get("embedding_model", "")),
                    similarity_score=round(float(point.score), 6),
                )
            )
        return hits

    def list_documents(
        self,
        department: str | None = None,
        category: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[dict[str, Any]], int]:
        """Aggregate unique indexed documents directly from Qdrant payloads."""
        if not self.collection_exists():
            return [], 0

        must_conditions: list[models.Condition] = []
        if department:
            must_conditions.append(
                models.FieldCondition(
                    key="department",
                    match=models.MatchValue(value=department.strip().upper()),
                )
            )
        if category:
            must_conditions.append(
                models.FieldCondition(
                    key="category",
                    match=models.MatchValue(value=category.strip()),
                )
            )
        scroll_filter = models.Filter(must=must_conditions) if must_conditions else None

        docs_by_id: dict[str, dict[str, Any]] = {}
        scroll_offset: Any = None
        while True:
            points, next_offset = self.client.scroll(
                collection_name=self.collection_name,
                scroll_filter=scroll_filter,
                with_payload=[
                    "document_id",
                    "title",
                    "department",
                    "category",
                    "version",
                    "effective_date",
                    "owner",
                    "source_filename",
                    "doc_content_hash",
                    "embedding_model",
                ],
                with_vectors=False,
                limit=256,
                offset=scroll_offset,
            )
            for point in points:
                p = point.payload or {}
                doc_id = str(p.get("document_id", ""))
                if not doc_id:
                    continue
                if doc_id not in docs_by_id:
                    docs_by_id[doc_id] = {
                        "document_id": doc_id,
                        "title": str(p.get("title", "")),
                        "department": str(p.get("department", "")),
                        "category": str(p.get("category", "")),
                        "version": str(p.get("version", "")),
                        "effective_date": str(p.get("effective_date", "")),
                        "owner": str(p.get("owner", "")),
                        "source_filename": str(p.get("source_filename", "")),
                        "content_hash": str(p.get("doc_content_hash", "")),
                        "embedding_model": str(p.get("embedding_model", "")),
                        "chunk_count": 0,
                    }
                docs_by_id[doc_id]["chunk_count"] += 1
            if next_offset is None:
                break
            scroll_offset = next_offset

        ordered = sorted(docs_by_id.values(), key=lambda d: (d["department"], d["document_id"]))
        total = len(ordered)
        return ordered[offset : offset + limit], total

    def get_stats(self, configured_embedding_model: str) -> dict[str, Any]:
        """Return real live collection and document distribution statistics."""
        exists = self.collection_exists()
        if not exists:
            return {
                "collection_available": False,
                "collection_name": self.collection_name,
                "embedding_model": configured_embedding_model,
                "vector_dimension": None,
                "distance_metric": None,
                "total_documents": 0,
                "total_chunks": 0,
                "hr_documents": 0,
                "it_documents": 0,
            }

        info = self.client.get_collection(self.collection_name)
        vectors_cfg = info.config.params.vectors
        vector_dim = vectors_cfg.size if isinstance(vectors_cfg, models.VectorParams) else None
        distance = (
            vectors_cfg.distance.value
            if isinstance(vectors_cfg, models.VectorParams)
            else None
        )
        all_docs, total_docs = self.list_documents(limit=10000, offset=0)
        hr_count = sum(1 for d in all_docs if d["department"] == "HR")
        it_count = sum(1 for d in all_docs if d["department"] == "IT")
        total_chunks = int(info.points_count or 0)

        return {
            "collection_available": True,
            "collection_name": self.collection_name,
            "embedding_model": configured_embedding_model,
            "vector_dimension": vector_dim,
            "distance_metric": distance,
            "total_documents": total_docs,
            "total_chunks": total_chunks,
            "hr_documents": hr_count,
            "it_documents": it_count,
        }
