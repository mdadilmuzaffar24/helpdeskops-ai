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

    # Future phase placeholders (Phase 2–4; unused in Phase 1)
    groq_api_key: SecretStr | None = Field(default=None)
    groq_llm_model: str = Field(default="llama-3.3-70b-versatile")
    groq_whisper_model: str = Field(default="whisper-large-v3-turbo")
    embedding_model: str = Field(default="BAAI/bge-small-en-v1.5")
    mcp_server_name: str = Field(default="helpdeskops-mcp")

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
