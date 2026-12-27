import os
from collections.abc import AsyncIterator, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from alembic import command
from alembic.config import Config
from cryptography.fernet import Fernet
from fastapi import FastAPI
from pydantic import SecretStr
from sqlalchemy import delete

from app.config import Settings
from app.db import login_attempts, sessions
from app.main import create_app
from app.security import new_token, pkce_challenge
from app.services import Services

DATABASE_URL = os.environ.get(
    "LENS_TEST_DATABASE_URL", "postgresql+asyncpg://lens:lens@127.0.0.1:5433/lens_test"
)
EXTENSION_ID = "a" * 32
REDIRECT = f"https://{EXTENSION_ID}.chromiumapp.org/github"


@dataclass
class FakeGitHub:
    """Stands in for GitHub at the HTTP boundary and checks what the service sends it."""

    user: dict[str, object] = field(default_factory=lambda: {"id": 1, "login": "octocat"})
    expires_in: int | None = 28800
    challenges: dict[str, str] = field(default_factory=dict)
    issued: list[str] = field(default_factory=list)
    revoked: list[str] = field(default_factory=list)
    requests: list[httpx.Request] = field(default_factory=list)
    fail: httpx.TransportError | None = None

    def approve(self, authorize_url: str) -> tuple[str, str]:
        query = parse_qs(urlsplit(authorize_url).query)
        assert query["code_challenge_method"] == ["S256"]
        code = new_token()
        self.challenges[code] = query["code_challenge"][0]
        return code, query["state"][0]

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.fail:
            raise self.fail
        if request.url.path == "/login/oauth/access_token":
            form = parse_qs(request.content.decode())
            challenge = self.challenges.pop(form["code"][0], None)
            if challenge != pkce_challenge(form["code_verifier"][0]):
                return httpx.Response(200, json={"error": "bad_verification_code"})
            self.issued.append(f"ghu_secret_{len(self.issued)}")
            return httpx.Response(
                200, json={"access_token": self.issued[-1], "expires_in": self.expires_in}
            )
        if request.method == "DELETE":
            self.revoked.append(request.content.decode())
            return httpx.Response(204)
        token = request.headers["authorization"].removeprefix("Bearer ")
        if token not in self.issued or any(token in body for body in self.revoked):
            return httpx.Response(401, json={"message": "Bad credentials"})
        if request.headers.get("if-none-match") == '"v1"':
            return httpx.Response(304, headers={"etag": '"v1"'})
        return httpx.Response(
            200,
            json=self.user,
            headers={"etag": '"v1"', "x-ratelimit-remaining": "4999", "set-cookie": "a=b"},
        )


@pytest.fixture(scope="session", autouse=True)
def migrated() -> Iterator[None]:
    os.environ["LENS_DATABASE_URL"] = DATABASE_URL
    config = Config(Path(__file__).parents[1] / "alembic.ini")
    command.upgrade(config, "head")
    yield


@pytest.fixture
def github() -> FakeGitHub:
    return FakeGitHub()


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None,  # type: ignore[call-arg]
        database_url=SecretStr(DATABASE_URL),
        github_client_id="client",
        github_client_secret=SecretStr("top-secret"),
        token_keys=[SecretStr(Fernet.generate_key().decode())],
        extension_ids=[EXTENSION_ID],
        public_url="https://lens.test",
        auth_requests_per_minute=1000,
    )


@pytest.fixture
async def app(settings: Settings, github: FakeGitHub) -> AsyncIterator[FastAPI]:
    app = create_app(settings, httpx.MockTransport(github))
    async with app.router.lifespan_context(app):
        services: Services = app.state.services
        async with services.engine.begin() as db:
            await db.execute(delete(login_attempts))
            await db.execute(delete(sessions))
        yield app


@pytest.fixture
def services(app: FastAPI) -> Services:
    services: Services = app.state.services
    return services


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app), base_url="https://lens.test"
    ) as client:
        yield client


@dataclass
class Login:
    client: httpx.AsyncClient
    github: FakeGitHub
    state: str = field(default_factory=new_token)
    verifier: str = field(default_factory=new_token)

    async def start(self) -> str:
        response = await self.client.get(
            "/auth/github/start",
            params={
                "redirect_uri": REDIRECT,
                "state": self.state,
                "code_challenge": pkce_challenge(self.verifier),
            },
        )
        assert response.status_code == 303, response.text
        return response.headers["location"]

    async def callback(self, **params: str) -> httpx.Response:
        return await self.client.get("/auth/github/callback", params=params)

    async def handoff(self) -> str:
        code, state = self.github.approve(await self.start())
        response = await self.callback(code=code, state=state)
        assert response.status_code == 303, response.text
        assert response.headers["location"].startswith(f"{REDIRECT}?")
        query = parse_qs(urlsplit(response.headers["location"]).query)
        assert query["state"] == [self.state]
        return query["code"][0]

    async def exchange(self, code: str, verifier: str | None = None) -> httpx.Response:
        return await self.client.post(
            "/auth/session", json={"code": code, "code_verifier": verifier or self.verifier}
        )

    async def complete(self) -> dict[str, str]:
        response = await self.exchange(await self.handoff())
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture
def login(client: httpx.AsyncClient, github: FakeGitHub) -> Login:
    return Login(client, github)
