"""Pydantic settings management loaded strictly from environment variables."""

from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from psycopg.conninfo import make_conninfo


class Settings(BaseSettings):
    """Runtime settings for HelpDeskOps AI backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application metadata
    app_name: str = Field(default="HelpDeskOps AI")
    app_version: str = Field(default="0.1.0")
    app_phase: str = Field(default="Phase 1 — Foundation & Infrastructure")
    environment: str = Field(default="development")
    log_level: str = Field(default="INFO")

    # Networking & CORS
    cors_origins: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173"
    )
    healthcheck_timeout_seconds: float = Field(default=3.0, gt=0.1, le=30.0)

    # PostgreSQL configuration (no hardcoded secret password)
    postgres_host: str = Field(default="postgres")
    postgres_port: int = Field(default=5432, ge=1, le=65535)
    postgres_db: str = Field(default="helpdeskops")
    postgres_user: str = Field(default="helpdeskops_app")
    postgres_password: SecretStr = Field(default=SecretStr(""))

    # Qdrant configuration
    qdrant_url: str = Field(default="http://qdrant:6333")
    qdrant_api_key: SecretStr | None = Field(default=None)
    qdrant_collection_name: str = Field(default="helpdeskops_policies")
    qdrant_timeout_seconds: float = Field(default=10.0, gt=0.5, le=60.0)

    # RAG & embedding configuration (Phase 2)
    embedding_model: str = Field(default="BAAI/bge-small-en-v1.5")
    fastembed_cache_path: str = Field(default="/app/.cache/fastembed")
    rag_policies_dir: str = Field(default="/app/data/policies")
    rag_chunk_size: int = Field(default=900, ge=100, le=4000)
    rag_chunk_overlap: int = Field(default=150, ge=0, le=1000)
    rag_top_k: int = Field(default=5, ge=1, le=20)
    rag_min_relevance_score: float = Field(default=0.62, ge=0.0, le=1.0)

    # Groq LLM & Whisper STT configuration
    groq_api_key: SecretStr | None = Field(default=None)
    groq_llm_model: str = Field(default="openai/gpt-oss-120b")
    groq_whisper_model: str = Field(default="whisper-large-v3-turbo")
    groq_timeout_seconds: float = Field(default=15.0, gt=1.0, le=120.0)
    groq_max_tokens: int = Field(default=450, ge=64, le=2048)
    groq_temperature: float = Field(default=0.1, ge=0.0, le=1.0)
    groq_max_retries: int = Field(default=2, ge=0, le=5)

    # Phase 3 agent, MCP & database migration configuration
    mcp_server_name: str = Field(default="helpdeskops-mcp")
    mcp_timeout_seconds: float = Field(default=15.0, gt=1.0, le=60.0)
    demo_employee_id: str = Field(default="E102")
    agent_max_query_length: int = Field(default=1000, ge=100, le=4000)
    db_migrations_dir: str = Field(default="/app/database/migrations")

    # Phase 4 voice STT & evaluation report configuration
    voice_max_audio_bytes: int = Field(default=8 * 1024 * 1024, ge=1024, le=25 * 1024 * 1024)
    voice_max_duration_seconds: int = Field(default=30, ge=5, le=120)
    voice_timeout_seconds: float = Field(default=25.0, gt=2.0, le=120.0)
    eval_reports_dir: str = Field(default="/app/docs")

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def postgres_conninfo(self) -> str:
        """Build a safely escaped libpq connection string."""
        return make_conninfo(
            host=self.postgres_host,
            port=self.postgres_port,
            dbname=self.postgres_db,
            user=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            connect_timeout=max(1, int(round(self.healthcheck_timeout_seconds))),
        )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
