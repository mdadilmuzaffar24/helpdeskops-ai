"""Versioned, idempotent PostgreSQL migration runner."""

import hashlib
import logging
from pathlib import Path
from typing import Any

import psycopg

logger = logging.getLogger(__name__)


def _sha256_text(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def discover_migrations(migrations_dir: str | Path) -> list[Path]:
    """Return sorted SQL migration files matching *.sql."""
    root = Path(migrations_dir).resolve()
    if not root.is_dir():
        raise FileNotFoundError(f"Migrations directory does not exist: {root}")
    return sorted(p for p in root.iterdir() if p.is_file() and p.suffix.lower() == ".sql")


def apply_migrations(conninfo: str, migrations_dir: str | Path) -> dict[str, Any]:
    """Apply pending SQL migrations safely inside individual transactions.

    Never drops tables or resets persistent database volumes. Tracks applied
    versions and SHA-256 checksums inside `schema_migrations`.
    """
    files = discover_migrations(migrations_dir)
    applied: list[str] = []
    skipped: list[str] = []

    with psycopg.connect(conninfo, autocommit=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version     TEXT PRIMARY KEY,
                    checksum    TEXT NOT NULL,
                    applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
                """
            )
            conn.commit()

        for file_path in files:
            version = file_path.name
            sql = file_path.read_text(encoding="utf-8")
            checksum = _sha256_text(sql)

            with conn.cursor() as cur:
                cur.execute(
                    "SELECT checksum FROM schema_migrations WHERE version = %s",
                    (version,),
                )
                row = cur.fetchone()
                if row is not None:
                    existing_checksum = row[0]
                    if existing_checksum != checksum:
                        raise RuntimeError(
                            f"Migration checksum mismatch for '{version}': "
                            f"existing={existing_checksum[:12]}..., disk={checksum[:12]}..."
                        )
                    skipped.append(version)
                    continue

                logger.info("Applying PostgreSQL migration %s", version)
                cur.execute(sql)
                cur.execute(
                    "INSERT INTO schema_migrations (version, checksum) VALUES (%s, %s)",
                    (version, checksum),
                )
            conn.commit()
            applied.append(version)

    return {
        "migrations_dir": str(Path(migrations_dir).resolve()),
        "discovered": len(files),
        "applied": applied,
        "skipped": skipped,
    }
