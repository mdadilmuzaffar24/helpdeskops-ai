"""Groq Whisper Speech-to-Text (STT) service with strict audio validation.

Audio bytes are validated by BOTH declared MIME type and actual binary magic
bytes, processed strictly in memory (never written to disk), and never logged.
"""

import asyncio
import io
import logging
import time
from dataclasses import dataclass
from typing import Any

from groq import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AsyncGroq,
    AuthenticationError,
    NotFoundError,
    RateLimitError,
)

logger = logging.getLogger(__name__)

# Allowed MIME types (base MIME, ignoring codecs parameter such as `;codecs=opus`)
ALLOWED_AUDIO_MIMES: dict[str, str] = {
    "audio/webm": "webm",
    "video/webm": "webm",  # Some browsers label audio-only MediaRecorder WebM as video/webm
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/ogg": "ogg",
    "audio/opus": "ogg",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/m4a": "m4a",
    "audio/aac": "m4a",
    "audio/flac": "flac",
    "audio/x-flac": "flac",
}


class VoiceValidationError(ValueError):
    """Raised when uploaded audio fails size, MIME, magic-byte, or transcript checks."""


class VoiceUnavailableError(RuntimeError):
    """Raised when the external Whisper STT provider is unavailable or errors."""


@dataclass(frozen=True)
class TranscriptionResult:
    """Result from a live Groq Whisper STT transcription call."""

    text: str
    duration_ms: float
    provider: str
    model: str
    detected_format: str


def _base_mime(content_type: str | None) -> str:
    if not content_type:
        return ""
    return content_type.split(";", 1)[0].strip().lower()


