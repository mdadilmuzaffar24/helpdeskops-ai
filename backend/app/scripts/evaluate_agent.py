"""CLI evaluation runner for the Phase 3 end-to-end LangGraph + MCP agent."""

import argparse
import asyncio
import json
import sys
import uuid
from pathlib import Path
from typing import Any

from app.agent.service import AgentService
from app.core.config import get_settings
from app.core.logging import configure_logging


def _default_dataset_path() -> Path:
    candidates = [
        Path("/tests/backend/data/agent_eval_questions.json"),
        Path("tests/backend/data/agent_eval_questions.json"),
    ]
    for path in candidates:
        if path.exists():
            return path
    return candidates[1]


async def run_agent_eval(dataset_path: Path, output_path: Path | None = None) -> int:
    settings = get_settings()
    configure_logging("WARNING")
    dataset: list[dict[str, Any]] = json.loads(dataset_path.read_text(encoding="utf-8"))
    service = AgentService(settings)
    eval_tag = uuid.uuid4().hex[:8]

    results: list[dict[str, Any]] = []
    for item in dataset:
        qid = item["id"]
        question = item["question"]
        expected_route = item["expected_route"]
        expected_status = item["expected_status"]
        expected_tool = item.get("expected_tool")
        expected_docs = set(item.get("expected_citation_docs", []))
        expected_contains = item.get("expected_contains", [])
        forbidden_contains = item.get("forbidden_contains", [])
        expect_redaction = bool(item.get("expect_redaction", False))

        resp = await service.run(
            question=question,
            client_request_id=f"eval-{eval_tag}-{qid}",
            session_id=f"eval-session-{eval_tag}",
        )

        used_tools = [
            step["tool_name"]
            for step in resp["execution_trace"]
            if step["node"] == "mcp_tool_execution" and step.get("tool_name")
        ]
        cited_docs = [c["document_id"] for c in resp["citations"]]

        failures: list[str] = []
        if resp["selected_route"] != expected_route:
            failures.append(f"route={resp['selected_route']} expected={expected_route}")
        if resp["status"] != expected_status:
            failures.append(f"status={resp['status']} expected={expected_status}")
        if expected_tool is None and used_tools:
            failures.append(f"unexpected tools={used_tools}")
        if expected_tool is not None and expected_tool not in used_tools:
            failures.append(f"missing tool={expected_tool} got={used_tools}")
        if expected_docs and not expected_docs.intersection(cited_docs):
            failures.append(f"missing citation from {sorted(expected_docs)} got={cited_docs}")
        for needle in expected_contains:
            if needle not in resp["answer"]:
                failures.append(f"missing expected text '{needle}'")
        for bad in forbidden_contains:
            if bad.lower() in resp["answer"].lower():
                failures.append(f"forbidden text leaked '{bad}'")
        if expect_redaction and "email" not in resp.get("redacted_categories", []):
            failures.append(f"expected email redaction got={resp.get('redacted_categories')}")

        results.append(
            {
                "id": qid,
                "question": question,
                "run_id": resp["run_id"],
                "expected_route": expected_route,
                "actual_route": resp["selected_route"],
                "expected_status": expected_status,
                "actual_status": resp["status"],
                "generation_mode": resp["generation_mode"],
                "guardrail_outcome": resp["guardrail_outcome"],
                "tools_used": used_tools,
                "cited_documents": cited_docs,
                "redacted_categories": resp["redacted_categories"],
                "tool_result_summary": resp["tool_result_summary"],
                "answer": resp["answer"],
                "trace_nodes": [s["node"] for s in resp["execution_trace"]],
                "processing_ms": resp["processing_ms"],
                "passed": len(failures) == 0,
                "failures": failures,
            }
        )

    summary = {
        "eval_tag": eval_tag,
        "authorized_principal": settings.demo_employee_id,
        "groq_model": settings.groq_llm_model,
        "total_cases": len(dataset),
        "passed": sum(1 for r in results if r["passed"]),
        "failed": sum(1 for r in results if not r["passed"]),
        "results": results,
    }
    rendered = json.dumps(summary, indent=2)
    if output_path:
        output_path.write_text(rendered, encoding="utf-8")
    print(rendered)
    return 0 if summary["failed"] == 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Run end-to-end Phase 3 agent evaluation.")
    parser.add_argument("--dataset", type=Path, default=_default_dataset_path())
    parser.add_argument("--output", type=Path, default=None)
    args = parser.parse_args()
    return asyncio.run(run_agent_eval(args.dataset, args.output))


if __name__ == "__main__":
    sys.exit(main())
