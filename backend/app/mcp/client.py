"""Genuine MCP stdio client using the official Python MCP SDK."""

import asyncio
import json
import logging
import os
import sys
import time
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, AsyncIterator

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from app.core.config import Settings

logger = logging.getLogger(__name__)

ALLOWED_MCP_TOOLS: frozenset[str] = frozenset(
    {
        "get_employee_profile",
        "get_leave_balance",
        "create_ticket",
        "get_ticket_status",
        "list_my_tickets",
    }
)


class MCPClientError(RuntimeError):
    """Raised when MCP initialization, discovery, or tool execution fails."""


@dataclass
class MCPToolCallResult:
    """Structured result from a genuine MCP tool invocation."""

    tool_call_id: str
    tool_name: str
    execution_status: str  # "ok" | "denied" | "validation_error" | "error"
    payload: dict[str, Any]
    execution_ms: float
    started_at: datetime
    completed_at: datetime


class HelpDeskMCPClient:
    """Manages short-lived, isolated stdio MCP sessions against `app.mcp.server`.

    Only PostgreSQL connection variables and safe runtime variables are passed
    to the MCP subprocess. `GROQ_API_KEY` and unrelated secrets are explicitly omitted.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._timeout = settings.mcp_timeout_seconds

    def _build_minimal_env(self) -> dict[str, str]:
        return {
            "PATH": os.environ.get("PATH", ""),
            "PYTHONPATH": os.environ.get("PYTHONPATH", "/app"),
            "PYTHONUNBUFFERED": "1",
            "LOG_LEVEL": "WARNING",
            "MCP_SERVER_NAME": self._settings.mcp_server_name,
            "POSTGRES_HOST": self._settings.postgres_host,
            "POSTGRES_PORT": str(self._settings.postgres_port),
            "POSTGRES_DB": self._settings.postgres_db,
            "POSTGRES_USER": self._settings.postgres_user,
            "POSTGRES_PASSWORD": self._settings.postgres_password.get_secret_value(),
        }

    @asynccontextmanager
    async def session(self) -> AsyncIterator[ClientSession]:
        """Start an isolated MCP stdio subprocess and perform protocol initialization."""
        server_params = StdioServerParameters(
            command=sys.executable,
            args=["-m", "app.mcp.server"],
            env=self._build_minimal_env(),
        )
        async with stdio_client(server_params) as (read_stream, write_stream):
            async with ClientSession(read_stream, write_stream) as client_session:
                await asyncio.wait_for(client_session.initialize(), timeout=self._timeout)
                yield client_session

    async def discover_tools(self) -> list[dict[str, str]]:
        """Perform real MCP `tools/list` discovery against the server."""
        try:
            async with self.session() as client_session:
                listed = await asyncio.wait_for(client_session.list_tools(), timeout=self._timeout)
                return [
                    {
                        "name": tool.name,
                        "description": tool.description or "",
                    }
                    for tool in listed.tools
                ]
        except Exception as exc:
            logger.error("MCP tool discovery failed: %s", type(exc).__name__)
            raise MCPClientError(f"MCP tool discovery failed ({type(exc).__name__})") from exc

    async def call_tool(self, tool_name: str, arguments: dict[str, Any]) -> MCPToolCallResult:
        """Invoke an allowlisted tool via genuine MCP `tools/call`."""
        tool_call_id = str(uuid.uuid4())
        started_at = datetime.now(timezone.utc)
        start_mono = time.perf_counter()

        if tool_name not in ALLOWED_MCP_TOOLS:
            completed_at = datetime.now(timezone.utc)
            return MCPToolCallResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                execution_status="denied",
                payload={
                    "ok": False,
                    "error_code": "tool_not_allowed",
                    "message": f"Tool '{tool_name}' is not in the MCP allowlist",
                },
                execution_ms=round((time.perf_counter() - start_mono) * 1000, 2),
                started_at=started_at,
                completed_at=completed_at,
            )

        try:
            async with self.session() as client_session:
                # Verify tool exists in live server discovery before invoking
                listed = await asyncio.wait_for(client_session.list_tools(), timeout=self._timeout)
                available = {t.name for t in listed.tools}
                if tool_name not in available:
                    raise MCPClientError(f"MCP server does not advertise tool '{tool_name}'")

                result = await asyncio.wait_for(
                    client_session.call_tool(tool_name, arguments=arguments),
                    timeout=self._timeout,
                )
        except Exception as exc:
            completed_at = datetime.now(timezone.utc)
            logger.error("MCP tool call '%s' failed: %s", tool_name, type(exc).__name__)
            return MCPToolCallResult(
                tool_call_id=tool_call_id,
                tool_name=tool_name,
                execution_status="error",
                payload={
                    "ok": False,
                    "error_code": "mcp_transport_error",
                    "message": f"MCP tool invocation failed ({type(exc).__name__})",
                },
                execution_ms=round((time.perf_counter() - start_mono) * 1000, 2),
                started_at=started_at,
                completed_at=completed_at,
            )

        completed_at = datetime.now(timezone.utc)
        elapsed_ms = round((time.perf_counter() - start_mono) * 1000, 2)

        payload: dict[str, Any] = {"ok": False, "error_code": "empty_response", "message": "Empty MCP response"}
        if result.content:
            first_text = getattr(result.content[0], "text", None)
            if isinstance(first_text, str):
                try:
                    parsed = json.loads(first_text)
                    if isinstance(parsed, dict):
                        payload = parsed
                    else:
                        payload = {"ok": not result.isError, "data": parsed}
                except json.JSONDecodeError:
                    payload = {"ok": not result.isError, "message": first_text}

        if result.isError or not payload.get("ok", False):
            err_code = str(payload.get("error_code", "error"))
            if err_code == "authorization_denied":
                exec_status = "denied"
            elif err_code == "validation_error":
                exec_status = "validation_error"
            else:
                exec_status = "error"
        else:
            exec_status = "ok"

        return MCPToolCallResult(
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            execution_status=exec_status,
            payload=payload,
            execution_ms=elapsed_ms,
            started_at=started_at,
            completed_at=completed_at,
        )
