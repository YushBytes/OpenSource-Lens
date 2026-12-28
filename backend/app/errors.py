import logging

from cryptography.fernet import InvalidToken
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

log = logging.getLogger("lens")


# More than the largest question an extension sends, with every line break escaped.
MAX_BODY_BYTES = 256_000


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, retry_after: int | None = None):
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message
        self.headers = {"Retry-After": str(retry_after)} if retry_after else None


def _body(code: str, message: str) -> dict[str, dict[str, str]]:
    return {"error": {"code": code, "message": message}}


class BodyLimit:
    """Refuses a large body before anything reads it."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            headers = Headers(scope=scope)
            length = headers.get("content-length", "0")
            # Without a length nobody knows how much will come. Browsers always send it.
            unknown = "transfer-encoding" in headers or not length.isdigit()
            if unknown or int(length) > MAX_BODY_BYTES:
                refused = JSONResponse(_body("too_large", "The request is too large."), 413)
                return await refused(scope, receive, send)
        await self.app(scope, receive, send)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(_body(exc.code, exc.message), exc.status, exc.headers)

    @app.exception_handler(InvalidToken)
    async def unreadable_token(_: Request, exc: InvalidToken) -> JSONResponse:
        # Its key was removed. Connecting again stores a token that the current key can read.
        log.warning("token_unreadable")
        message = "Your session has ended. Connect GitHub again."
        return JSONResponse(_body("session_expired", message), 401)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        # Name the fields only: FastAPI's default response echoes the submitted values.
        fields = sorted({str(e["loc"][-1]) for e in exc.errors()})
        return JSONResponse(_body("invalid_request", f"Check: {', '.join(fields)}"), 422)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(_body("http_error", str(exc.detail)), exc.status_code, exc.headers)

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception) -> JSONResponse:
        log.error("unhandled_error", extra={"error_type": type(exc).__name__})
        return JSONResponse(_body("internal_error", "Something went wrong."), 500)
