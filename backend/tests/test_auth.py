import asyncio
import json
import logging
from contextlib import nullcontext
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select, update

from app.config import Settings
from app.db import login_attempts, sessions
from app.errors import ApiError
from app.observability import JsonFormatter
from app.security import new_token, pkce_challenge
from app.services import RateLimiter, Services
from tests.conftest import EXTENSION_ID, REDIRECT, FakeGitHub, Login

PAST = datetime.now(UTC) - timedelta(minutes=1)


async def test_sign_in_creates_a_working_session(
    client: httpx.AsyncClient, login: Login, services: Services, github: FakeGitHub
) -> None:
    headers = await login.complete()

    session = (await client.get("/auth/session", headers=headers)).json()
    assert session["user"] == {"id": 1, "login": "octocat"}

    async with services.engine.connect() as db:
        row = (await db.execute(select(sessions))).one()
    bearer = headers["Authorization"].removeprefix("Bearer ")
    assert github.issued[0].encode() not in row.github_token
    assert bearer.encode() not in row.token_hash
    assert services.cipher.decrypt(row.github_token) == github.issued[0]


async def test_cancelling_on_github_returns_to_the_extension(login: Login) -> None:
    _, state = login.github.approve(await login.start())
    response = await login.callback(error="access_denied", state=state)
    assert response.headers["location"] == f"{REDIRECT}?error=access_denied&state={login.state}"
    assert login.github.issued == []


async def test_state_cannot_be_forged_or_replayed(login: Login) -> None:
    code, state = login.github.approve(await login.start())
    assert (await login.callback(code=code, state=new_token())).status_code == 400
    assert (await login.callback(code=code, state=state)).status_code == 303
    assert (await login.callback(code=code, state=state)).status_code == 400
    assert len(login.github.issued) == 1


async def test_callback_must_come_from_the_browser_that_started(login: Login) -> None:
    code, state = login.github.approve(await login.start())
    login.client.cookies.clear()
    assert (await login.callback(code=code, state=state)).status_code == 400
    assert login.github.issued == []


async def test_sign_in_expires(login: Login, services: Services) -> None:
    code, state = login.github.approve(await login.start())
    async with services.engine.begin() as db:
        await db.execute(update(login_attempts).values(expires_at=PAST))
    assert (await login.callback(code=code, state=state)).status_code == 400


@pytest.mark.parametrize("fail", [httpx.ConnectError("x"), httpx.ReadTimeout("x")])
async def test_github_failure_is_reported(login: Login, fail: httpx.TransportError) -> None:
    code, state = login.github.approve(await login.start())
    login.github.fail = fail
    response = await login.callback(code=code, state=state)
    assert "error=github_error" in response.headers["location"]


async def test_rejected_github_code_is_reported(login: Login) -> None:
    _, state = login.github.approve(await login.start())
    response = await login.callback(code="wrong", state=state)
    assert "error=github_error" in response.headers["location"]


async def test_handoff_code_works_once(login: Login) -> None:
    code = await login.handoff()
    results = await asyncio.gather(login.exchange(code), login.exchange(code))
    assert sorted(r.status_code for r in results) == [200, 400]


async def test_stolen_handoff_code_is_useless_and_burned(login: Login) -> None:
    code = await login.handoff()
    assert (await login.exchange(code, verifier=new_token())).status_code == 400
    assert (await login.exchange(code)).status_code == 400
    assert login.github.issued[0] in login.github.revoked[0]


async def test_handoff_code_is_not_a_session_token(client: httpx.AsyncClient, login: Login) -> None:
    code = await login.handoff()
    response = await client.get("/auth/session", headers={"Authorization": f"Bearer {code}"})
    assert response.status_code == 401


async def test_handoff_code_expires(login: Login, services: Services) -> None:
    code = await login.handoff()
    async with services.engine.begin() as db:
        await db.execute(update(sessions).values(handoff_expires_at=PAST))
    assert (await login.exchange(code)).status_code == 400


async def test_session_never_outlives_the_github_token(login: Login) -> None:
    login.github.expires_in = 60
    response = await login.exchange(await login.handoff())
    expires = datetime.fromisoformat(response.json()["expires_at"])
    assert expires <= datetime.now(UTC) + timedelta(seconds=60)


async def test_expired_session_is_rejected_and_purged(
    client: httpx.AsyncClient, login: Login, services: Services
) -> None:
    headers = await login.complete()
    async with services.engine.begin() as db:
        await db.execute(update(sessions).values(expires_at=PAST))
    assert (await client.get("/auth/session", headers=headers)).status_code == 401

    await services.purge_expired()
    async with services.engine.connect() as db:
        assert (await db.execute(select(sessions))).all() == []
    assert login.github.issued[0] in login.github.revoked[0]


async def test_token_whose_key_was_removed_ends_only_its_own_session(
    client: httpx.AsyncClient, github: FakeGitHub, services: Services
) -> None:
    unreadable = await Login(client, github).complete()
    async with services.engine.begin() as db:
        await db.execute(update(sessions).values(github_token=b"written with another key"))
    response = await client.get("/github/user", headers=unreadable)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "session_expired"

    await Login(client, github).complete()
    async with services.engine.begin() as db:
        await db.execute(update(sessions).values(expires_at=PAST))
    await services.purge_expired()
    assert len(github.revoked) == 1


async def test_logout_ends_the_session_and_revokes_the_token(
    client: httpx.AsyncClient, login: Login
) -> None:
    headers = await login.complete()
    response = await client.delete("/auth/session", headers=headers)
    assert response.json() == {"github_token_revoked": True}
    assert login.github.issued[0] in login.github.revoked[0]
    assert (await client.get("/github/user", headers=headers)).status_code == 401


