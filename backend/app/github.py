import logging
from dataclasses import dataclass

import httpx
from pydantic import BaseModel, ValidationError

from app.config import Settings

log = logging.getLogger("lens")
API_HEADERS = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}


class GitHubError(Exception):
    """GitHub could not be reached or gave an unusable answer. Never carries a response body."""


class _Token(BaseModel):
    access_token: str
    expires_in: int | None = None


class GitHubUser(BaseModel):
    id: int
    login: str


@dataclass(frozen=True)
class Grant:
    token: str
    expires_in: int | None
    user: GitHubUser


class GitHub:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None) -> None:
        self._settings = settings
        self._http = httpx.AsyncClient(transport=transport, timeout=10, follow_redirects=True)

    async def close(self) -> None:
        await self._http.aclose()

    async def sign_in(self, code: str, code_verifier: str) -> Grant:
        s = self._settings
        try:
            response = await self._http.post(
                f"{s.github_web_url}/login/oauth/access_token",
                headers={"Accept": "application/json"},
                data={
                    "client_id": s.github_client_id,
                    "client_secret": s.github_client_secret.get_secret_value(),
                    "code": code,
                    "redirect_uri": s.callback_url,
                    "code_verifier": code_verifier,
                },
            )
            response.raise_for_status()
            # GitHub reports a rejected code as 200 with an "error" body, which fails validation.
            # The refresh token is deliberately dropped: a session never outlives its token.
            token = _Token.model_validate_json(response.content)
            user = await self.get("user", token.access_token)
            user.raise_for_status()
            return Grant(
                token.access_token,
                token.expires_in,
                GitHubUser.model_validate_json(user.content),
            )
        except (httpx.HTTPError, ValidationError) as exc:
            log.warning("github_sign_in_failed", extra={"error_type": type(exc).__name__})
            raise GitHubError from None

    async def get(
        self,
        path: str,
        token: str,
        params: dict[str, str] | None = None,
        etag: str | None = None,
    ) -> httpx.Response:
        headers = {**API_HEADERS, "Authorization": f"Bearer {token}"}
        if etag:
            headers["If-None-Match"] = etag
        return await self._http.get(
            f"{self._settings.github_api_url}/{path}", params=params, headers=headers
        )

    async def revoke(self, token: str) -> bool:
        s = self._settings
        try:
            response = await self._http.request(
                "DELETE",
                f"{s.github_api_url}/applications/{s.github_client_id}/token",
                headers=API_HEADERS,
                auth=(s.github_client_id, s.github_client_secret.get_secret_value()),
                json={"access_token": token},
            )
        except httpx.HTTPError as exc:
            log.warning("github_revoke_failed", extra={"error_type": type(exc).__name__})
            return False
        # 404 and 422 mean GitHub no longer accepts the token, which is the goal.
        if response.status_code in (204, 404, 422):
            return True
        log.warning("github_revoke_failed", extra={"status": response.status_code})
        return False
