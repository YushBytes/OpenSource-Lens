import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import auth, mentor, proxy
from app.ai import Provider, create_provider
from app.config import Settings
from app.db import create_engine
from app.errors import ApiError, BodyLimit, install_error_handlers
from app.github import GitHub
from app.observability import configure_logging, install_request_logging
from app.security import TokenCipher
from app.services import RateLimiter, Services, ServicesDep

log = logging.getLogger("lens")
PURGE_INTERVAL_SECONDS = 300


async def _purge_forever(services: Services) -> None:
    while True:
        try:
            await services.purge_expired()
        except Exception as exc:
            log.error("purge_failed", extra={"error_type": type(exc).__name__})
        await asyncio.sleep(PURGE_INTERVAL_SECONDS)


def create_app(
    settings: Settings | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
    ai: Provider | None = None,
) -> FastAPI:
    settings = settings or Settings()  # type: ignore[call-arg]  # read from the environment
    configure_logging()

    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        services = Services(
            settings,
            create_engine(settings.database_url.get_secret_value()),
            GitHub(settings, transport),
            TokenCipher(settings.token_keys),
            RateLimiter(),
            ai or create_provider(settings),
        )
        app.state.services = services
        purge = asyncio.create_task(_purge_forever(services))
        yield
        purge.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await purge
        await services.github.close()
        if services.ai:
            await services.ai.close()
        await services.engine.dispose()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    install_error_handlers(app)
    app.add_middleware(BodyLimit)
    install_request_logging(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.extension_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "If-None-Match"],
        expose_headers=[
            "ETag",
            "Link",
            "Retry-After",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "X-RateLimit-Reset",
            "X-RateLimit-Resource",
        ],
    )
    app.include_router(auth.router)
    app.include_router(proxy.router)
    app.include_router(mentor.router)

    @app.get("/health")
    async def health(services: ServicesDep) -> dict[str, str]:
        try:
            async with services.engine.connect() as db:
                await db.execute(text("SELECT 1"))
        except (SQLAlchemyError, OSError):
            raise ApiError(503, "database_unavailable", "The database is unavailable.") from None
        return {"status": "ok"}

    return app
