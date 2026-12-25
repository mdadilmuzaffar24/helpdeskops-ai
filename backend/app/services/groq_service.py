"""Reusable Groq LLM client service with retries, timeouts, and secret-safe logging."""

import asyncio
import logging
import time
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


class GroqUnavailableError(RuntimeError):
    """Raised when the Groq API cannot fulfill a completion request."""


class GroqService:
    """Thin async wrapper around the official Groq Python SDK."""

    def __init__(
        self,
        api_key: str | None,
        model_name: str = "openai/gpt-oss-120b",
        timeout_seconds: float = 15.0,
        max_tokens: int = 450,
        temperature: float = 0.1,
        max_retries: int = 2,
    ) -> None:
        self._api_key = api_key.strip() if api_key else ""
        self.model_name = model_name
        self.timeout_seconds = timeout_seconds
        self.max_tokens = max_tokens
        self.temperature = temperature
        self.max_retries = max(0, max_retries)
        self._client: AsyncGroq | None = None

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _get_client(self) -> AsyncGroq:
        if not self._api_key:
            raise GroqUnavailableError("GROQ_API_KEY is not configured")
        if self._client is None:
            # Disable SDK internal retries so our explicit backoff policy stays predictable.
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

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[str, float, str]:
        """Request a constrained JSON chat completion from Groq.

        Returns (content_text, duration_ms, model_name).
        """
        client = self._get_client()
        last_error: str = "Unknown Groq error"

        for attempt in range(self.max_retries + 1):
            start = time.perf_counter()
            try:
                completion = await client.chat.completions.create(
                    model=self.model_name,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    temperature=self.temperature,
                    max_tokens=self.max_tokens,
                    response_format={"type": "json_object"},
                )
                duration_ms = round((time.perf_counter() - start) * 1000, 2)
                choice = completion.choices[0] if completion.choices else None
                content = choice.message.content if choice and choice.message else None
                if not content:
                    raise GroqUnavailableError("Groq returned an empty message")
                return content, duration_ms, completion.model or self.model_name
            except AuthenticationError:
                logger.error("Groq authentication failed (check GROQ_API_KEY)")
                raise GroqUnavailableError("Groq authentication failed")
            except NotFoundError:
                logger.error("Groq model '%s' was not found or is unavailable", self.model_name)
                raise GroqUnavailableError(f"Groq model '{self.model_name}' unavailable")
            except (RateLimitError, APITimeoutError, APIConnectionError) as exc:
                last_error = f"Groq transient error ({type(exc).__name__})"
                logger.warning("%s (attempt %d/%d)", last_error, attempt + 1, self.max_retries + 1)
                if attempt < self.max_retries:
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
            except APIStatusError as exc:
                status_code = getattr(exc, "status_code", 0)
                if status_code >= 500 and attempt < self.max_retries:
                    last_error = f"Groq server error (HTTP {status_code})"
                    logger.warning("%s (attempt %d/%d)", last_error, attempt + 1, self.max_retries + 1)
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
                last_error = f"Groq API error (HTTP {status_code})"
                logger.warning("%s", last_error)
                raise GroqUnavailableError(last_error)
            except Exception as exc:
                last_error = f"Groq unexpected error ({type(exc).__name__})"
                logger.warning("%s", last_error)
                raise GroqUnavailableError(last_error)

        raise GroqUnavailableError(last_error)

    async def verify_model_availability(self) -> dict[str, Any]:
        """Check whether the configured GROQ_API_KEY can reach Groq and list the target model."""
        if not self.is_configured:
            return {
                "configured": False,
                "reachable": False,
                "configured_model": self.model_name,
                "model_available": False,
                "detail": "GROQ_API_KEY is not set",
            }
        client = self._get_client()
        try:
            models_resp = await client.models.list()
            model_ids = sorted(m.id for m in (models_resp.data or []) if getattr(m, "id", None))
            available = self.model_name in model_ids
            alternatives = [
                mid for mid in model_ids if any(k in mid.lower() for k in ("llama", "qwen", "mixtral"))
            ][:8]
            return {
                "configured": True,
                "reachable": True,
                "configured_model": self.model_name,
                "model_available": available,
                "available_model_count": len(model_ids),
                "sample_chat_models": alternatives,
            }
        except AuthenticationError:
            return {
                "configured": True,
                "reachable": False,
                "configured_model": self.model_name,
                "model_available": False,
                "detail": "AuthenticationError (invalid or revoked GROQ_API_KEY)",
            }
        except Exception as exc:
            return {
                "configured": True,
                "reachable": False,
                "configured_model": self.model_name,
                "model_available": False,
                "detail": f"{type(exc).__name__}",
            }
