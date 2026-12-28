"""The one place that talks to an AI provider. Everything else uses the `Provider` interface."""

from dataclasses import dataclass
from typing import Protocol

import anthropic
import httpx2
from pydantic import BaseModel, ValidationError

from app.config import Settings
from app.errors import ApiError

# Thinking counts too. Together with the size of a question, this bounds what a request can cost.
MAX_OUTPUT_TOKENS = 8_000


@dataclass(frozen=True)
class Completion[T: BaseModel]:
    answer: T
    model: str
    input_tokens: int
    output_tokens: int


class Provider(Protocol):
    name: str
    model: str

    async def complete[T: BaseModel](
        self, system: str, prompt: str, answer: type[T]
    ) -> Completion[T]: ...

    async def close(self) -> None: ...


def _failed() -> ApiError:
    return ApiError(502, "ai_failed", "The AI provider could not answer.")


class AnthropicProvider:
    name = "Anthropic"

    def __init__(
        self, settings: Settings, api_key: str, transport: httpx2.AsyncBaseTransport | None = None
    ):
        self.model = settings.ai_model
        # Key and address are explicit, so nothing is picked up from the machine's own setup.
        self._client = anthropic.AsyncAnthropic(
            api_key=api_key,
            base_url=settings.ai_base_url,
            timeout=settings.ai_timeout_seconds,
            # A second attempt could be billed on top of what was reserved for the first.
            max_retries=0,
            http_client=httpx2.AsyncClient(transport=transport) if transport else None,
        )

    async def complete[T: BaseModel](
        self, system: str, prompt: str, answer: type[T]
    ) -> Completion[T]:
        try:
            # No tools: the text in the prompt comes from strangers and must not cause actions.
            # No fallback model either: when this one declines, that is the answer.
            message = await self._client.messages.create(
                model=self.model,
                max_tokens=MAX_OUTPUT_TOKENS,
                output_config={
                    "effort": "medium",
                    "format": {
                        "type": "json_schema",
                        "schema": anthropic.transform_schema(answer),
                    },
                },
                system=system,
                messages=[{"role": "user", "content": prompt}],
            )
        except anthropic.APITimeoutError:
            raise ApiError(504, "ai_timeout", "The AI provider took too long.") from None
        except anthropic.RateLimitError:
            raise ApiError(503, "ai_busy", "The AI provider is busy.") from None
        except anthropic.AnthropicError:
            raise _failed() from None
        if message.stop_reason == "refusal":
            raise ApiError(422, "ai_refused", "The AI provider declined to answer.")
        text = next((b.text for b in reversed(message.content) if b.type == "text"), "")
        # Any other reason means that the answer is cut short or broken.
        if message.stop_reason != "end_turn":
            raise _failed()
        try:
            parsed = answer.model_validate_json(text)
        except ValidationError:
            raise _failed() from None
        return Completion(
            parsed,
            message.model,
            message.usage.input_tokens,
            message.usage.output_tokens,
        )

    async def close(self) -> None:
        await self._client.close()


def create_provider(settings: Settings) -> Provider | None:
    if settings.ai_provider == "anthropic" and settings.ai_api_key:
        return AnthropicProvider(settings, settings.ai_api_key.get_secret_value())
    return None
