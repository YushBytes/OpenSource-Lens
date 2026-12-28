from functools import cached_property
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All configuration comes from LENS_* environment variables. See .env.example."""

    model_config = SettingsConfigDict(env_prefix="LENS_", env_file=".env", extra="ignore")

    database_url: SecretStr
    github_client_id: str = Field(min_length=1)
    github_client_secret: SecretStr = Field(min_length=1)
    # Fernet keys, newest first. Older keys still decrypt, so keys can be rotated.
    token_keys: list[SecretStr] = Field(min_length=1)
    extension_ids: list[str] = Field(min_length=1)

    public_url: str = "http://localhost:8321"
    github_web_url: str = "https://github.com"
    github_api_url: str = "https://api.github.com"

    login_ttl_seconds: int = 600
    handoff_ttl_seconds: int = 60
    session_ttl_seconds: int = 8 * 60 * 60
    auth_requests_per_minute: int = 20
    api_requests_per_minute: int = 300

    # AI is off unless a provider and its key are given. Requests cost the owner money.
    ai_provider: Literal["", "anthropic"] = ""
    ai_api_key: SecretStr | None = None
    ai_model: str = "claude-haiku-5-5"
    # US dollars per million tokens, which is also millionths of a dollar per token.
    ai_input_price: float = Field(default=0.10, gt=0)
    ai_output_price: float = Field(default=0.50, gt=0)
    ai_base_url: str = "https://api.anthropic.com"
    ai_timeout_seconds: float = 120
    # Per account, and for everyone together. Zero stops all requests.
    ai_requests_per_day: int = Field(default=10, ge=0)
    ai_total_requests_per_day: int = Field(default=200, ge=0)
    ai_usd_per_day: float = Field(default=1, ge=0)
    ai_usd_per_month: float = Field(default=10, ge=0)
    ai_concurrent_requests: int = 4

    @model_validator(mode="after")
    def _require_ai_key(self) -> "Settings":
        if self.ai_provider and not (self.ai_api_key and self.ai_api_key.get_secret_value()):
            raise ValueError("LENS_AI_API_KEY is required when LENS_AI_PROVIDER is set")
        prices = {"ai_input_price", "ai_output_price"}
        default = type(self).model_fields["ai_model"].default
        if self.ai_model != default and not prices <= self.model_fields_set:
            raise ValueError("another LENS_AI_MODEL needs LENS_AI_INPUT_PRICE and _OUTPUT_PRICE")
        return self

    @field_validator("public_url")
    @classmethod
    def _require_https(cls, url: str) -> str:
        parts = urlsplit(url)
        local = parts.hostname in {"localhost", "127.0.0.1"}
        if parts.scheme != "https" and not (local and parts.scheme == "http"):
            raise ValueError("must use https:// unless it is on this computer")
        return url.rstrip("/")

    @cached_property
    def extension_redirects(self) -> frozenset[str]:
        return frozenset(f"https://{i}.chromiumapp.org/github" for i in self.extension_ids)

    @cached_property
    def extension_origins(self) -> list[str]:
        return [f"chrome-extension://{i}" for i in self.extension_ids]

    @property
    def callback_url(self) -> str:
        return f"{self.public_url}/auth/github/callback"

    @property
    def secure_cookies(self) -> bool:
        return self.public_url.startswith("https://")
