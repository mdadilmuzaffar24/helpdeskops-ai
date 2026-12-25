"""PostgreSQL repository for sanitized agent run and tool execution audit records."""

import asyncio
import logging
from datetime import datetime
from typing import Any
from uuid import UUID

import psycopg
from psycopg.rows import dict_row

logger = logging.getLogger(__name__)


class AuditRepository:
    """Stores and reads sanitized execution audit metadata in PostgreSQL."""

    def __init__(self, conninfo: str) -> None:
        self._conninfo = conninfo

    def _record_run_sync(
        self,
        run_id: str,
        request_id: str,
        authorized_employee_id: str,
        execution_status: str,
        intent: str,
        selected_route: str,
        guardrail_outcome: str,
        generation_mode: str,
        processing_ms: float,
        started_at: datetime,
        completed_at: datetime,
        tool_calls: list[dict[str, Any]],
    ) -> None:
        with psycopg.connect(self._conninfo, autocommit=False) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO agent_runs (
                        run_id, request_id, authorized_employee_id, execution_status,
                        intent, selected_route, guardrail_outcome, generation_mode,
                        processing_ms, started_at, completed_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        UUID(run_id),
                        request_id,
                        authorized_employee_id,
                        execution_status,
                        intent,
                        selected_route,
                        guardrail_outcome,
                        generation_mode,
                        round(max(0.0, processing_ms), 2),
                        started_at,
                        completed_at,
                    ),
                )
                for tc in tool_calls:
                    cur.execute(
                        """
                        INSERT INTO tool_executions (
                            tool_call_id, run_id, tool_name, execution_status,
                            execution_ms, started_at, completed_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            UUID(tc["tool_call_id"]),
                            UUID(run_id),
                            tc["tool_name"],
                            tc["execution_status"],
                            round(max(0.0, float(tc["execution_ms"])), 2),
                            tc["started_at"],
                            tc["completed_at"],
                        ),
                    )
            conn.commit()

    async def record_run(self, **kwargs: Any) -> None:
        try:
            await asyncio.to_thread(self._record_run_sync, **kwargs)
        except Exception as exc:
            # Do not break employee responses if audit persistence has a transient issue.
            logger.warning("Failed to persist agent audit record: %s", type(exc).__name__)

    def _get_run_sync(self, run_id: str, authorized_employee_id: str) -> dict[str, Any] | None:
        try:
            parsed_id = UUID(run_id)
        except ValueError:
            return None
        with psycopg.connect(self._conninfo, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        run_id::TEXT AS run_id,
                        request_id,
                        authorized_employee_id,
                        execution_status,
                        intent,
                        selected_route,
                        guardrail_outcome,
                        generation_mode,
                        processing_ms::FLOAT AS processing_ms,
                        started_at,
                        completed_at
                    FROM agent_runs
                    WHERE run_id = %s AND authorized_employee_id = %s
                    """,
                    (parsed_id, authorized_employee_id),
                )
                run_row = cur.fetchone()
                if not run_row:
                    return None
                cur.execute(
                    """
                    SELECT
                        tool_call_id::TEXT AS tool_call_id,
                        tool_name,
                        execution_status,
                        execution_ms::FLOAT AS execution_ms,
                        started_at,
                        completed_at
                    FROM tool_executions
                    WHERE run_id = %s
                    ORDER BY started_at ASC
                    """,
                    (parsed_id,),
                )
                run_row["tool_executions"] = cur.fetchall()
                return run_row

    async def get_run(self, run_id: str, authorized_employee_id: str) -> dict[str, Any] | None:
        return await asyncio.to_thread(self._get_run_sync, run_id, authorized_employee_id)

    def _list_runs_sync(self, authorized_employee_id: str, limit: int = 20) -> list[dict[str, Any]]:
        bounded = max(1, min(int(limit), 50))
        with psycopg.connect(self._conninfo, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        r.run_id::TEXT AS run_id,
                        r.request_id,
                        r.authorized_employee_id,
                        r.execution_status,
                        r.intent,
                        r.selected_route,
                        r.guardrail_outcome,
                        r.generation_mode,
                        r.processing_ms::FLOAT AS processing_ms,
                        r.started_at,
                        r.completed_at,
                        COALESCE(
                            ARRAY_AGG(t.tool_name ORDER BY t.started_at ASC)
                            FILTER (WHERE t.tool_name IS NOT NULL),
                            '{}'::TEXT[]
                        ) AS tool_names
                    FROM agent_runs r
                    LEFT JOIN tool_executions t ON t.run_id = r.run_id
                    WHERE r.authorized_employee_id = %s
                    GROUP BY r.run_id
                    ORDER BY r.started_at DESC
                    LIMIT %s
                    """,
                    (authorized_employee_id, bounded),
                )
                return [dict(row) for row in cur.fetchall()]

    async def list_runs(self, authorized_employee_id: str, limit: int = 20) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._list_runs_sync, authorized_employee_id, limit)

    def _get_stats_sync(self, authorized_employee_id: str) -> dict[str, Any]:
        with psycopg.connect(self._conninfo, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT COUNT(*)::INT AS total_runs,
                           COALESCE(AVG(processing_ms), 0)::FLOAT AS avg_processing_ms
                    FROM agent_runs
                    WHERE authorized_employee_id = %s
                    """,
                    (authorized_employee_id,),
                )
                totals = cur.fetchone() or {"total_runs": 0, "avg_processing_ms": 0.0}

                cur.execute(
                    """
                    SELECT selected_route, COUNT(*)::INT AS count
                    FROM agent_runs
                    WHERE authorized_employee_id = %s
                    GROUP BY selected_route
                    ORDER BY count DESC, selected_route ASC
                    """,
                    (authorized_employee_id,),
                )
                routes = {r["selected_route"]: r["count"] for r in cur.fetchall()}

                cur.execute(
                    """
                    SELECT execution_status, COUNT(*)::INT AS count
                    FROM agent_runs
                    WHERE authorized_employee_id = %s
                    GROUP BY execution_status
                    ORDER BY count DESC, execution_status ASC
                    """,
                    (authorized_employee_id,),
                )
                statuses = {r["execution_status"]: r["count"] for r in cur.fetchall()}

                cur.execute(
                    """
                    SELECT t.tool_name, COUNT(*)::INT AS count
                    FROM tool_executions t
                    JOIN agent_runs r ON r.run_id = t.run_id
                    WHERE r.authorized_employee_id = %s
                    GROUP BY t.tool_name
                    ORDER BY count DESC, t.tool_name ASC
                    """,
                    (authorized_employee_id,),
                )
                tools = {r["tool_name"]: r["count"] for r in cur.fetchall()}

                return {
                    "authorized_employee_id": authorized_employee_id,
                    "total_runs": totals["total_runs"],
                    "avg_processing_ms": round(totals["avg_processing_ms"], 2),
                    "runs_by_route": routes,
                    "runs_by_status": statuses,
                    "tool_calls_by_name": tools,
                }

    async def get_stats(self, authorized_employee_id: str) -> dict[str, Any]:
        return await asyncio.to_thread(self._get_stats_sync, authorized_employee_id)
