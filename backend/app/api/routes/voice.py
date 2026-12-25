"""FastAPI endpoint for voice-enabled HR & IT service desk requests."""

import logging
import time
from functools import lru_cache

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.agent.service import AgentService, get_agent_service
from app.core.config import Settings, get_settings
from app.schemas.voice import AgentVoiceResponse
from app.security.pii_redaction import redact_sensitive_text
from app.security.principal import get_authorized_principal
from app.services.voice_service import (
    GroqVoiceService,
    VoiceUnavailableError,
    VoiceValidationError,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/agent", tags=["voice"])


@lru_cache
def get_voice_service() -> GroqVoiceService:
    settings = get_settings()
    return GroqVoiceService(
        api_key=(
            settings.groq_api_key.get_secret_value()
            if settings.groq_api_key
            else None
        ),
        model_name=settings.groq_whisper_model,
        timeout_seconds=settings.voice_timeout_seconds,
        max_retries=settings.groq_max_retries,
        max_audio_bytes=settings.voice_max_audio_bytes,
    )


@router.post("/voice", response_model=AgentVoiceResponse)
async def agent_voice(
    audio: UploadFile = File(..., description="Recorded audio (WebM, WAV, OGG, MP3, M4A, or FLAC; max 8 MB)"),
    client_request_id: str | None = Form(default=None, max_length=100),
    session_id: str | None = Form(default=None, max_length=100),
    settings: Settings = Depends(get_settings),
    voice_service: GroqVoiceService = Depends(get_voice_service),
    agent_service: AgentService = Depends(get_agent_service),
) -> AgentVoiceResponse:
    """Transcribe spoken audio via Groq Whisper and run it through the identical LangGraph agent."""
    total_start = time.perf_counter()
    principal = get_authorized_principal(settings)

    try:
        # Read at most max_audio_bytes + 1 so oversized payloads fail fast without exhausting memory
        max_bytes = settings.voice_max_audio_bytes
        audio_bytes = await audio.read(max_bytes + 1)
    finally:
        await audio.close()

    try:
        transcription = await voice_service.transcribe(
            audio_bytes=audio_bytes,
            content_type=audio.content_type,
        )
    except VoiceValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except VoiceUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{exc} You can continue using text chat.",
        ) from exc

    # Pass the raw transcript into the SAME AgentService.run() workflow used by text chat
    # so authorization and security guardrails evaluate the exact spoken words first.
    agent_result = await agent_service.run(
        question=transcription.text,
        client_request_id=client_request_id,
        session_id=session_id,
    )

    # Redact sensitive patterns from the display transcript before returning it to the UI.
    transcript_red = redact_sensitive_text(
        transcription.text,
        allowed_employee_id=principal.employee_id,
        redact_other_employee_ids=False,
    )

    total_ms = round((time.perf_counter() - total_start) * 1000, 2)
    logger.info(
        "agent.voice run_id=%s principal=%s format=%s stt_ms=%.2f agent_ms=%.2f "
        "total_ms=%.2f route=%s status=%s",
        agent_result["run_id"],
        principal.employee_id,
        transcription.detected_format,
        transcription.duration_ms,
        agent_result["processing_ms"],
        total_ms,
        agent_result["selected_route"],
        agent_result["status"],
    )

    return AgentVoiceResponse(
        safe_transcript=transcript_red.text,
        transcript_redacted_categories=transcript_red.categories,
        run_id=agent_result["run_id"],
        request_id=agent_result["request_id"],
        authorized_employee_id=agent_result["authorized_employee_id"],
        answer=agent_result["answer"],
        status=agent_result["status"],
        intent=agent_result["intent"],
        selected_route=agent_result["selected_route"],
        citations=agent_result["citations"],
        tool_result_summary=agent_result["tool_result_summary"],
        execution_trace=agent_result["execution_trace"],
        transcription_ms=transcription.duration_ms,
        agent_processing_ms=agent_result["processing_ms"],
        total_processing_ms=total_ms,
        generation_mode=agent_result["generation_mode"],
        guardrail_outcome=agent_result["guardrail_outcome"],
        redacted_categories=agent_result["redacted_categories"],
        stt_provider=transcription.provider,
        stt_model=transcription.model,
    )
