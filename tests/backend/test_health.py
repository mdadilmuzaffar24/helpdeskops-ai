"""Tests for Phase 1 health, readiness, and platform metadata endpoints."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.health import DependencyStatus

client = TestClient(create_app())


def test_root_endpoint() -> None:
    response = client.get("/")
    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "HelpDeskOps AI"
    assert "/health/live" in payload["links"]["liveness"]
    assert "/health/ready" in payload["links"]["readiness"]


def test_liveness_returns_ok() -> None:
    response = client.get("/health/live")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "HelpDeskOps AI"
    assert "timestamp" in payload


def test_readiness_returns_200_when_all_dependencies_healthy() -> None:
    mock_checks = {
        "postgres": DependencyStatus(status="ok", latency_ms=1.5, detail="SELECT 1 succeeded"),
        "qdrant": DependencyStatus(status="ok", latency_ms=2.1, detail="HTTP 200 /readyz"),
    }
    with patch("app.api.routes.health.run_readiness_checks", new=AsyncMock(return_value=mock_checks)):
        response = client.get("/health/ready")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ready"
    assert payload["checks"]["postgres"]["status"] == "ok"
    assert payload["checks"]["qdrant"]["status"] == "ok"


def test_readiness_returns_503_when_postgres_fails() -> None:
    mock_checks = {
        "postgres": DependencyStatus(
            status="error",
            latency_ms=5.0,
            detail="PostgreSQL connection failed (OperationalError)",
        ),
        "qdrant": DependencyStatus(status="ok", latency_ms=2.0, detail="HTTP 200 /readyz"),
    }
    with patch("app.api.routes.health.run_readiness_checks", new=AsyncMock(return_value=mock_checks)):
        response = client.get("/health/ready")

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["checks"]["postgres"]["status"] == "error"
    assert payload["checks"]["qdrant"]["status"] == "ok"


def test_readiness_returns_503_when_qdrant_fails() -> None:
    mock_checks = {
        "postgres": DependencyStatus(status="ok", latency_ms=1.2, detail="SELECT 1 succeeded"),
        "qdrant": DependencyStatus(
            status="error",
            latency_ms=3.4,
            detail="Qdrant unreachable (ConnectError)",
        ),
    }
    with patch("app.api.routes.health.run_readiness_checks", new=AsyncMock(return_value=mock_checks)):
        response = client.get("/health/ready")

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["checks"]["qdrant"]["status"] == "error"


def test_platform_info_endpoint() -> None:
    response = client.get("/api/v1/info")
    assert response.status_code == 200
    payload = response.json()
    assert payload["name"] == "HelpDeskOps AI"
    assert "postgres" in payload["active_services"]
    assert "qdrant" in payload["active_services"]
