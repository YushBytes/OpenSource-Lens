import logging
import time
from collections import Counter
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from ipaddress import IPv6Address, IPv6Network, ip_address
from typing import Annotated

from cryptography.fernet import InvalidToken
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncEngine

from app.ai import Provider
from app.config import Settings
from app.db import ai_spending, ai_usage, login_attempts, sessions
from app.errors import ApiError
from app.github import GitHub
from app.security import TokenCipher, digest

log = logging.getLogger("lens")


def _client(host: str) -> str:
    """One person usually holds a whole IPv6 /64, so all of its addresses count as one client."""
    try:
        address = ip_address(host)
    except ValueError:
        return host
    if not isinstance(address, IPv6Address):
        return host
    # IPv4 clients written as IPv6 all share one /64, but they are different people.
    return str(address.ipv4_mapped or IPv6Network((int(address), 64), strict=False))


@dataclass
class RateLimiter:
    """Fixed one-minute window per client.

    shortcut: counts live in this process, move them to PostgreSQL when running several workers.
    """

    _window: int = 0
    _counts: Counter[tuple[str, str]] = field(default_factory=Counter)

    def check(self, bucket: str, client: str, limit: int) -> None:
        client = _client(client)
        now = time.time()
        if (window := int(now // 60)) != self._window:
            self._window = window
            self._counts.clear()
        self._counts[bucket, client] += 1
        if self._counts[bucket, client] > limit:
            wait = 60 - int(now % 60)
            raise ApiError(429, "too_many_requests", "Too many requests. Try again soon.", wait)


@dataclass
class Services:
    settings: Settings
    engine: AsyncEngine
    github: GitHub
    cipher: TokenCipher
    limiter: RateLimiter
    ai: Provider | None = None
    # Accounts whose AI request is running, and when that must be over.
    # shortcut: kept in this process, move it to PostgreSQL when running several workers.
    ai_busy: dict[int, float] = field(default_factory=dict)

    async def purge_expired(self) -> None:
        now = datetime.now(UTC)
        async with self.engine.begin() as db:
            await db.execute(delete(login_attempts).where(login_attempts.c.expires_at <= now))
            expired = await db.execute(
                delete(sessions)
                .where(or_(sessions.c.expires_at <= now, sessions.c.handoff_expires_at <= now))
                .returning(sessions.c.github_token)
            )
            await db.execute(delete(ai_usage).where(ai_usage.c.day < now.date()))
            old = now.date() - timedelta(days=62)
            await db.execute(delete(ai_spending).where(ai_spending.c.day < old))
            tokens = expired.scalars().all()
        for token in tokens:
            try:
                await self.github.revoke(self.cipher.decrypt(token))
            except InvalidToken:
                # Its key was removed, so it can no longer be revoked. GitHub ends it by itself.
                log.warning("token_unreadable")
        if tokens:
            log.info("sessions_purged", extra={"count": len(tokens)})


def get_services(request: Request) -> Services:
    services: Services = request.app.state.services
    return services


ServicesDep = Annotated[Services, Depends(get_services)]


def _limit(bucket: str) -> Callable[[Request, Services], Awaitable[None]]:
    async def dependency(request: Request, services: ServicesDep) -> None:
        limit: int = getattr(services.settings, f"{bucket}_requests_per_minute")
        services.limiter.check(bucket, request.client.host if request.client else "", limit)

    return dependency


limit_auth = Depends(_limit("auth"))
limit_api = Depends(_limit("api"))


@dataclass(frozen=True)
class Session:
    token_hash: bytes
    github_id: int
    github_login: str
    github_token: bytes
    expires_at: datetime


_bearer = HTTPBearer(auto_error=False)
SESSION_EXPIRED = "Your session has ended. Connect GitHub again."


async def get_session(
    services: ServicesDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Session:
    if credentials:
        async with services.engine.connect() as db:
            result = await db.execute(
                select(
                    sessions.c.token_hash,
                    sessions.c.github_id,
                    sessions.c.github_login,
                    sessions.c.github_token,
                    sessions.c.expires_at,
                ).where(
                    sessions.c.token_hash == digest(credentials.credentials),
                    sessions.c.handoff_challenge.is_(None),
                    sessions.c.expires_at > datetime.now(UTC),
                )
            )
            if row := result.one_or_none():
                return Session(**row._mapping)
    raise ApiError(401, "session_expired", SESSION_EXPIRED)


SessionDep = Annotated[Session, Depends(get_session)]
