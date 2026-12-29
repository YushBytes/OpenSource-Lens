import asyncio
import os

import httpx
import pytest
from alembic import command
from alembic.config import Config
from cryptography.fernet import Fernet
from pydantic import SecretStr
from sqlalchemy.ext.asyncio import create_async_engine

from app.proxy import ALLOWED_PATH
from app.security import TokenCipher
from app.services import Services
from tests.conftest import DATABASE_URL, Login


async def test_health(client: httpx.AsyncClient) -> None:
    response = await client.get("/health")
    assert (response.status_code, response.json()) == (200, {"status": "ok"})


async def test_health_reports_a_lost_database(
    client: httpx.AsyncClient, services: Services
) -> None:
    await services.engine.dispose()
    services.engine = create_async_engine("postgresql+asyncpg://lens:lens@127.0.0.1:1/none")
    response = await client.get("/health")
    assert (response.status_code, response.json()["error"]["code"]) == (503, "database_unavailable")


async def test_proxy_forwards_only_safe_headers(client: httpx.AsyncClient, login: Login) -> None:
    headers = await login.complete()
    response = await client.get("/github/repos/a/b?page=2", headers=headers)
    assert response.status_code == 200
    assert response.headers["etag"] == '"v1"'
    assert response.headers["x-ratelimit-remaining"] == "4999"
    assert "set-cookie" not in response.headers
    assert str(login.github.requests[-1].url) == "https://api.github.com/repos/a/b?page=2"


async def test_proxy_supports_conditional_requests(client: httpx.AsyncClient, login: Login) -> None:
    headers = await login.complete() | {"If-None-Match": '"v1"'}
    assert (await client.get("/github/user", headers=headers)).status_code == 304


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer nope"}])
async def test_proxy_requires_a_session(client: httpx.AsyncClient, headers: dict[str, str]) -> None:
    response = await client.get("/github/user", headers=headers)
    assert (response.status_code, response.json()["error"]["code"]) == (401, "session_expired")


async def test_access_revoked_on_github_ends_the_session(
    client: httpx.AsyncClient, login: Login
) -> None:
    headers = await login.complete()
    login.github.issued.clear()
    assert (await client.get("/github/user", headers=headers)).status_code == 401
    assert (await client.get("/auth/session", headers=headers)).status_code == 401


@pytest.mark.parametrize(
    ("fail", "status"), [(httpx.ReadTimeout("x"), 504), (httpx.ConnectError("x"), 502)]
)
async def test_proxy_reports_github_outages(
    client: httpx.AsyncClient, login: Login, fail: httpx.TransportError, status: int
) -> None:
    headers = await login.complete()
    login.github.fail = fail
    assert (await client.get("/github/user", headers=headers)).status_code == status


@pytest.mark.parametrize(
    "path",
    [
        "user",
        "search/repositories",
        "users/octo-cat",
        "users/octo-cat/events/public",
        "users/a/repos",
        "repos/a/.github",
        "repos/a/b.js/issues/12",
        "repos/a/b/pulls",
        "repos/a/b/community/profile",
        "repos/a/b/readme",
        "repos/a/b/releases",
        "repos/a/b/stats/participation",
        "repos/a/b/git/trees/HEAD",
        "repos/a/b/contents/.github",
        "repos/a/b/contents/docs/How to help.md",
        "search/issues",
        "repos/a/b/issues/1/timeline",
        "repos/a/b/pulls/1/files",
        "repos/a/b/pulls/1/reviews",
        f"repos/a/b/commits/{'0a' * 20}/check-runs",
    ],
)
def test_allowed_paths(path: str) -> None:
    assert ALLOWED_PATH.fullmatch(path)


@pytest.mark.parametrize(
    "path",
    [
        "user/emails",
        "search/code",
        "search/users",
        "users/..",
        "repos/a/..",
        "repos/../user/emails",
        "repos/a/b/contents",
        "repos/a/b/contents/",
        "repos/a/b/contents/../../c/d",
        "repos/a/b/contents/x/..",
        "repos/a/b/contents/x//y",
        "repos/a/b/contents/x?ref=y",
        "repos/a/b/contents/x%2e",
        "repos/a/b/contents/x\n",
        "repos/a/b/stats/contributors",
        "repos/a/b/git/trees/main",
        "repos/a/b/git/refs",
        "repos/a/b/issues/1/comments",
        "repos/a/b\n",
        "applications/x/token",
        "",
    ],
)
def test_blocked_paths(path: str) -> None:
    assert not ALLOWED_PATH.fullmatch(path)


async def test_proxy_blocks_unknown_paths_and_parameters(
    client: httpx.AsyncClient, login: Login
) -> None:
    headers = await login.complete()
    sent = len(login.github.requests)
    for path in ("/github/user/emails", "/github/user?access_token=x"):
        assert (await client.get(path, headers=headers)).status_code == 404
    assert len(login.github.requests) == sent


def test_token_keys_can_be_rotated() -> None:
    old, new = (SecretStr(Fernet.generate_key().decode()) for _ in range(2))
    sealed = TokenCipher([old]).encrypt("ghu_x")
    assert TokenCipher([new, old]).decrypt(sealed) == "ghu_x"


async def test_migrations_match_the_models_and_reverse() -> None:
    os.environ["LENS_DATABASE_URL"] = DATABASE_URL
    config = Config("alembic.ini")
    for step in (
        lambda: command.check(config),
        lambda: command.downgrade(config, "base"),
        lambda: command.upgrade(config, "head"),
    ):
        await asyncio.to_thread(step)
