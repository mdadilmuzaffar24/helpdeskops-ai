"""Local CLI to ingest corporate policy documents into Qdrant.

Usage (inside backend container):
    python -m app.scripts.ingest_policies
    python -m app.scripts.ingest_policies --dry-run
    python -m app.scripts.ingest_policies --remove-deleted
"""

import argparse
import json
import sys
from dataclasses import asdict

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.rag.embeddings import FastEmbedService
from app.rag.ingestion import IngestionPipeline
from app.rag.qdrant_store import QdrantVectorStore


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Ingest HelpDeskOps AI policy documents into Qdrant.")
    parser.add_argument(
        "--policies-dir",
        default=None,
        help="Path to trusted policies directory (defaults to RAG_POLICIES_DIR).",
    )
    parser.add_argument(
        "--collection",
        default=None,
        help="Target Qdrant collection name (defaults to QDRANT_COLLECTION_NAME).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate, parse, and chunk documents without writing to Qdrant.",
    )
    parser.add_argument(
        "--remove-deleted",
        action="store_true",
        help="Remove chunks belonging to documents no longer present on disk.",
    )
    return parser


def main() -> int:
    args = build_parser().parse_args()
    settings = get_settings()
    configure_logging(settings.log_level)

    policies_dir = args.policies_dir or settings.rag_policies_dir
    collection_name = args.collection or settings.qdrant_collection_name

    embedding_service = FastEmbedService(
        model_name=settings.embedding_model,
        cache_dir=settings.fastembed_cache_path,
    )
    vector_store = QdrantVectorStore(
        url=settings.qdrant_url,
        collection_name=collection_name,
        api_key=(
            settings.qdrant_api_key.get_secret_value()
            if settings.qdrant_api_key
            else None
        ),
        timeout=settings.qdrant_timeout_seconds,
    )

    try:
        pipeline = IngestionPipeline(
            vector_store=vector_store,
            embedding_service=embedding_service,
            chunk_size=settings.rag_chunk_size,
            chunk_overlap=settings.rag_chunk_overlap,
        )
        summary = pipeline.run(
            policies_dir=policies_dir,
            dry_run=args.dry_run,
            remove_deleted_files=args.remove_deleted,
        )
        print(json.dumps(asdict(summary), indent=2))
        return 0 if summary.failed_documents == 0 else 1
    finally:
        vector_store.close()


if __name__ == "__main__":
    sys.exit(main())
