"""Read-only endpoint exposing recorded Phase 2 and Phase 3 evaluation report snapshots."""

import json
import logging
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.voice import EvaluationReportsResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/evaluations", tags=["evaluations"])


def _load_json_safe(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception as exc:
        logger.warning("Failed reading evaluation report '%s': %s", path.name, type(exc).__name__)
        return None


@router.get("", response_model=EvaluationReportsResponse)
async def get_evaluation_reports(
    settings: Settings = Depends(get_settings),
) -> EvaluationReportsResponse:
    """Return recorded evaluation snapshots from disk (never live production metrics)."""
    docs_dir = Path(settings.eval_reports_dir)
    return EvaluationReportsResponse(
        phase2_live_groq=_load_json_safe(docs_dir / "phase2_eval_live_groq.json"),
        phase2_extractive=_load_json_safe(docs_dir / "phase2_eval_extractive.json"),
        phase3_agent=_load_json_safe(docs_dir / "phase3_eval_agent.json"),
    )
