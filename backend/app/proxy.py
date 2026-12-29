"""Read-only access to the few GitHub endpoints the extension uses, with the user's token."""

import re
from typing import Annotated

import httpx
from fastapi import APIRouter, Header, Request
from fastapi.responses import Response
from sqlalchemy import delete

from app.db import sessions
from app.errors import ApiError
from app.services import SESSION_EXPIRED, ServicesDep, SessionDep, limit_api

router = APIRouter()

_NAME = r"(?!\.{1,2}(?:/|$))[A-Za-z0-9._-]{1,100}"
# A file inside a repository. Nothing that could end the path or climb out of the repository.
_FILE = r"(?:(?!\.{1,2}(?:/|$))[^/\\?#%\x00-\x1f\x7f]{1,200}(?:/(?=.)|$)){1,12}"
_REPOSITORY = "|".join(
    (
        "languages",
        "community/profile",
        "readme",
        "releases",
        "stats/participation",
        "git/trees/HEAD",
        f"contents/{_FILE}",
        r"(?:issues|pulls)(?:/\d{1,10})?",
        r"issues/\d{1,10}/timeline",
        r"pulls/\d{1,10}/(?:files|commits|reviews)",
        r"commits/[0-9a-f]{40}/(?:check-runs|status)",
    )
)
ALLOWED_PATH = re.compile(
    rf"user|search/(?:repositories|issues)|users/{_NAME}(?:/(?:repos|events/public))?"
    rf"|repos/{_NAME}/{_NAME}(?:/(?:{_REPOSITORY}))?"
)
ALLOWED_PARAMS = {"page", "per_page", "state", "sort", "direction", "q", "recursive"}
FORWARDED_HEADERS = {
    "content-type",
    "etag",
    "link",
    "retry-after",
    "x-ratelimit-limit",
    "x-ratelimit-remaining",
    "x-ratelimit-reset",
    "x-ratelimit-resource",
}


@router.get("/github/{path:path}", dependencies=[limit_api])
async def read_github(
    path: str,
    request: Request,
    session: SessionDep,
    services: ServicesDep,
    if_none_match: Annotated[str | None, Header(max_length=200)] = None,
) -> Response:
    params = dict(request.query_params)
    if not ALLOWED_PATH.fullmatch(path) or not params.keys() <= ALLOWED_PARAMS:
        raise ApiError(404, "not_supported", "This GitHub endpoint is not available.")
    try:
        response = await services.github.get(
            path, services.cipher.decrypt(session.github_token), params, if_none_match
        )
    except httpx.TimeoutException:
        raise ApiError(504, "github_timeout", "GitHub took too long to answer.") from None
    except httpx.HTTPError:
        raise ApiError(502, "github_unavailable", "GitHub could not be reached.") from None

    if response.status_code == 401:
        # The user revoked access on GitHub, so the session is over here too.
        async with services.engine.begin() as db:
            await db.execute(delete(sessions).where(sessions.c.token_hash == session.token_hash))
        raise ApiError(401, "session_expired", SESSION_EXPIRED)
    return Response(
        response.content,
        response.status_code,
        {k: v for k, v in response.headers.items() if k.lower() in FORWARDED_HEADERS},
    )
