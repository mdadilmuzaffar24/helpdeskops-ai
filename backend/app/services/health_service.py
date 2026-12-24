"""Live dependency health checks for PostgreSQL and Qdrant."""

import asyncio
import logging
import time

import httpx
import psycopg

from app.core.config import Settings
from app.schemas.health import DependencyStatus

logger = logging.getLogger(__name__)


async def check_postgres(settings: Settings) -> DependencyStatus:
    """Verify live PostgreSQL connectivity by executing SELECT 1."""
    if not settings.postgres_password.get_secret_value():
        return DependencyStatus(
            status="error",
            latency_ms=None,
            detail="POSTGRES_PASSWORD is not configured",
        )

    start = time.perf_counter()
    try:
        async with await psycopg.AsyncConnection.connect(
            settings.postgres_conninfo,
            autocommit=True,
        ) as conn:
            async with conn.cursor() as cur:
                await cur.execute("SELECT 1")
                row = await cur.fetchone()
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        if row and row[0] == 1:
            return DependencyStatus(status="ok", latency_ms=latency_ms, detail="SELECT 1 succeeded")
        return DependencyStatus(
            status="error",
            latency_ms=latency_ms,
            detail="Unexpected PostgreSQL health query result",
        )
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        # Log the exception class only; never log DSN or password.
        logger.warning("PostgreSQL readiness check failed: %s", type(exc).__name__)
        return DependencyStatus(
            status="error",
            latency_ms=latency_ms,
            detail=f"PostgreSQL connection failed ({type(exc).__name__})",
        )


async def check_qdrant(settings: Settings) -> DependencyStatus:
    """Verify live Qdrant readiness via HTTP GET /readyz."""
    url = f"{settings.qdrant_url.rstrip('/')}/readyz"
    headers: dict[str, str] = {}
    if settings.qdrant_api_key and settings.qdrant_api_key.get_secret_value():
        headers["api-key"] = settings.qdrant_api_key.get_secret_value()

    start = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=settings.healthcheck_timeout_seconds) as client:
            response = await client.get(url, headers=headers)
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        if response.status_code == 200:
            return DependencyStatus(status="ok", latency_ms=latency_ms, detail="HTTP 200 /readyz")
        return DependencyStatus(
            status="error",
            latency_ms=latency_ms,
            detail=f"Qdrant returned HTTP {response.status_code}",
        )
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.warning("Qdrant readiness check failed: %s", type(exc).__name__)
        return DependencyStatus(
            status="error",
            latency_ms=latency_ms,
            detail=f"Qdrant unreachable ({type(exc).__name__})",
        )


async def run_readiness_checks(settings: Settings) -> dict[str, DependencyStatus]:
    """Execute PostgreSQL and Qdrant readiness probes concurrently."""
    postgres_result, qdrant_result = await asyncio.gather(
        check_postgres(settings),
        check_qdrant(settings),
    )
    return {
        "postgres": postgres_result,
        "qdrant": qdrant_result,
    }
