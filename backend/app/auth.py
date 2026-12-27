"""Sign-in: extension -> this service -> GitHub -> this service -> extension.

Two proof-key exchanges protect it. One binds GitHub's code to this service. The other binds
the handoff code to the extension that started, so a stolen redirect is useless on its own.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, Query, Request
from fastapi.responses import PlainTextResponse, RedirectResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, insert

from app.db import login_attempts, sessions
from app.errors import ApiError
from app.github import GitHubError
from app.security import digest, new_token, pkce_challenge, verify_pkce
from app.services import ServicesDep, SessionDep, limit_api, limit_auth

router = APIRouter(prefix="/auth")

RandomToken = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{43,128}$")]
CALLBACK_PATH = "/auth/github/callback"


class User(BaseModel):
    id: int
    login: str


class SessionInfo(BaseModel):
    user: User
    expires_at: datetime


class NewSession(SessionInfo):
    token: str


class SignOut(BaseModel):
    github_token_revoked: bool


class Handoff(BaseModel):
    code: RandomToken
    code_verifier: RandomToken


def _cookie_name(secure: bool) -> str:
    # __Host- stops other subdomains from setting the cookie, but browsers require HTTPS for it.
    return "__Host-lens_login" if secure else "lens_login"


@router.get("/github/start", dependencies=[limit_auth])
async def start(
    services: ServicesDep,
    redirect_uri: str,
    state: Annotated[RandomToken, Query()],
    code_challenge: Annotated[RandomToken, Query()],
) -> RedirectResponse:
    settings = services.settings
    if redirect_uri not in settings.extension_redirects:
        raise ApiError(400, "invalid_redirect", "This extension is not allowed to sign in here.")

    github_state, verifier, browser = new_token(), new_token(), new_token()
    async with services.engine.begin() as db:
        await db.execute(
            insert(login_attempts).values(
                state_hash=digest(github_state),
                browser_hash=digest(browser),
                code_verifier=verifier,
                extension_redirect=redirect_uri,
                extension_state=state,
                extension_challenge=code_challenge,
                expires_at=datetime.now(UTC) + timedelta(seconds=settings.login_ttl_seconds),
            )
        )
    query = urlencode(
        {
            "client_id": settings.github_client_id,
            "redirect_uri": settings.callback_url,
            "state": github_state,
            "code_challenge": pkce_challenge(verifier),
            "code_challenge_method": "S256",
            # Always offer the account picker, so switching accounts works.
            "prompt": "select_account",
        }
    )
    response = RedirectResponse(f"{settings.github_web_url}/login/oauth/authorize?{query}", 303)
    secure = settings.secure_cookies
    response.set_cookie(
        _cookie_name(secure),
        browser,
        max_age=settings.login_ttl_seconds,
        path="/" if secure else CALLBACK_PATH,
        secure=secure,
        httponly=True,
        samesite="lax",
    )
    return response


@router.get("/github/callback", dependencies=[limit_auth])
async def callback(
    request: Request,
    services: ServicesDep,
    state: Annotated[str, Query(max_length=128)],
    code: Annotated[str | None, Query(max_length=512)] = None,
    error: Annotated[str | None, Query(max_length=100)] = None,
) -> Response:
    settings = services.settings
    async with services.engine.begin() as db:
        # Deleting first makes the state single use, even when two callbacks race.
        result = await db.execute(
            delete(login_attempts)
            .where(login_attempts.c.state_hash == digest(state))
            .returning(login_attempts)
        )
        attempt = result.one_or_none()

    browser = request.cookies.get(_cookie_name(settings.secure_cookies), "")
    now = datetime.now(UTC)
    if attempt is None or attempt.expires_at <= now or attempt.browser_hash != digest(browser):
        return PlainTextResponse(
            "This sign-in link is no longer valid. Close this window and connect again.", 400
        )

    def back_to_extension(**params: str) -> RedirectResponse:
        query = urlencode({**params, "state": attempt.extension_state})
        response = RedirectResponse(f"{attempt.extension_redirect}?{query}", 303)
        response.delete_cookie(
            _cookie_name(settings.secure_cookies),
            path="/" if settings.secure_cookies else CALLBACK_PATH,
            secure=settings.secure_cookies,
            httponly=True,
            samesite="lax",
        )
        return response

    if error or not code:
        return back_to_extension(
            error="access_denied" if error == "access_denied" else "github_error"
        )
    try:
        grant = await services.github.sign_in(code, attempt.code_verifier)
    except GitHubError:
        return back_to_extension(error="github_error")

    lifetime = min(settings.session_ttl_seconds, grant.expires_in or settings.session_ttl_seconds)
    handoff = new_token()
    async with services.engine.begin() as db:
        await db.execute(
            insert(sessions).values(
                token_hash=digest(handoff),
                handoff_challenge=attempt.extension_challenge,
                handoff_expires_at=now + timedelta(seconds=settings.handoff_ttl_seconds),
                github_id=grant.user.id,
                github_login=grant.user.login,
                github_token=services.cipher.encrypt(grant.token),
                expires_at=now + timedelta(seconds=lifetime),
            )
        )
    return back_to_extension(code=handoff)


@router.post("/session", dependencies=[limit_auth])
async def create_session(body: Handoff, services: ServicesDep) -> NewSession:
    token = new_token()
    valid = False
    async with services.engine.begin() as db:
        # Remove the handoff row whatever happens next: one code allows one attempt.
        result = await db.execute(
            delete(sessions)
            .where(
                sessions.c.token_hash == digest(body.code),
                sessions.c.handoff_challenge.is_not(None),
            )
            .returning(sessions)
        )
        row = result.one_or_none()
        if row and row.handoff_expires_at > datetime.now(UTC):
            valid = verify_pkce(body.code_verifier, row.handoff_challenge)
        if row and valid:
            await db.execute(
                insert(sessions).values(
                    token_hash=digest(token),
                    github_id=row.github_id,
                    github_login=row.github_login,
                    github_token=row.github_token,
                    created_at=row.created_at,
                    expires_at=row.expires_at,
                )
            )
    if row and not valid:
        await services.github.revoke(services.cipher.decrypt(row.github_token))
    if not row or not valid:
        raise ApiError(400, "invalid_code", "This sign-in has expired. Connect again.")
    return NewSession(
        token=token,
        user=User(id=row.github_id, login=row.github_login),
        expires_at=row.expires_at,
    )


@router.get("/session", dependencies=[limit_api])
async def read_session(session: SessionDep) -> SessionInfo:
    return SessionInfo(
        user=User(id=session.github_id, login=session.github_login),
        expires_at=session.expires_at,
    )


@router.delete("/session", dependencies=[limit_api])
async def delete_session(session: SessionDep, services: ServicesDep) -> SignOut:
    async with services.engine.begin() as db:
        await db.execute(delete(sessions).where(sessions.c.token_hash == session.token_hash))
    revoked = await services.github.revoke(services.cipher.decrypt(session.github_token))
    return SignOut(github_token_revoked=revoked)
