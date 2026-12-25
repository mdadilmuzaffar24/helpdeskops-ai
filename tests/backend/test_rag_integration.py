"""Live integration tests against the Docker-hosted Qdrant service & FastEmbed model.

Destructive / re-indexing tests run inside an isolated test collection
(`helpdeskops_policies_test`) so application data in `helpdeskops_policies` is never altered.
"""

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app
from app.rag.embeddings import FastEmbedService
from app.rag.ingestion import IngestionPipeline
from app.rag.qdrant_store import CollectionConfigMismatchError, QdrantVectorStore
from app.rag.retrieval import RetrievalEngine

TEST_COLLECTION = "helpdeskops_policies_test"


@pytest.fixture(scope="module")
def settings():
    return get_settings()


@pytest.fixture(scope="module")
def embedding_service(settings) -> FastEmbedService:
    return FastEmbedService(
        model_name=settings.embedding_model,
        cache_dir=settings.fastembed_cache_path,
    )


@pytest.fixture()
def isolated_store(settings):
    store = QdrantVectorStore(
        url=settings.qdrant_url,
        collection_name=TEST_COLLECTION,
        api_key=(
            settings.qdrant_api_key.get_secret_value()
            if settings.qdrant_api_key
            else None
        ),
        timeout=settings.qdrant_timeout_seconds,
    )
    if store.collection_exists():
        store.client.delete_collection(TEST_COLLECTION)
    yield store
    if store.collection_exists():
        store.client.delete_collection(TEST_COLLECTION)
    store.close()


def test_fastembed_dimension_and_semantic_vectors(embedding_service: FastEmbedService) -> None:
    dim = embedding_service.get_dimension()
    assert dim == 384
    docs = embedding_service.embed_documents(["annual paid vacation days", "VPN MFA security"])
    assert len(docs) == 2
    assert all(len(v) == dim for v in docs)
    q_vec = embedding_service.embed_query("how much time off do employees receive")
    assert len(q_vec) == dim


def test_ingestion_idempotency_and_stale_chunk_cleanup(
    settings,
    embedding_service: FastEmbedService,
    isolated_store: QdrantVectorStore,
    tmp_path: Path,
) -> None:
    # Copy real HR annual leave policy into isolated temp folder
    hr_dir = tmp_path / "hr"
    hr_dir.mkdir()
    src = Path(settings.rag_policies_dir) / "hr" / "annual_leave_policy.md"
    dst = hr_dir / "annual_leave_policy.md"
    shutil.copy2(src, dst)

    pipeline = IngestionPipeline(
        vector_store=isolated_store,
        embedding_service=embedding_service,
        chunk_size=settings.rag_chunk_size,
        chunk_overlap=settings.rag_chunk_overlap,
    )

    # First run indexes 1 document
    first = pipeline.run(tmp_path)
    assert first.discovered_files == 1
    assert first.indexed_documents == 1
    assert first.skipped_documents == 0
    assert first.failed_documents == 0
    assert first.chunks_upserted > 0
    initial_count = first.chunks_upserted

    # Second run skips unchanged document (no duplicates)
    second = pipeline.run(tmp_path)
    assert second.indexed_documents == 0
    assert second.skipped_documents == 1
    assert second.chunks_upserted == 0
    stats_after_second = isolated_store.get_stats(settings.embedding_model)
    assert stats_after_second["total_chunks"] == initial_count

    # Modify document version & content -> re-indexes and removes stale chunks
    modified_text = dst.read_text(encoding="utf-8").replace('version: "1.0"', 'version: "1.1"')
    modified_text = modified_text.replace("22 business days", "24 business days")
    dst.write_text(modified_text, encoding="utf-8")

    third = pipeline.run(tmp_path)
    assert third.indexed_documents == 1
    assert third.stale_chunks_deleted == initial_count
    stats_after_third = isolated_store.get_stats(settings.embedding_model)
    assert stats_after_third["total_documents"] == 1
    assert stats_after_third["total_chunks"] == third.chunks_upserted

    # Mismatched vector dimension must raise and NOT destroy collection
    with pytest.raises(CollectionConfigMismatchError):
        isolated_store.ensure_collection(expected_dimension=768)
    assert isolated_store.get_stats(settings.embedding_model)["total_chunks"] == third.chunks_upserted


async def test_retrieval_department_filter_and_paraphrase(
    settings,
    embedding_service: FastEmbedService,
    isolated_store: QdrantVectorStore,
) -> None:
    pipeline = IngestionPipeline(
        vector_store=isolated_store,
        embedding_service=embedding_service,
        chunk_size=settings.rag_chunk_size,
        chunk_overlap=settings.rag_chunk_overlap,
    )
    summary = pipeline.run(settings.rag_policies_dir)
    assert summary.indexed_documents == 20
    assert summary.failed_documents == 0

    engine = RetrievalEngine(
        vector_store=isolated_store,
        embedding_service=embedding_service,
        default_top_k=5,
        default_min_score=settings.rag_min_relevance_score,
    )

    # Paraphrased query finds leave carryover rule
    paraphrase = await engine.retrieve(
        "what happens to leftover vacation days after December?",
        department="HR",
    )
    assert paraphrase.has_sufficient_evidence is True
    assert all(h.department == "HR" for h in paraphrase.hits)
    assert any(h.document_id in ("HR-POL-009", "HR-POL-001") for h in paraphrase.hits)

    # Department filter isolates IT documents
    it_only = await engine.retrieve("suspicious external link email", department="IT")
    assert it_only.has_sufficient_evidence is True
    assert all(h.department == "IT" for h in it_only.hits)
    assert it_only.hits[0].document_id == "IT-POL-008"


def test_live_knowledge_fastapi_endpoints() -> None:
    client = TestClient(create_app())

    stats_resp = client.get("/api/v1/knowledge/stats")
    assert stats_resp.status_code == 200
    stats = stats_resp.json()
    assert stats["collection_available"] is True
    assert stats["total_documents"] == 20
    assert stats["hr_documents"] == 10
    assert stats["it_documents"] == 10
    assert stats["vector_dimension"] == 384

    docs_resp = client.get("/api/v1/knowledge/documents?department=IT&limit=5&offset=0")
    assert docs_resp.status_code == 200
    docs = docs_resp.json()
    assert docs["total"] == 10
    assert len(docs["documents"]) == 5
    assert all(d["department"] == "IT" for d in docs["documents"])

    search_resp = client.post(
        "/api/v1/knowledge/search",
        json={"query": "password length for admin accounts", "department": "IT", "top_k": 3},
    )
    assert search_resp.status_code == 200
    search_data = search_resp.json()
    assert search_data["has_sufficient_evidence"] is True
    assert search_data["results"][0]["document_id"] == "IT-POL-001"

    ask_resp = client.post(
        "/api/v1/knowledge/ask",
        json={"question": "How many paid sick days do full-time employees get per year?"},
    )
    assert ask_resp.status_code == 200
    ask_data = ask_resp.json()
    assert ask_data["answer_status"] in ("grounded", "extractive_fallback")
    assert len(ask_data["citations"]) >= 1
    assert any(c["document_id"] == "HR-POL-002" for c in ask_data["citations"])
