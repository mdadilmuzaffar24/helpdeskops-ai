"""Idempotent 11-stage policy document ingestion pipeline."""

import logging
import time
from pathlib import Path

from app.rag.chunking import chunk_policy_document
from app.rag.document_loader import DocumentLoadError, discover_policy_files, load_policy_file
from app.rag.embeddings import EmbeddingError, FastEmbedService
from app.rag.metadata_parser import MetadataValidationError, parse_policy_document
from app.rag.models import IngestionSummary
from app.rag.qdrant_store import QdrantVectorStore, VectorStoreError

logger = logging.getLogger(__name__)


class IngestionPipeline:
    """Discovers, validates, chunks, embeds, deduplicates, and indexes policy documents."""

    def __init__(
        self,
        vector_store: QdrantVectorStore,
        embedding_service: FastEmbedService,
        chunk_size: int = 900,
        chunk_overlap: int = 150,
    ) -> None:
        self.vector_store = vector_store
        self.embedding_service = embedding_service
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap

    def run(
        self,
        policies_dir: str | Path,
        dry_run: bool = False,
        remove_deleted_files: bool = False,
    ) -> IngestionSummary:
        """Execute full idempotent ingestion and return an accurate summary."""
        start = time.perf_counter()
        summary = IngestionSummary(
            collection_name=self.vector_store.collection_name,
            embedding_model=self.embedding_service.model_name,
            vector_dimension=self.embedding_service.dimension,
            dry_run=dry_run,
        )

        root = Path(policies_dir).resolve()
        try:
            files = discover_policy_files(root)
        except DocumentLoadError as exc:
            summary.errors.append(str(exc))
            summary.failed_documents += 1
            summary.duration_ms = round((time.perf_counter() - start) * 1000, 2)
            return summary

        summary.discovered_files = len(files)
        logger.info("Discovered %d policy file(s) under %s (dry_run=%s)", len(files), root, dry_run)

        if not dry_run and files:
            try:
                vector_dim = self.embedding_service.get_dimension()
                summary.vector_dimension = vector_dim
                self.vector_store.ensure_collection(expected_dimension=vector_dim)
            except (EmbeddingError, VectorStoreError) as exc:
                summary.errors.append(str(exc))
                summary.failed_documents = len(files)
                summary.duration_ms = round((time.perf_counter() - start) * 1000, 2)
                return summary

        seen_document_ids: set[str] = set()

        for file_path in files:
            try:
                raw_file = load_policy_file(file_path, policies_root=root)
                document = parse_policy_document(raw_file)
                doc_id = document.metadata.document_id

                if doc_id in seen_document_ids:
                    raise MetadataValidationError(
                        f"{raw_file.source_filename}: duplicate document_id '{doc_id}' in batch"
                    )
                seen_document_ids.add(doc_id)

                chunks = chunk_policy_document(
                    document,
                    chunk_size=self.chunk_size,
                    chunk_overlap=self.chunk_overlap,
                )
                if not chunks:
                    raise MetadataValidationError(
                        f"{raw_file.source_filename}: produced zero valid chunks"
                    )
                summary.chunks_created += len(chunks)

                if dry_run:
                    summary.indexed_documents += 1
                    logger.info(
                        "[dry-run] Validated %s (%s v%s) -> %d chunk(s)",
                        raw_file.source_filename,
                        doc_id,
                        document.metadata.version,
                        len(chunks),
                    )
                    continue

                # Check existing chunks in Qdrant for idempotency / stale-chunk detection
                existing = self.vector_store.get_document_records(doc_id)
                new_chunk_ids = {c.chunk_id for c in chunks}
                existing_ids = {rec["id"] for rec in existing}

                all_match = (
                    len(existing) == len(chunks)
                    and existing_ids == new_chunk_ids
                    and all(
                        rec["payload"].get("doc_content_hash") == document.content_hash
                        and rec["payload"].get("version") == document.metadata.version
                        and rec["payload"].get("embedding_model") == self.embedding_service.model_name
                        for rec in existing
                    )
                )
                if all_match:
                    summary.skipped_documents += 1
                    logger.info("Skipped unchanged document %s (v%s)", doc_id, document.metadata.version)
                    continue

                # Embed batch and upsert new chunks BEFORE deleting stale ones
                vectors = self.embedding_service.embed_documents([c.embed_text for c in chunks])
                upserted = self.vector_store.upsert_chunks(
                    chunks=chunks,
                    vectors=vectors,
                    embedding_model=self.embedding_service.model_name,
                )
                summary.chunks_upserted += upserted

                stale_ids = sorted(existing_ids - new_chunk_ids)
                if stale_ids:
                    deleted = self.vector_store.delete_points(stale_ids)
                    summary.stale_chunks_deleted += deleted
                    logger.info("Removed %d stale chunk(s) for updated document %s", deleted, doc_id)

                summary.indexed_documents += 1
                logger.info(
                    "Indexed %s (%s v%s): %d chunk(s)",
                    raw_file.source_filename,
                    doc_id,
                    document.metadata.version,
                    upserted,
                )
            except (DocumentLoadError, MetadataValidationError, EmbeddingError, VectorStoreError) as exc:
                summary.failed_documents += 1
                msg = f"{file_path.name}: {exc}"
                summary.errors.append(msg)
                logger.warning("Ingestion error: %s", msg)
            except Exception as exc:
                summary.failed_documents += 1
                msg = f"{file_path.name}: unexpected error ({type(exc).__name__})"
                summary.errors.append(msg)
                logger.error("Unexpected ingestion failure for %s: %s", file_path.name, exc)

        # Optional cleanup when files were removed from disk
        if remove_deleted_files and not dry_run and seen_document_ids:
            try:
                indexed_docs, _ = self.vector_store.list_documents(limit=10000, offset=0)
                for doc in indexed_docs:
                    if doc["document_id"] not in seen_document_ids:
                        stale_records = self.vector_store.get_document_records(doc["document_id"])
                        stale_ids = [r["id"] for r in stale_records]
                        if stale_ids:
                            deleted = self.vector_store.delete_points(stale_ids)
                            summary.stale_chunks_deleted += deleted
                            logger.info(
                                "Removed %d orphaned chunk(s) for deleted document %s",
                                deleted,
                                doc["document_id"],
                            )
            except VectorStoreError as exc:
                summary.errors.append(f"Orphan cleanup failed: {exc}")

        summary.duration_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            "Ingestion finished in %.2f ms (indexed=%d, skipped=%d, failed=%d, upserted=%d, stale_deleted=%d)",
            summary.duration_ms,
            summary.indexed_documents,
            summary.skipped_documents,
            summary.failed_documents,
            summary.chunks_upserted,
            summary.stale_chunks_deleted,
        )
        return summary