async def test_logout_succeeds_when_github_is_down(client: httpx.AsyncClient, login: Login) -> None:
    headers = await login.complete()
    login.github.fail = httpx.ConnectError("x")
    response = await client.delete("/auth/session", headers=headers)
    assert response.json() == {"github_token_revoked": False}
    assert (await client.get("/auth/session", headers=headers)).status_code == 401


async def test_accounts_do_not_mix(client: httpx.AsyncClient, github: FakeGitHub) -> None:
    first = await Login(client, github).complete()
    github.user = {"id": 2, "login": "hubot"}
    second = await Login(client, github).complete()

    logins = [
        (await client.get("/auth/session", headers=h)).json()["user"]["login"]
        for h in (first, second)
    ]
    assert logins == ["octocat", "hubot"]
    await client.get("/github/user", headers=first)
    assert github.requests[-1].headers["authorization"] == f"Bearer {github.issued[0]}"


@pytest.mark.parametrize(
    "change",
    [
        {"redirect_uri": "https://evil.example/github"},
        {"redirect_uri": f"{REDIRECT}/../x"},
        {"state": "short"},
        {"code_challenge": "short"},
    ],
)
async def test_start_rejects_bad_requests(
    client: httpx.AsyncClient, change: dict[str, str]
) -> None:
    params = {
        "redirect_uri": REDIRECT,
        "state": new_token(),
        "code_challenge": pkce_challenge(new_token()),
    }
    response = await client.get("/auth/github/start", params=params | change)
    assert response.status_code in (400, 422)
    assert "location" not in response.headers


async def test_cookie_is_locked_down(client: httpx.AsyncClient) -> None:
    response = await client.get(
        "/auth/github/start",
        params={
            "redirect_uri": REDIRECT,
            "state": new_token(),
            "code_challenge": pkce_challenge(new_token()),
        },
    )
    cookie = response.headers["set-cookie"]
    assert cookie.startswith("__Host-lens_login=")
    for attribute in ("HttpOnly", "Secure", "SameSite=lax", "Path=/"):
        assert attribute in cookie


async def test_errors_do_not_echo_input(client: httpx.AsyncClient) -> None:
    response = await client.post(
        "/auth/session", json={"code": "sensitive-value", "code_verifier": "x"}
    )
    assert response.status_code == 422
    assert "sensitive-value" not in response.text


async def test_logs_contain_no_secrets(login: Login, client: httpx.AsyncClient) -> None:
    lines: list[str] = []
    handler = logging.Handler()
    handler.setFormatter(JsonFormatter())
    handler.emit = lambda record: lines.append(handler.format(record))  # type: ignore[method-assign]
    logging.getLogger("lens").addHandler(handler)

    headers = await login.complete()
    await client.get("/github/repos/octocat/private-interest", headers=headers)
    await client.delete("/auth/session", headers=headers)

    text = "\n".join(lines)
    routes = [json.loads(line)["route"] for line in lines]
    assert "/github/{path:path}" in routes
    for secret in (
        login.github.issued[0],
        login.state,
        login.verifier,
        headers["Authorization"][7:],
        "top-secret",
        "private-interest",
        "code=",
    ):
        assert secret not in text


async def test_auth_routes_are_rate_limited(client: httpx.AsyncClient, settings: Settings) -> None:
    settings.auth_requests_per_minute = 2
    body = {"code": new_token(), "code_verifier": new_token()}
    responses = [await client.post("/auth/session", json=body) for _ in range(6)]
    limited = [r for r in responses if r.status_code == 429]
    assert limited and int(limited[0].headers["retry-after"]) > 0


@pytest.mark.parametrize(
    ("first", "second", "together"),
    [
        ("2001:db8:1:2::1", "2001:db8:1:2:ffff::9", True),
        ("2001:db8:1:2::1", "2001:db8:1:3::1", False),
        ("::ffff:192.0.2.1", "192.0.2.1", True),
        ("::ffff:192.0.2.1", "::ffff:192.0.2.2", False),
        ("192.0.2.1", "192.0.2.2", False),
    ],
)
def test_changing_ipv6_address_does_not_avoid_the_limit(
    first: str, second: str, together: bool
) -> None:
    limiter = RateLimiter()
    limiter.check("auth", first, 1)
    with pytest.raises(ApiError) if together else nullcontext():
        limiter.check("auth", second, 1)


async def test_only_the_extension_origin_gets_cors(client: httpx.AsyncClient) -> None:
    async def allowed(origin: str) -> str | None:
        response = await client.get("/health", headers={"Origin": origin})
        value: str | None = response.headers.get("access-control-allow-origin")
        return value

    assert await allowed(f"chrome-extension://{EXTENSION_ID}") is not None
    assert await allowed("https://github.com") is None
    assert await allowed(f"chrome-extension://{'b' * 32}") is None


@pytest.mark.parametrize(
    ("url", "valid"),
    [
        ("https://lens.example.org/", True),
        ("http://localhost:8321", True),
        ("http://lens.example.org", False),
        ("http://localhost.example.org", False),
    ],
)
def test_a_public_address_needs_https(settings: Settings, url: str, valid: bool) -> None:
    values = settings.model_dump() | {"public_url": url}
    if valid:
        assert Settings.model_validate(values).public_url == url.rstrip("/")
    else:
        with pytest.raises(ValueError, match="https"):
            Settings.model_validate(values)
