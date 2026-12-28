from functools import cached_property
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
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
