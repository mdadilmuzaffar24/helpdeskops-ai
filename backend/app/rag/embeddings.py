"""Local semantic embedding service powered by FastEmbed (ONNX Runtime)."""

import asyncio
import logging
import os
import threading
from pathlib import Path

from fastembed import TextEmbedding

logger = logging.getLogger(__name__)


class EmbeddingError(RuntimeError):
    """Raised when semantic embedding initialization or inference fails."""


class FastEmbedService:
    """Lazy, thread-safe FastEmbed wrapper supporting async offloading."""

    def __init__(
        self,
        model_name: str = "BAAI/bge-small-en-v1.5",
        cache_dir: str | None = "/app/.cache/fastembed",
        batch_size: int = 32,
    ) -> None:
        self.model_name = model_name
        self.cache_dir = cache_dir
        self.batch_size = max(1, batch_size)
        self._model: TextEmbedding | None = None
        self._dimension: int | None = None
        self._lock = threading.Lock()

    @property
    def is_initialized(self) -> bool:
        return self._model is not None

    @property
    def dimension(self) -> int | None:
        return self._dimension

    def _ensure_model(self) -> TextEmbedding:
        if self._model is not None:
            return self._model

        with self._lock:
            if self._model is not None:
                return self._model

            cache_path: str | None = None
            if self.cache_dir:
                resolved = Path(self.cache_dir)
                resolved.mkdir(parents=True, exist_ok=True)
                cache_path = str(resolved)
                os.environ.setdefault("FASTEMBED_CACHE_PATH", cache_path)

            logger.info("Initializing FastEmbed model '%s' (cache=%s)", self.model_name, cache_path)
            try:
                model = TextEmbedding(model_name=self.model_name, cache_dir=cache_path)
                # Probe actual vector dimension from model output rather than hardcoding
                probe = next(iter(model.passage_embed(["dimension check"])))
                dim = len(probe)
                if dim <= 0:
                    raise EmbeddingError(f"Model '{self.model_name}' returned empty embedding vector")
            except EmbeddingError:
                raise
            except Exception as exc:
                logger.error("Failed to initialize FastEmbed model '%s': %s", self.model_name, exc)
                raise EmbeddingError(
                    f"Unable to initialize embedding model '{self.model_name}': {type(exc).__name__}"
                ) from exc

            self._model = model
            self._dimension = dim
            logger.info("FastEmbed model '%s' ready (dimension=%d)", self.model_name, dim)
            return model

    def get_dimension(self) -> int:
        """Return verified embedding vector dimension, initializing the model if needed."""
        self._ensure_model()
        assert self._dimension is not None
        return self._dimension

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Synchronously embed document passages in batches."""
        if not texts:
            return []
        model = self._ensure_model()
        try:
            vectors = [vec.tolist() for vec in model.passage_embed(texts, batch_size=self.batch_size)]
        except Exception as exc:
            logger.error("Batch document embedding failed: %s", type(exc).__name__)
            raise EmbeddingError(f"Document embedding failed: {type(exc).__name__}") from exc

        expected_dim = self._dimension
        if expected_dim is not None:
            for vec in vectors:
                if len(vec) != expected_dim:
                    raise EmbeddingError(
                        f"Embedding dimension mismatch: expected {expected_dim}, got {len(vec)}"
                    )
        return vectors

    def embed_query(self, query: str) -> list[float]:
        """Synchronously embed a single user query."""
        cleaned = query.strip()
        if not cleaned:
            raise EmbeddingError("Cannot embed an empty query")
        model = self._ensure_model()
        try:
            vector = next(iter(model.query_embed([cleaned]))).tolist()
        except Exception as exc:
            logger.error("Query embedding failed: %s", type(exc).__name__)
            raise EmbeddingError(f"Query embedding failed: {type(exc).__name__}") from exc

        if self._dimension is not None and len(vector) != self._dimension:
            raise EmbeddingError(
                f"Query embedding dimension mismatch: expected {self._dimension}, got {len(vector)}"
            )
        return vector

    async def aembed_documents(self, texts: list[str]) -> list[list[float]]:
        """Embed documents off the FastAPI event loop."""
        return await asyncio.to_thread(self.embed_documents, texts)

    async def aembed_query(self, query: str) -> list[float]:
        """Embed a query off the FastAPI event loop."""
        return await asyncio.to_thread(self.embed_query, query)
