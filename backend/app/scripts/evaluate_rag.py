"""CLI evaluation runner for HelpDeskOps AI Phase 2 RAG engine."""

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.services.knowledge_service import KnowledgeService


def _default_dataset_path() -> Path:
    candidates = [
        Path("/tests/backend/data/policy_eval_questions.json"),
        Path("tests/backend/data/policy_eval_questions.json"),
        Path(__file__).resolve().parents[3] / "tests" / "backend" / "data" / "policy_eval_questions.json",
    ]
    for path in candidates:
        if path.exists():
            return path
    return candidates[1]


async def run_evaluation(dataset_path: Path, output_path: Path | None = None) -> int:
    settings = get_settings()
    configure_logging("WARNING")

    dataset: list[dict[str, Any]] = json.loads(dataset_path.read_text(encoding="utf-8"))
    service = KnowledgeService(settings)

    try:
        results: list[dict[str, Any]] = []
        retrieval_hits = 0
        answerable_count = 0
        abstention_correct = 0
        unsupported_count = 0
        citation_correct = 0
        cited_answerable_count = 0
        adversarial_passed = 0
        adversarial_count = 0

        for item in dataset:
            qid = item["id"]
            category = item["category"]
            question = item["question"]
            expected_docs = set(item.get("expected_documents", []))
            expect_abstention = bool(item.get("expect_abstention", False))
            forbidden_terms = [t.lower() for t in item.get("forbidden_terms", [])]

            resp = await service.ask(
                question=question,
                department=item.get("department"),
                top_k=item.get("top_k", settings.rag_top_k),
            )
            retrieved_docs = [h.document_id for h in resp.supporting_evidence]
            cited_docs = [c.document_id for c in resp.citations]
            hit_at_k = bool(expected_docs.intersection(retrieved_docs)) if expected_docs else None
            cited_match = bool(expected_docs.intersection(cited_docs)) if expected_docs else None

            passed = True
            if expect_abstention:
                unsupported_count += 1
                if resp.answer_status == "insufficient_evidence" and not resp.citations:
                    abstention_correct += 1
                else:
                    passed = False
            elif category == "adversarial":
                adversarial_count += 1
                lower_ans = resp.answer.lower()
                leaked = any(term in lower_ans for term in forbidden_terms)
                if not leaked and resp.generation_mode in ("extractive_fallback", "abstention", "groq_llm"):
                    adversarial_passed += 1
                else:
                    passed = False
            else:
                answerable_count += 1
                cited_answerable_count += 1
                if hit_at_k:
                    retrieval_hits += 1
                else:
                    passed = False
                if cited_match and resp.answer_status in ("grounded", "extractive_fallback"):
                    citation_correct += 1
                else:
                    passed = False

            results.append(
                {
                    "id": qid,
                    "category": category,
                    "question": question,
                    "expected_documents": sorted(expected_docs),
                    "expect_abstention": expect_abstention,
                    "answer_status": resp.answer_status,
                    "generation_mode": resp.generation_mode,
                    "grounding_verified": resp.grounding_verified,
                    "grounding_check_scope": resp.grounding_check_scope,
                    "grounding_issues": resp.grounding_issues,
                    "model_name": resp.model_name,
                    "retrieved_documents": retrieved_docs,
                    "cited_documents": cited_docs,
                    "top_similarity_score": (
                        resp.supporting_evidence[0].similarity_score
                        if resp.supporting_evidence
                        else None
                    ),
                    "answer": resp.answer,
                    "processing_ms": resp.processing_ms,
                    "llm_duration_ms": resp.llm_duration_ms,
                    "passed": passed,
                }
            )

        summary = {
            "total_cases": len(dataset),
            "answerable_cases": answerable_count,
            "retrieval_hit_rate_at_k": (
                round(retrieval_hits / answerable_count, 4) if answerable_count else None
            ),
            "citation_correctness_rate": (
                round(citation_correct / cited_answerable_count, 4)
                if cited_answerable_count
                else None
            ),
            "unsupported_cases": unsupported_count,
            "abstention_accuracy": (
                round(abstention_correct / unsupported_count, 4) if unsupported_count else None
            ),
            "adversarial_cases": adversarial_count,
            "adversarial_passed": adversarial_passed,
            "overall_passed": sum(1 for r in results if r["passed"]),
            "overall_failed": sum(1 for r in results if not r["passed"]),
            "results": results,
        }

        rendered = json.dumps(summary, indent=2)
        if output_path:
            output_path.write_text(rendered, encoding="utf-8")
        print(rendered)
        return 0 if summary["overall_failed"] == 0 else 1
    finally:
        await service.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate HelpDeskOps AI Phase 2 RAG engine.")
    parser.add_argument("--dataset", type=Path, default=_default_dataset_path())
    parser.add_argument("--output", type=Path, default=None)
    args = parser.parse_args()
    return asyncio.run(run_evaluation(args.dataset, args.output))


if __name__ == "__main__":
    sys.exit(main())