def detect_audio_format_from_bytes(data: bytes) -> str | None:
    """Sniff binary magic-byte signatures so extensions/MIME alone are never trusted."""
    if len(data) < 12:
        return None
    # WebM / Matroska (EBML header)
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"
    # WAV (RIFF....WAVE)
    if data[0:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "wav"
    # OGG / Opus
    if data.startswith(b"OggS"):
        return "ogg"
    # FLAC
    if data.startswith(b"fLaC"):
        return "flac"
    # MP4 / M4A (ISO BMFF `ftyp` box at offset 4)
    if data[4:8] == b"ftyp":
        return "m4a"
    # MP3 with ID3 tag or MPEG frame sync
    if data.startswith(b"ID3"):
        return "mp3"
    if len(data) >= 2 and data[0] == 0xFF and (data[1] & 0xE0) == 0xE0:
        return "mp3"
    return None


def validate_audio_upload(
    audio_bytes: bytes,
    content_type: str | None,
    max_bytes: int,
) -> tuple[str, str]:
    """Validate non-empty size, MIME allowlist, and binary magic-byte signature.

    Returns (detected_format, safe_filename).
    """
    if not audio_bytes:
        raise VoiceValidationError("Audio upload is empty.")

    if len(audio_bytes) > max_bytes:
        max_mb = max_bytes / (1024 * 1024)
        raise VoiceValidationError(
            f"Audio file exceeds the maximum allowed size of {max_mb:.1f} MB."
        )

    mime = _base_mime(content_type)
    if mime not in ALLOWED_AUDIO_MIMES:
        raise VoiceValidationError(
            f"Unsupported audio content type '{mime or 'unknown'}'. "
            "Supported formats: WebM, WAV, OGG, MP3, M4A, FLAC."
        )

    sniffed = detect_audio_format_from_bytes(audio_bytes)
    if sniffed is None:
        raise VoiceValidationError(
            "Uploaded file does not match a recognized audio binary signature."
        )

    expected = ALLOWED_AUDIO_MIMES[mime]
    # Allow minor container equivalence (e.g. ogg/webm/opus); block obvious mismatches
    if sniffed != expected and not ({sniffed, expected} <= {"mp3", "m4a"}):
        raise VoiceValidationError(
            f"Audio content type '{mime}' does not match detected file format '{sniffed}'."
        )

    return sniffed, f"recording.{sniffed}"


class GroqVoiceService:
    """Async Groq Whisper STT wrapper with bounded retries and safe memory handling."""

    def __init__(
        self,
        api_key: str | None,
        model_name: str = "whisper-large-v3-turbo",
        timeout_seconds: float = 25.0,
        max_retries: int = 2,
        max_audio_bytes: int = 8 * 1024 * 1024,
    ) -> None:
        self._api_key = api_key.strip() if api_key else ""
        self.model_name = model_name
        self.timeout_seconds = timeout_seconds
        self.max_retries = max(0, max_retries)
        self.max_audio_bytes = max_audio_bytes
        self._client: AsyncGroq | None = None

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _get_client(self) -> AsyncGroq:
        if not self._api_key:
            raise VoiceUnavailableError("GROQ_API_KEY is not configured for voice transcription.")
        if self._client is None:
            self._client = AsyncGroq(
                api_key=self._api_key,
                timeout=self.timeout_seconds,
                max_retries=0,
            )
        return self._client

    async def close(self) -> None:
        if self._client is not None:
            try:
                await self._client.close()
            except Exception:
                pass
            self._client = None

    async def transcribe(
        self,
        audio_bytes: bytes,
        content_type: str | None,
    ) -> TranscriptionResult:
        """Validate and transcribe audio strictly in memory via Groq Whisper."""
        detected_format, safe_filename = validate_audio_upload(
            audio_bytes=audio_bytes,
            content_type=content_type,
            max_bytes=self.max_audio_bytes,
        )
        client = self._get_client()
        last_error = "Voice transcription service error"

        for attempt in range(self.max_retries + 1):
            buffer = io.BytesIO(audio_bytes)
            buffer.name = safe_filename
            start = time.perf_counter()
            try:
                response = await client.audio.transcriptions.create(
                    file=(safe_filename, buffer),
                    model=self.model_name,
                    response_format="json",
                    language="en",
                    temperature=0.0,
                )
                duration_ms = round((time.perf_counter() - start) * 1000, 2)
                raw_text = (getattr(response, "text", None) or "").strip()
                if not raw_text:
                    raise VoiceValidationError(
                        "No clear speech was detected in the recording. Please try speaking again."
                    )
                return TranscriptionResult(
                    text=raw_text,
                    duration_ms=duration_ms,
                    provider="groq",
                    model=self.model_name,
                    detected_format=detected_format,
                )
            except VoiceValidationError:
                raise
            except AuthenticationError:
                logger.error("Groq Whisper authentication failed")
                raise VoiceUnavailableError("Voice transcription authentication failed.")
            except NotFoundError:
                logger.error("Groq Whisper model '%s' unavailable", self.model_name)
                raise VoiceUnavailableError(f"Whisper model '{self.model_name}' is unavailable.")
            except (RateLimitError, APITimeoutError, APIConnectionError) as exc:
                last_error = f"Voice transcription transient error ({type(exc).__name__})"
                logger.warning("%s (attempt %d/%d)", last_error, attempt + 1, self.max_retries + 1)
                if attempt < self.max_retries:
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
            except APIStatusError as exc:
                status_code = getattr(exc, "status_code", 0)
                if status_code >= 500 and attempt < self.max_retries:
                    last_error = f"Voice transcription server error (HTTP {status_code})"
                    logger.warning("%s (attempt %d/%d)", last_error, attempt + 1, self.max_retries + 1)
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
                if status_code == 400:
                    raise VoiceValidationError("Audio could not be decoded by the speech-to-text provider.")
                last_error = f"Voice transcription API error (HTTP {status_code})"
                logger.warning("%s", last_error)
                raise VoiceUnavailableError(last_error)
            except Exception as exc:
                logger.warning("Groq Whisper unexpected failure: %s", type(exc).__name__)
                raise VoiceUnavailableError(
                    f"Voice transcription failed unexpectedly ({type(exc).__name__})."
                )
            finally:
                buffer.close()

        raise VoiceUnavailableError(last_error)

    async def verify_model_availability(self) -> dict[str, Any]:
        """Verify that the configured Whisper model is listed on the Groq account."""
        if not self.is_configured:
            return {
                "configured": False,
                "reachable": False,
                "configured_model": self.model_name,
                "model_available": False,
                "detail": "GROQ_API_KEY is not configured",
            }
        client = self._get_client()
        try:
            models_resp = await client.models.list()
            model_ids = sorted(m.id for m in (models_resp.data or []) if getattr(m, "id", None))
            return {
                "configured": True,
                "reachable": True,
                "configured_model": self.model_name,
                "model_available": self.model_name in model_ids,
                "whisper_models": [m for m in model_ids if "whisper" in m.lower()],
            }
        except Exception as exc:
            return {
                "configured": True,
                "reachable": False,
                "configured_model": self.model_name,
                "model_available": False,
                "detail": type(exc).__name__,
            }
